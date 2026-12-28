// The key that signs and checks sign-in tokens. It must come from the server's
// environment (Vercel > Settings > Environment Variables > JWT_SECRET), never
// from code: this repo is public, so a key written here lets anyone sign in
// as anyone. With no key set, sign-in fails closed instead of using a guessable one.
module.exports = function jwtSecret() {
    const s = process.env.JWT_SECRET;
    if (!s || s.length < 32) {
        throw new Error('Sign-in is not configured on the server (JWT_SECRET missing).');
    }
    return s;
};
