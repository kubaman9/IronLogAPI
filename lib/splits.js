// Names a workout's split from the muscle groups of its lifts, and guesses
// the next one from recent workouts. Pure: tested in test/splits.test.js.
const SPLITS = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full body', 'Arms', 'Cardio'];
const GROUP = {
    Chest: 'push', Shoulders: 'push', Tricept: 'push',
    Back: 'pull', Bicept: 'pull', Forearms: 'pull',
    Legs: 'legs',
};

/** "Push", "Pull", "Legs", "Upper", "Full body", "Arms", "Cardio" or null. */
function splitOf(types) {
    const counts = { push: 0, pull: 0, legs: 0 };
    let arms = 0, cardio = 0, total = 0;
    for (const t of types || []) {
        if (t === 'Cardio') { cardio++; continue; }
        if (t === 'Abbs') continue;
        const g = GROUP[t];
        if (!g) continue;
        counts[g]++; total++;
        if (t === 'Bicept' || t === 'Tricept' || t === 'Forearms') arms++;
    }
    if (!total) return cardio ? 'Cardio' : null;
    if (arms === total) return 'Arms';
    const share = (g) => counts[g] / total;
    if (share('legs') >= 0.6) return 'Legs';
    if (counts.legs >= 2 && counts.push + counts.pull >= 2) return 'Full body';
    if (share('push') >= 0.7) return 'Push';
    if (share('pull') >= 0.7) return 'Pull';
    if (counts.legs === 0) return 'Upper';
    return 'Full body';
}

const ROTATIONS = [
    ['Push', 'Pull', 'Legs'],
    ['Upper', 'Lower'],
];

/**
 * Next split from workouts (newest first, each { lifts: [{type}] }).
 * Push→Pull→Legs and Upper→Lower rotate; anything else repeats the last split.
 */
function nextSplit(workouts) {
    const all = (workouts || []).map(w => splitOf((w.lifts || []).map(l => l.type))).filter(Boolean);
    // A cardio-only day doesn't move the lifting rotation.
    const recent = all.filter(s => s !== 'Cardio');
    if (!recent.length) return all.length ? 'Cardio' : null;
    const last = recent[0] === 'Legs' && recent.slice(1).some(s => s === 'Upper') ? 'Lower' : recent[0];
    for (const rot of ROTATIONS) {
        const i = rot.indexOf(last);
        if (i >= 0) return rot[(i + 1) % rot.length];
    }
    return last;
}

module.exports = { splitOf, nextSplit, SPLITS };
