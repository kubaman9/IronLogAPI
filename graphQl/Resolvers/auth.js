const User = require('../../models/user');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const jwtSecret = require('../../lib/jwtSecret');

// The "email" field is the account's username in both apps (any text, not
// necessarily an email). Same sign-in error for a wrong name or a wrong
// password, so nobody can probe which usernames exist.
const BAD_LOGIN = 'Username or password is incorrect.';
const CASE_INSENSITIVE = { locale: 'en', strength: 2 };

// A real hash, made once, so a missing username costs the same bcrypt time.
let dummyHash = null;
const dummy = async () => dummyHash || (dummyHash = await bcrypt.hash('no-such-account', 12));

const cleanName = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim();

module.exports = {
    createUser: async (args) => {
        const email = cleanName(args.userInput && args.userInput.email);
        const password = String((args.userInput && args.userInput.password) || '');
        if (email.length < 3 || email.length > 60) {
            throw new Error('Username must be 3 to 60 characters.');
        }
        if (password.length < 6 || password.length > 72) {
            throw new Error('Password must be 6 to 72 characters.');
        }
        // "Kuba" and "kuba" count as the same name, so no look-alike accounts.
        const existing = await User.findOne({ email }).collation(CASE_INSENSITIVE);
        if (existing) {
            throw new Error('That username is taken.');
        }
        const hashedPassword = await bcrypt.hash(password, 12);
        const user = await new User({ email, password: hashedPassword }).save();
        return { _id: user.id, email: user.email, createdLifts: user.createdLifts };
    },

    login: async (args) => {
        const email = cleanName(args.email);
        const password = String(args.password || '');
        if (!email || !password || password.length > 200) throw new Error(BAD_LOGIN);
        // Exact match first (older accounts), then any letter case.
        const user = await User.findOne({ email }) ||
            await User.findOne({ email }).collation(CASE_INSENSITIVE);
        if (!user) {
            // Spend about the same time as a real check so timing gives nothing away.
            await bcrypt.compare(password, await dummy()).catch(() => false);
            throw new Error(BAD_LOGIN);
        }
        const isEqual = await bcrypt.compare(password, user.password);
        if (!isEqual) {
            throw new Error(BAD_LOGIN);
        }
        const token = jwt.sign(
            { userId: user.id, email: user.email },
            jwtSecret(),
            { expiresIn: '2h', algorithm: 'HS256' }
        );
        return { userId: user.id, token: token, tokenExpiration: 2 };
    }
};
