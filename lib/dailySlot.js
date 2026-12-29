const User = require('../models/user');

// Counts one action against a per-account daily allowance (UTC day).
// dayField/countField are fields on the user document. Each step is a single
// atomic update, so two requests at once can't both slip past the limit.
module.exports = async function takeDailySlot(userId, dayField, countField, limit, message) {
    const today = new Date().toISOString().slice(0, 10);
    const same = await User.updateOne(
        { _id: userId, [dayField]: today, [countField]: { $lt: limit } },
        { $inc: { [countField]: 1 } }
    );
    if (same.matchedCount) return;
    const fresh = await User.updateOne(
        { _id: userId, [dayField]: { $ne: today } },
        { $set: { [dayField]: today, [countField]: 1 } }
    );
    if (fresh.matchedCount) return;
    throw new Error(message || "You've hit today's limit. Try again tomorrow.");
};
