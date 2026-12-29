const User = require('../../models/user');
const Lift = require('../../models/lift');
const Friendship = require('../../models/friendship');
const Message = require('../../models/message');
const { computeBoard } = require('../../lib/board');
const { splitOf, nextSplit, SPLITS } = require('../../lib/splits');
const L = require('../../lib/limits');
const takeDailySlot = require('../../lib/dailySlot');
const Report = require('../../models/report');
const { checkMessage } = require('../../lib/messageFilter');

// Friends: add by exact username (no public directory), accept, then each
// side sees the other's rank, next split and recent PRs, and can message or
// invite them to train. Someone who turns off sharing shows only their name.
// Nothing here is visible to people who aren't accepted friends.

const CASE_INSENSITIVE = { locale: 'en', strength: 2 };
const PR_WINDOW_MS = 14 * 86400000;

const requireUser = async (req) => {
    if (!req.isAuth) throw new Error('Unauthenticated.');
    const user = await User.findById(req.userId);
    if (!user) throw new Error('User not found.');
    return user;
};
const nameOf = (u) => String((u && u.email) || 'lifter').split('@')[0];
const idStr = (v) => String(v && v._id ? v._id : v);

const linksOf = (userId) => Friendship.find({ $or: [{ requester: userId }, { recipient: userId }] });
const otherId = (f, me) => (idStr(f.requester) === idStr(me) ? idStr(f.recipient) : idStr(f.requester));

async function requireFriend(meId, friendId) {
    const f = await Friendship.findOne({
        status: 'accepted',
        $or: [{ requester: meId, recipient: friendId }, { requester: friendId, recipient: meId }],
    });
    if (!f) throw new Error('You can only do that with friends.');
    return f;
}

// Newest workout first.
const sortedWorkouts = (u) => (u.workouts || []).slice().sort((a, b) => b.date - a.date);

function splitInfo(u) {
    const ws = sortedWorkouts(u);
    const last = ws[0];
    const lastSplit = last ? splitOf((last.lifts || []).map(l => l.type)) : null;
    const chosen = u.nextSplit && u.nextSplit.name && (!last || u.nextSplit.setAt > last.date);
    return {
        lastWorkout: last ? String(last.date) : null,
        lastSplit,
        nextSplit: chosen ? u.nextSplit.name : nextSplit(ws.slice(0, 6)),
        nextSplitChosen: !!chosen,
    };
}

// PRs in the last 14 days: a session heavier than every earlier session of that lift.
function recentPrs(lifts) {
    const since = Date.now() - PR_WINDOW_MS;
    const out = [];
    for (const l of lifts || []) {
        let best = 0;
        const sessions = (l.sessions || []).slice().sort((a, b) => a.date - b.date);
        sessions.forEach((s, i) => {
            if (i > 0 && s.weight > best && s.date >= since) out.push({ lift: l.name, weight: s.weight, date: String(s.date) });
            best = Math.max(best, s.weight || 0);
        });
    }
    return out.sort((a, b) => Number(b.date) - Number(a.date)).slice(0, 5);
}

