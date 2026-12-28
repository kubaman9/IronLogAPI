// Bounds on what clients can store, so one request can't bloat a user's
// document (Mongo caps documents at 16 MB) or save nonsense values.
const clampInt = (v, lo, hi, field) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`${field} must be between ${lo} and ${hi}.`);
    return Math.round(n);
};
const cleanText = (v, max, field) => {
    const s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
    if (!s) throw new Error(`${field} is required.`);
    if (s.length > max) throw new Error(`${field} is too long (max ${max}).`);
    return s;
};

const MIN_DATE = Date.UTC(2000, 0, 1);
const MAX_HISTORY = 500;

function liftInput(input, { partial = false } = {}) {
    const out = {};
    if (!partial || input.name != null) out.name = cleanText(input.name, 80, 'Name');
    if (!partial || input.type != null) out.type = cleanText(input.type, 30, 'Type');
    if (input.weight != null) out.weight = clampInt(input.weight, 0, 2000, 'Weight');
    if (!partial || input.sets != null) out.sets = clampInt(input.sets, 1, 50, 'Sets');
    if (!partial || input.reps != null) out.reps = clampInt(input.reps, 1, 1000, 'Reps');
    return out;
}

// Dated sessions sent with a new lift (from notes import), oldest first.
function history(list) {
    if (!Array.isArray(list) || !list.length) return [];
    if (list.length > MAX_HISTORY) throw new Error(`Too many dated sessions (max ${MAX_HISTORY}).`);
    const latest = Date.now() + 2 * 86400000;
    return list.map(h => {
        const date = Number(h.date);
        if (!Number.isFinite(date) || date < MIN_DATE || date > latest) throw new Error('A session date is out of range.');
        return {
            date,
            weight: clampInt(h.weight, 0, 2000, 'Weight'),
            seconds: 0,
            ...(h.sets != null ? { sets: clampInt(h.sets, 1, 50, 'Sets') } : {}),
            ...(h.reps != null ? { reps: clampInt(h.reps, 1, 1000, 'Reps') } : {}),
        };
    }).sort((a, b) => a.date - b.date);
}

function workout(w) {
    const lifts = Array.isArray(w.lifts) ? w.lifts : [];
    const prs = Array.isArray(w.prs) ? w.prs : [];
    if (lifts.length > 60 || prs.length > 60) throw new Error('Workout has too many lifts.');
    return {
        mode: cleanText(w.mode, 20, 'Mode'),
        durationSec: clampInt(w.durationSec || 0, 0, 86400, 'Duration'),
        doneSets: clampInt(w.doneSets || 0, 0, 2000, 'Sets'),
        totalSets: clampInt(w.totalSets || 0, 0, 2000, 'Sets'),
        volume: clampInt(w.volume || 0, 0, 100000000, 'Volume'),
        lifts: lifts.map(l => ({ name: cleanText(l.name, 80, 'Lift name'), type: cleanText(l.type, 30, 'Lift type') })),
        prs: prs.map(p => cleanText(p, 120, 'PR')),
    };
}

module.exports = { clampInt, cleanText, liftInput, history, workout };
