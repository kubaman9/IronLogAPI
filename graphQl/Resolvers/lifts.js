const Lift = require('../../models/lift');
const User = require('../../models/user');
const { user } = require('./helpers');
const validate = require('../../lib/validate');
const L = require('../../lib/limits');
const takeDailySlot = require('../../lib/dailySlot');
const { computeBoard } = require('../../lib/board');

const writeSlot = (userId) => takeDailySlot(userId, 'writeDay', 'writeCount', L.WRITES_PER_DAY);

// Shared output mapper so every resolver returns the same Lift shape (incl. sessions).
const mapLift = (lift) => ({
    _id: lift._doc._id.toString(),
    name: lift._doc.name,
    weight: lift._doc.weight,
    sets: lift._doc.sets,
    reps: lift._doc.reps,
    type: lift._doc.type,
    pastWeights: lift._doc.pastWeights,
    sessions: (lift._doc.sessions || []).map(s => ({
        weight: s.weight,
        date: String(s.date),     // epoch ms as string (GraphQL Int can't hold it)
        seconds: s.seconds || 0,
        sets: s.sets ?? null,
        reps: s.reps ?? null
    })),
    creator: user.bind(this, lift._doc.creator)
});

module.exports = {
    // Cross-user strength leaderboard. Raw strength only (server has no
    // bodyweight) = sum of top-5 Epley estimated 1RMs across a user's lifts.
    leaderboard: async (args, req) => {
        if (!req.isAuth) {
            throw new Error('Not authenticated!');
        }
        const users = await User.find().populate('createdLifts');
        const { ranked, byId } = computeBoard(users);
        const me = byId.get(req.userId);
        const total = ranked.length;
        const isRanked = !!(me && me.ranked);
        const rank = isRanked ? me.rank : 0;
        const percentile = (isRanked && total > 0) ? Math.max(1, Math.round((rank / total) * 100)) : 100;
        const myDays = me ? me.days : 0;

        return {
            total,
            rank,
            percentile,
            score: me ? me.score : 0,
            ranked: isRanked,
            sessionsLogged: myDays,
            sessionsNeeded: me ? me.sessionsNeeded : 3,
            top: ranked.slice(0, 3).map(s => ({ username: s.username, score: s.score })),
        };
    },

    userLifts: (args, req) => {
        if (!req.isAuth) {
            throw new Error('Not authenticated!');
        }
        return Lift.find({ creator: req.userId }).then(lifts => {
            return lifts.map(mapLift);
        }).catch(err => {
            console.log(err);
            throw err;
        });
    },

    createLift: async (args, req) => {
        if (!req.isAuth) {
            throw new Error('Not authenticated!');
        }
        const input = validate.liftInput(args.liftInput);
        await writeSlot(req.userId);
        if (await Lift.countDocuments({ creator: req.userId }) >= L.MAX_LIFTS) {
            throw (new Error(`Your library is full (${L.MAX_LIFTS} lifts). Delete some you don't use to add more.`));
        }
        // Notes import sends each dated session it found; otherwise the lift
        // starts with one session today, as before.
        const history = validate.history(args.liftInput.history);
        const w = history.length
            ? Math.max(input.weight || 0, ...history.map(h => h.weight))
            : input.weight;
        // Duplicate handling lives on the client (a soft confirm) so users can
        // intentionally keep name variants — the server accepts the create.
        const lift = new Lift({
            ...input,
            weight: w,
            creator: req.userId,
            pastWeights: history.length ? history.map(h => h.weight) : [w],
            sessions: history.length ? history : [{ weight: w, date: Date.now(), seconds: 0 }]
        });
        let createdLift;
        return lift.save().then(result => {
            createdLift = mapLift(result);
            return User.findById(req.userId).then(user => {
                if (!user) {
                    throw new Error('User not found.');
                }
                user.createdLifts.push(lift);
                return user.save();
            })
            .then(() => createdLift)
            .catch(err => {
                console.log(err);
                throw err;
            });
        });
    },

    editLift: async (args, req) => {
        if (!req.isAuth) {
            throw new Error('Not authenticated!');
        }
        await writeSlot(req.userId);
        return Lift.findById(args.liftId).then(lift => {
            if (!lift) {
                throw new Error('Lift not found.');
            }
            if (lift.creator.toString() !== req.userId) {
                throw new Error('Not authorized to edit this lift.');
            }
            const oldWeight = lift.weight;
            const input = validate.liftInput(args.liftInput || {}, { partial: true });
            lift.name = input.name || lift.name;
            lift.weight = input.weight || lift.weight;
            lift.sets = input.sets || lift.sets;
            lift.reps = input.reps || lift.reps;
            lift.type = input.type || lift.type;
            // Keep pastWeights and sessions aligned when the weight changes
            if (input.weight && input.weight !== oldWeight) {
                lift.pastWeights.push(input.weight);
                lift.sessions.push({ weight: input.weight, date: Date.now(), seconds: 0 });
            }
            return lift.save();
        }).then(mapLift).catch(err => {
            console.log(err);
            throw err;
        });
    },

    // Log a completed workout session: always records a new entry (even if the
    // weight equals the current max) with the date and how long it took.
    logSession: async (args, req) => {
        if (!req.isAuth) {
            throw new Error('Not authenticated!');
        }
        await writeSlot(req.userId);
        return Lift.findById(args.liftId).then(lift => {
            if (!lift) {
                throw new Error('Lift not found.');
            }
            if (lift.creator.toString() !== req.userId) {
                throw new Error('Not authorized to edit this lift.');
            }
            const w = validate.clampInt(args.weight, 0, 2000, 'Weight');
            // At the cap, drop the oldest session so logging never stops working.
            if ((lift.sessions || []).length >= L.MAX_SESSIONS_PER_LIFT) {
                lift.sessions.splice(0, lift.sessions.length - L.MAX_SESSIONS_PER_LIFT + 1);
                lift.pastWeights.splice(0, Math.max(0, lift.pastWeights.length - L.MAX_SESSIONS_PER_LIFT + 1));
            }
            lift.pastWeights.push(w);
            lift.sessions.push({ weight: w, date: Date.now(), seconds: validate.clampInt(args.seconds || 0, 0, 86400, 'Duration') });
            if (w > lift.weight) lift.weight = w; // a new PR raises the working max
            return lift.save();
        }).then(mapLift).catch(err => {
            console.log(err);
            throw err;
        });
    },

    deleteLift: (args, req) => {
        if (!req.isAuth) {
            throw new Error('Not authenticated!');
        }
        let liftToDelete;
        return Lift.findById(args.liftId).then(found => {
            if (!found) {
                throw new Error('Lift not found.');
            }
            if (found.creator.toString() !== req.userId) {
                throw new Error('Not authorized to delete this lift.');
            }
            liftToDelete = found;
            return User.findById(found.creator);
        }).then(user => {
            if (!user) {
                throw new Error('User not found.');
            }
            user.createdLifts = user.createdLifts.filter(id => id.toString() !== args.liftId);
            return user.save();
        }).then(() => {
            return Lift.findByIdAndDelete(args.liftId);
        }).then(result => {
            if (!result) {
                throw new Error('Failed to delete lift.');
            }
            return { ...result._doc, _id: result._doc._id.toString() };
        }).catch(err => {
            console.log(err);
            throw err;
        });
    }
};