module.exports = {
    friends: async (args, req) => {
        const me = await requireUser(req);
        const links = await linksOf(me._id);
        const acceptedIds = links.filter(f => f.status === 'accepted').map(f => otherId(f, me._id));
        const pending = links.filter(f => f.status === 'pending');

        const users = await User.find().populate('createdLifts');
        const { byId } = computeBoard(users);
        const usersById = new Map(users.map(u => [idStr(u._id), u]));

        const unreadAgg = await Message.aggregate([
            { $match: { to: me._id, readAt: null } },
            { $group: { _id: '$from', n: { $sum: 1 } } },
        ]);
        const unread = new Map(unreadAgg.map(r => [idStr(r._id), r.n]));

        const friends = acceptedIds.map(fid => {
            const u = usersById.get(fid);
            if (!u) return null;
            const base = { userId: fid, username: nameOf(u), unread: unread.get(fid) || 0 };
            if (u.shareWithFriends === false) {
                return { ...base, sharing: false, ranked: false, rank: 0, total: 0, score: 0, sessionsNeeded: 0, lastWorkout: null, lastSplit: null, nextSplit: null, nextSplitChosen: false, recentPrs: [] };
            }
            const b = byId.get(fid) || {};
            return {
                ...base, sharing: true,
                ranked: !!b.ranked, rank: b.rank || 0, total: b.total || 0, score: b.score || 0, sessionsNeeded: b.sessionsNeeded || 0,
                ...splitInfo(u),
                recentPrs: recentPrs(u.createdLifts),
            };
        }).filter(Boolean).sort((a, b) => b.unread - a.unread || a.username.localeCompare(b.username));

        const requests = pending.map(f => {
            const oid = otherId(f, me._id);
            const u = usersById.get(oid);
            return u ? { userId: oid, username: nameOf(u), incoming: idStr(f.recipient) === idStr(me._id), createdAt: String(f.createdAt.getTime()) } : null;
        }).filter(Boolean);

        const mine = splitInfo(me);
        return {
            friends, requests,
            sharing: me.shareWithFriends !== false,
            mySplit: mine.nextSplit,
            mySplitChosen: mine.nextSplitChosen,
        };
    },

    sendFriendRequest: async (args, req) => {
        const me = await requireUser(req);
        const name = String(args.username || '').trim();
        if (!name) throw new Error('Enter a username.');
        const target = await User.findOne({ email: name }) || await User.findOne({ email: name }).collation(CASE_INSENSITIVE);
        const blockedEitherWay = target && (
            (me.blocked || []).some(b => idStr(b) === idStr(target._id)) ||
            (target.blocked || []).some(b => idStr(b) === idStr(me._id)));
        // A block looks the same as a name that doesn't exist.
        if (!target || blockedEitherWay) throw new Error('No one with that username. Check the spelling.');
        if (idStr(target._id) === idStr(me._id)) throw new Error("That's you.");
        await takeDailySlot(me._id, 'writeDay', 'writeCount', L.WRITES_PER_DAY);
        const existing = await Friendship.findOne({ $or: [{ requester: me._id, recipient: target._id }, { requester: target._id, recipient: me._id }] });
        if (existing) {
            if (existing.status === 'accepted') throw new Error("You're already friends.");
            if (idStr(existing.requester) === idStr(me._id)) throw new Error('Request already sent.');
            existing.status = 'accepted'; // they asked first: this accepts it
            await existing.save();
            return 'accepted';
        }
        const links = await linksOf(me._id);
        if (links.filter(f => f.status === 'accepted').length >= L.MAX_FRIENDS) throw new Error(`You can have up to ${L.MAX_FRIENDS} friends.`);
        if (links.filter(f => f.status === 'pending' && idStr(f.requester) === idStr(me._id)).length >= L.MAX_PENDING_REQUESTS) {
            throw new Error('Too many requests waiting. Try again once some are answered.');
        }
        await Friendship.create({ requester: me._id, recipient: target._id });
        return 'sent';
    },

    respondFriendRequest: async (args, req) => {
        const me = await requireUser(req);
        const f = await Friendship.findOne({ requester: args.userId, recipient: me._id, status: 'pending' });
        if (!f) throw new Error('That request is gone.');
        if (args.accept) { f.status = 'accepted'; await f.save(); }
        else await Friendship.deleteOne({ _id: f._id });
        return true;
    },

    // Unfriend, or cancel a request you sent. Also clears the messages between you.
    removeFriend: async (args, req) => {
        const me = await requireUser(req);
        const pair = [{ requester: me._id, recipient: args.userId }, { requester: args.userId, recipient: me._id }];
        await Friendship.deleteMany({ $or: pair });
        await Message.deleteMany({ $or: [{ from: me._id, to: args.userId }, { from: args.userId, to: me._id }] });
        return true;
    },

    messages: async (args, req) => {
        const me = await requireUser(req);
        await requireFriend(me._id, args.friendId);
        const list = await Message.find({ $or: [{ from: me._id, to: args.friendId }, { from: args.friendId, to: me._id }] })
            .sort({ createdAt: -1 }).limit(50);
        await Message.updateMany({ from: args.friendId, to: me._id, readAt: null }, { $set: { readAt: new Date() } });
        return list.reverse().map(m => ({
            id: idStr(m._id), fromMe: idStr(m.from) === idStr(me._id), kind: m.kind,
            text: m.text || '', split: m.split, createdAt: String(m.createdAt.getTime()),
        }));
    },

    sendMessage: async (args, req) => {
        const me = await requireUser(req);
        await requireFriend(me._id, args.friendId);
        const kind = ['text', 'invite', 'yes', 'no'].includes(args.kind) ? args.kind : 'text';
        const text = String(args.text || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 280);
        const split = args.split && SPLITS.includes(args.split) ? args.split : null;
        if (kind === 'text' && !text) throw new Error('Type a message.');
        const blocked = checkMessage(text);
        if (blocked) throw new Error(blocked);
        await takeDailySlot(me._id, 'msgDay', 'msgCount', L.MESSAGES_PER_DAY, "You've sent a lot today. Try again tomorrow.");
        await Message.create({ from: me._id, to: args.friendId, kind, text, split });
        // Keep only the newest messages for this pair.
        const old = await Message.find({ $or: [{ from: me._id, to: args.friendId }, { from: args.friendId, to: me._id }] })
            .sort({ createdAt: -1 }).skip(L.MESSAGES_KEPT_PER_FRIEND).select('_id');
        if (old.length) await Message.deleteMany({ _id: { $in: old.map(m => m._id) } });
        return true;
    },

    // Block: unfriends, deletes your messages, and stops requests and messages
    // both ways. Apple requires a way to block abusive users in apps with
    // user-to-user messaging. An optional reason files a report too.
    blockUser: async (args, req) => {
        const me = await requireUser(req);
        if (idStr(args.userId) === idStr(me._id)) throw new Error("You can't block yourself.");
        const other = await User.findById(args.userId);
        if (!other) return true;
        const pair = [{ requester: me._id, recipient: other._id }, { requester: other._id, recipient: me._id }];
        await Friendship.deleteMany({ $or: pair });
        await Message.deleteMany({ $or: [{ from: me._id, to: other._id }, { from: other._id, to: me._id }] });
        if (!(me.blocked || []).some(b => idStr(b) === idStr(other._id))) {
            me.blocked = [...(me.blocked || []), other._id].slice(-500);
            await me.save();
        }
        const reason = String(args.reason || '').trim();
        if (reason) await Report.create({ user: me._id, username: me.email, message: `[user report] ${nameOf(other)} (${idStr(other._id)}): ${reason.slice(0, 2000)}`, build: 'block', platform: '' });
        return true;
    },

    // Report a user's messages or behavior without blocking (saved for review).
    reportUser: async (args, req) => {
        const me = await requireUser(req);
        const reason = String(args.reason || '').trim();
        if (reason.length < 3) throw new Error('Say briefly what happened.');
        await takeDailySlot(me._id, 'reportDay', 'reportCount', 5, "Thanks! You've sent the most reports for today.");
        const other = await User.findById(args.userId);
        await Report.create({ user: me._id, username: me.email, message: `[user report] ${other ? nameOf(other) : '(deleted)'} (${idStr(args.userId)}): ${reason.slice(0, 2000)}`, build: 'report', platform: '' });
        return true;
    },

    setNextSplit: async (args, req) => {
        const me = await requireUser(req);
        const name = args.split && SPLITS.includes(args.split) ? args.split : null;
        me.nextSplit = name ? { name, setAt: Date.now() } : { name: null, setAt: 0 };
        await me.save();
        return true;
    },

    setFriendSharing: async (args, req) => {
        const me = await requireUser(req);
        me.shareWithFriends = !!args.on;
        await me.save();
        return true;
    },
};
