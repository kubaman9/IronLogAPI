const bcrypt = require('bcryptjs');
const User = require('../../models/user');
const Lift = require('../../models/lift');
const validate = require('../../lib/validate');

const MAX_WORKOUTS = 60;
const dayStart = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

// Output mappers (date stored as Number, returned as String to dodge GraphQL Int limits).
const mapBody = (user) => ({
    entries: (user.bodyweight || [])
        .slice()
        .sort((a, b) => a.date - b.date)
        .map(e => ({ date: String(e.date), weight: e.weight })),
    goal: user.bodyweightGoal ?? null,
});

const mapWorkouts = (user) =>
    (user.workouts || [])
        .slice()
        .sort((a, b) => b.date - a.date) // newest first
        .map(w => ({
            date: String(w.date),
            mode: w.mode,
            deload: !!w.deload,
            pushIt: !!w.pushIt,
            durationSec: w.durationSec || 0,
            doneSets: w.doneSets || 0,
            totalSets: w.totalSets || 0,
            volume: w.volume || 0,
            lifts: (w.lifts || []).map(l => ({ name: l.name, type: l.type })),
            prs: w.prs || [],
        }));

const requireUser = async (req) => {
    if (!req.isAuth) throw new Error('Unauthenticated.');
    const user = await User.findById(req.userId);
    if (!user) throw new Error('User not found.');
    return user;
};

module.exports = {
    userBody: async (args, req) => {
        const user = await requireUser(req);
        return mapBody(user);
    },

    workoutHistory: async (args, req) => {
        const user = await requireUser(req);
        return mapWorkouts(user);
    },

    // Upsert one body-weight entry per calendar day (re-logging today overwrites).
    logBodyweight: async (args, req) => {
        const user = await requireUser(req);
        const weight = Math.round((args.weight || 0) * 10) / 10;
        if (!(weight > 0) || weight > 1500) throw new Error('Weight must be between 0 and 1500.');
        if ((user.bodyweight || []).length >= 5000) throw new Error('Too many body-weight entries.');
        const key = dayStart(args.date ? parseInt(args.date, 10) : Date.now());
        user.bodyweight = (user.bodyweight || []).filter(e => dayStart(e.date) !== key);
        user.bodyweight.push({ date: key, weight });
        await user.save();
        return mapBody(user);
    },

    removeBodyweight: async (args, req) => {
        const user = await requireUser(req);
        const key = dayStart(parseInt(args.date, 10));
        user.bodyweight = (user.bodyweight || []).filter(e => dayStart(e.date) !== key);
        await user.save();
        return mapBody(user);
    },

    setBodyweightGoal: async (args, req) => {
        const user = await requireUser(req);
        user.bodyweightGoal = (args.goal && args.goal > 0 && args.goal <= 1500) ? args.goal : null;
        await user.save();
        return mapBody(user);
    },

    // Prepend a workout summary, cap the stored history.
    logWorkout: async (args, req) => {
        const user = await requireUser(req);
        const w = args.workout;
        const date = w.date ? parseInt(w.date, 10) : Date.now();
        user.workouts = [{
            date: Number.isFinite(date) ? date : Date.now(),
            deload: !!w.deload,
            pushIt: !!w.pushIt,
            ...validate.workout(w),
        }, ...(user.workouts || [])].slice(0, MAX_WORKOUTS);
        await user.save();
        return mapWorkouts(user);
    },

    // Deletes the account and every lift it owns. App Store and Google Play
    // both require in-app account deletion for apps that let people sign up.
    // Asks for the password again so a stolen phone session can't do it alone.
    deleteAccount: async (args, req) => {
        const user = await requireUser(req);
        const ok = await bcrypt.compare(String(args.password || ''), user.password);
        if (!ok) throw new Error('Password is incorrect.');
        await Lift.deleteMany({ creator: user._id });
        await User.deleteOne({ _id: user._id });
        return true;
    },
};
