const liftResolvers = require('./lifts');
const authResolvers = require('./auth');
const noteResolvers = require('./notes');
const accountResolvers = require('./account');
const friendResolvers = require('./friends');

module.exports = {
    ...liftResolvers,
    ...authResolvers,
    ...noteResolvers,
    ...accountResolvers,
    ...friendResolvers
};