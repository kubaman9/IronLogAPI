// Turns the model's JSON into the lifts the app imports, with each lift's
// dated sessions. Only dates that annotateDates() actually found in the notes
// are kept, so the model can't invent days. Pure: tested in test/importNotes.test.js.
const { isoToMs } = require('./noteDates');

const MAX_HISTORY = 400;
const int = (v, lo, hi, d) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

function buildImport(parsed, foundDates) {
    const allowed = new Set(foundDates || []);
    const lifts = Array.isArray(parsed && parsed.lifts) ? parsed.lifts : [];
    return lifts.filter(l => l && String(l.name || '').trim()).map(l => {
        const byDay = new Map();
        for (const e of Array.isArray(l.entries) ? l.entries : []) {
            const iso = String((e && e.date) || '').trim();
            if (!allowed.has(iso)) continue; // undated, or not a date in the notes
            const entry = {
                date: isoToMs(iso),
                weight: int(e.weight, 0, 2000, 0),
                sets: int(e.sets, 1, 50, int(l.sets, 1, 50, 3)),
                reps: int(e.reps, 1, 1000, int(l.reps, 1, 1000, 8)),
            };
            // Same lift twice on one day: keep the heavier entry.
            const prev = byDay.get(iso);
            if (!prev || entry.weight > prev.weight) byDay.set(iso, entry);
        }
        const history = [...byDay.values()].sort((a, b) => a.date - b.date).slice(-MAX_HISTORY);
        const latest = history[history.length - 1];
        const maxW = history.reduce((m, h) => Math.max(m, h.weight), 0);
        return {
            name: String(l.name).trim().slice(0, 80),
            type: String(l.type || 'Chest'),
            // Working max, as the app already treats "weight" (highest seen).
            weight: Math.max(int(l.weight, 0, 2000, 0), maxW),
            sets: latest ? latest.sets : int(l.sets, 1, 50, 3),
            reps: latest ? latest.reps : int(l.reps, 1, 1000, 8),
            duplicate: l.duplicate === true,
            history,
        };
    });
}

module.exports = { buildImport, MAX_HISTORY };
