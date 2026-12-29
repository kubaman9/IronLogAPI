// Filter for friend messages (App Store guideline 1.2 asks apps with
// user-to-user messages for "a method for filtering objectionable material").
// Blocks links (the usual spam and scam route) and slurs or self-harm abuse.
// Deliberately short: it catches the worst cases, and Report/Block handle the rest.
const LINK = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|io|ru|xyz|link|ly|app|co)\b/i;
const ABUSE = [
    /\bn[i1!|]gg/i, /\bf[a@4]gg?[o0]t/i, /\bk[i1]ke\b/i, /\bsp[i1]c\b/i, /\bch[i1]nk\b/i,
    /\btr[a@4]nn(?:y|ie)/i, /\br[e3]t[a@4]rd/i, /\bkill\s*(?:your|ur)\s*self\b/i, /\bkys\b/i,
];

/** null when fine, otherwise the reason shown to the sender. */
function checkMessage(text) {
    const t = String(text || '');
    if (LINK.test(t)) return "Links can't be sent in messages.";
    if (ABUSE.some(re => re.test(t))) return "That message can't be sent.";
    return null;
}

module.exports = { checkMessage };
