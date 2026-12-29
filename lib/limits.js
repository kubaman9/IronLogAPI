// Per-account storage and rate caps. Picked well above what a real lifter
// uses, so they only stop runaway clients or abuse:
// - a "lift" is one exercise in the library; most people have 20 to 80.
// - a session is one logged day of one lift; 3000 is ~8 years of that lift daily.
// - writes per day covers every log/edit; a 2-hour workout is ~100.
module.exports = {
    MAX_LIFTS: 500,
    MAX_SESSIONS_PER_LIFT: 3000,
    MAX_BODYWEIGHT_ENTRIES: 3000,
    MAX_WORKOUTS_KEPT: 120,
    MAX_FRIENDS: 200,
    MAX_PENDING_REQUESTS: 50,
    WRITES_PER_DAY: 2000,
    MESSAGES_PER_DAY: 100,
    MESSAGES_KEPT_PER_FRIEND: 200,
};
