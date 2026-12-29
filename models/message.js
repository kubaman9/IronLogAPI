const mongoose = require('mongoose');
const Schema = mongoose.Schema;

// A message between two friends: a plain note, or an invite to train
// together (kind "invite", with the split), or a reply to one.
const messageSchema = new Schema({
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['text', 'invite', 'yes', 'no'], default: 'text' },
    text: { type: String, default: '' },
    split: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
    readAt: { type: Date, default: null },
});
messageSchema.index({ from: 1, to: 1, createdAt: -1 });
messageSchema.index({ to: 1, readAt: 1 });

module.exports = mongoose.model('Message', messageSchema);
