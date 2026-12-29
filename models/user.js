const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const userSchema = new Schema({
    email: { type: String, required: true },
    password: { type: String, required: true },
    createdLifts: [{
        type: Schema.Types.ObjectId,
        ref: 'Lift'
    }],
    // Account-backed so they follow the user across devices.
    bodyweight: [{
        date: { type: Number },   // epoch ms, normalized to start-of-day
        weight: { type: Number }, // lbs (canonical)
    }],
    bodyweightGoal: { type: Number, default: null },
    workouts: [{
        date: { type: Number },
        mode: { type: String },
        deload: { type: Boolean },
        pushIt: { type: Boolean },
        durationSec: { type: Number },
        doneSets: { type: Number },
        totalSets: { type: Number },
        volume: { type: Number },
        lifts: [{ name: String, type: { type: String } }],
        prs: [String],
    }],
    // Notes-import allowance: how many imports ran on importDay (YYYY-MM-DD, UTC).
    importDay: { type: String, default: null },
    importCount: { type: Number, default: 0 },
    // Bug-report allowance, same idea.
    reportDay: { type: String, default: null },
    reportCount: { type: Number, default: 0 },
    // Daily write and message allowances (see lib/limits.js).
    writeDay: { type: String, default: null },
    writeCount: { type: Number, default: 0 },
    msgDay: { type: String, default: null },
    msgCount: { type: Number, default: 0 },
    // Friends: what friends can see, and the split you said you'll hit next.
    shareWithFriends: { type: Boolean, default: true },
    // People this user blocked: no friend requests or messages either way.
    blocked: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    nextSplit: {
        name: { type: String, default: null },
        setAt: { type: Number, default: 0 },
    },
});

module.exports = mongoose.model('User', userSchema);
