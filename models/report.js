const mongoose = require('mongoose');
const Schema = mongoose.Schema;

// A bug report sent from the app's Profile > Report a problem.
// Read them in MongoDB Atlas (collection "reports").
const reportSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    username: { type: String },
    message: { type: String, required: true },
    build: { type: String },
    platform: { type: String },
    createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Report', reportSchema);
