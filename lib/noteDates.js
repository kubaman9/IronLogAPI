// Finds workout dates written in pasted notes and marks them so each lift can
// be filed on the day it was done. Pure functions, no network: unit-tested in
// test/noteDates.test.js.
//
// annotateDates(text, now) -> { text, dates }
//   text:  the notes with every date line replaced by "@@DATE YYYY-MM-DD@@"
//          (any label left on the line, like "Push day", is kept after it)
//   dates: the YYYY-MM-DD strings found, in the order they appear

const MONTHS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
    dec: 12, december: 12,
};
const MONTH_RE = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const WEEKDAY_RE = '(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|sday|rsday|urday)?';

// Order matters: the first pattern that matches a line wins.
const PATTERNS = [
    // 2026-03-14, 2026/3/14, 2026.03.14
    { re: /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/, kind: 'ymd' },
    // 3/14/2026, 3-14-26, 14.03.2026 (a dot needs the year, so "3.5" never counts)
    { re: /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\b/, kind: 'mdy' },
    { re: /\b(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})\b/, kind: 'mdy' },
    // March 14, Mar 14th, Mar. 14 2026, March 14, 2026
    { re: new RegExp(`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, 'i'), kind: 'Md' },
    // 14 March, 14th Mar 2026
    { re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_RE})\\b\\.?(?:,?\\s+(\\d{4}))?`, 'i'), kind: 'dM' },
    // 3/14 or 3-14 with no year
    // ("5/3/1 week 2" is a program, not May 3, hence the look-around)
    { re: /(?<![\d/.-])\b(\d{1,2})[/-](\d{1,2})\b(?![/.-]\d)/, kind: 'md' },
];

// A line that logs a set: "185x5", "3 x 10", "185 lbs", "80kg", "135#".
const LIFT_CONTENT = /\d\s*[x×*]\s*\d|\d\s*(?:lbs?|kgs?|#)\b|\d\s*reps?\b|\d\s*sets?\b/i;
// What may come before a date at the start of a line: bullets, weekday, "Day", "Workout".
const LEAD_RE = new RegExp(`^[\\s\\-*•#>|:.,()\\[\\]]*(?:(?:${WEEKDAY_RE})\\.?,?\\s*|(?:day|week|wk|workout|session|date)\\s*\\d*\\s*[:\\-–]?\\s*)*`, 'i');

const SPLIT_WORDS = new RegExp(`\\b(?:${WEEKDAY_RE}|day|week|wk|workout|session|gym|lift|push|pull|legs?|upper|lower|full\\s*body|chest|back|arms?|shoulders?|cardio)\\b`, 'i');

const UNIT_AFTER = /^\s*(?:x\b|×|\*|sets?\b|reps?\b|rounds?\b|min|sec|s\b|mi\b|miles?\b|km\b|lbs?\b|kgs?\b|%|@)/i;

const pad = (n) => String(n).padStart(2, '0');
const isoOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const fullYear = (y) => (y < 100 ? 2000 + y : y);

function findDate(line) {
    for (const p of PATTERNS) {
        const m = p.re.exec(line);
        if (m) return { m, kind: p.kind, index: m.index, length: m[0].length };
    }
    return null;
}

// Turns a match into raw parts; month/day may still be swapped for D/M notes.
function partsOf(hit) {
    const g = hit.m;
    switch (hit.kind) {
        case 'ymd': return { y: +g[1], a: +g[2], b: +g[3], fixed: true };
        case 'mdy': {
            // 14.03.2026 is day-first (European style); 3/14/2026 is US style.
            const dot = g[0].includes('.');
            return { y: fullYear(+g[3]), a: dot ? +g[2] : +g[1], b: dot ? +g[1] : +g[2], fixed: dot };
        }
        case 'Md': return { y: g[3] ? +g[3] : null, a: MONTHS[g[1].toLowerCase()], b: +g[2], fixed: true };
        case 'dM': return { y: g[3] ? +g[3] : null, a: MONTHS[g[2].toLowerCase()], b: +g[1], fixed: true };
        case 'md': return { y: null, a: +g[1], b: +g[2], fixed: false };
        default: return null;
    }
}

const validMD = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y || 2024, m);

/**
 * @param {string} text  pasted notes
 * @param {Date}   now   reference "today" (dates may not be later than now + 1 day)
 */
function annotateDates(text, now = new Date()) {
    const lines = String(text || '').split(/\r?\n/);
    const todayKey = isoOf(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
    const latest = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

    // Pass 1: find candidate date lines.
    const cands = [];
    lines.forEach((line, i) => {
        const hit = findDate(line);
        if (!hit) return;
        const lead = LEAD_RE.exec(line);
        const atStart = hit.index <= (lead ? lead[0].length : 0);
        const rest = (line.slice(0, hit.index) + ' ' + line.slice(hit.index + hit.length)).trim();
        // A heading has no sets on it and no weight-like number (2+ digits).
        const header = !LIFT_CONTENT.test(rest) && !/\b\d{2,}\b/.test(rest.replace(LEAD_RE, ''));
        // "3/14 bench 185x5" (date first) or "Push day 3/14" (no sets on the line).
        // A date in the middle of a set line ("curls 3x8-10") is never a date.
        if (!atStart && !header) return;
        // A bare "3/10" after a lift name is more likely sets/reps than a date,
        // so mid-line it only counts next to a day word ("Push day 3/14").
        if (hit.kind === 'md' && !atStart && !SPLIT_WORDS.test(rest)) return;
        // "3-4 sets", "8-10 reps", "20-30 min" are ranges, not dates.
        const after = line.slice(hit.index + hit.length);
        if (hit.kind !== 'Md' && hit.kind !== 'dM' && UNIT_AFTER.test(after)) return;
        const parts = partsOf(hit);
        if (!parts) return;
        cands.push({ i, hit, parts, rest, header });
    });

    // Notes written day-first (14/03) flip every ambiguous date.
    const dayFirst = cands.some(c => !c.parts.fixed && c.parts.a > 12 && c.parts.b <= 12);

    const dates = [];
    const out = lines.slice();
    for (const c of cands) {
        let { y, a, b, fixed } = c.parts;
        let month = a, day = b;
        if (!fixed && (dayFirst || (a > 12 && b <= 12))) { month = b; day = a; }
        if (y == null) {
            // No year written: the latest such day that isn't in the future.
            y = now.getUTCFullYear();
            if (validMD(y, month, day) && Date.UTC(y, month - 1, day) > latest.getTime()) y -= 1;
        }
        if (!validMD(y, month, day)) continue;
        const ms = Date.UTC(y, month - 1, day);
        if (y < 2000 || ms > latest.getTime()) continue;
        const iso = isoOf(y, month, day);
        if (!dates.includes(iso)) dates.push(iso);
        let label = c.rest.replace(LEAD_RE, '').trim();
        if (!/[a-z0-9]/i.test(label)) label = '';
        out[c.i] = `@@DATE ${iso}@@` + (label ? ` ${label}` : '');
    }
    return { text: out.join('\n'), dates, todayKey };
}

// Noon UTC on that day, so it lands on the same calendar day in every US time zone.
const isoToMs = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d, 12);
};

module.exports = { annotateDates, isoToMs };
