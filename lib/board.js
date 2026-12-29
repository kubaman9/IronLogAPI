// Strength board shared by the leaderboard and the Friends tab.
// Raw strength only (the server has no body weight) = sum of a user's top-5
// Epley estimated 1RMs. A user is ranked after logging on SESSIONS_REQUIRED days.
const SESSIONS_REQUIRED = 3;

const sessionDayCount = (lifts) => {
    const days = new Set();
    (lifts || []).forEach(l => (l.sessions || []).forEach(s => {
        const ms = Number(s.date);
        if (ms) {
            const d = new Date(ms);
            days.add(`${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`);
        }
    }));
    return days.size;
};

const scoreOf = (lifts) => (lifts || []).map(l => {
    const pw = (l.pastWeights && l.pastWeights.length) ? l.pastWeights : [l.weight || 0];
    const max = Math.max(...pw);
    return Math.round(max * (1 + (l.reps || 1) / 30)); // Epley 1RM
}).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0);

/** users: User docs with createdLifts populated. Returns { everyone, ranked, byId }. */
function computeBoard(users) {
    const everyone = users.map(u => ({
        userId: u._id.toString(),
        username: String(u.email || 'lifter').split('@')[0],
        score: scoreOf(u.createdLifts),
        days: sessionDayCount(u.createdLifts),
    }));
    const ranked = everyone.filter(u => u.days >= SESSIONS_REQUIRED).sort((a, b) => b.score - a.score);
    const byId = new Map();
    everyone.forEach(u => {
        const idx = ranked.findIndex(r => r.userId === u.userId);
        byId.set(u.userId, {
            ...u,
            ranked: idx >= 0,
            rank: idx >= 0 ? idx + 1 : 0,
            total: ranked.length,
            sessionsNeeded: Math.max(0, SESSIONS_REQUIRED - u.days),
        });
    });
    return { everyone, ranked, byId, SESSIONS_REQUIRED };
}

module.exports = { computeBoard, SESSIONS_REQUIRED };
