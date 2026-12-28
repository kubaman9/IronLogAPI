const test = require('node:test');
const assert = require('node:assert/strict');
const { buildImport } = require('../lib/importNotes');
const { isoToMs } = require('../lib/noteDates');

test('dated entries become sorted history; weight is the max, sets/reps the latest day', () => {
    const out = buildImport({ lifts: [{
        name: 'Bench Press', type: 'Chest', weight: 185, sets: 3, reps: 5, duplicate: false,
        entries: [
            { date: '2026-12-24', weight: 190, sets: 3, reps: 5 },
            { date: '2026-12-22', weight: 185, sets: 4, reps: 6 },
            { date: '2026-12-22', weight: 175, sets: 4, reps: 8 },
        ],
    }] }, ['2026-12-22', '2026-12-24']);
    assert.equal(out.length, 1);
    assert.deepEqual(out[0].history, [
        { date: isoToMs('2026-12-22'), weight: 185, sets: 4, reps: 6 },
        { date: isoToMs('2026-12-24'), weight: 190, sets: 3, reps: 5 },
    ]);
    assert.equal(out[0].weight, 190);
    assert.equal(out[0].sets, 3);
    assert.equal(out[0].reps, 5);
});

test('dates the notes never had are dropped, undated lifts keep today behaviour', () => {
    const out = buildImport({ lifts: [
        { name: 'Curl', type: 'Bicept', weight: 30, sets: 3, reps: 12, duplicate: false,
          entries: [{ date: '2025-01-01', weight: 30, sets: 3, reps: 12 }, { date: '', weight: 30, sets: 3, reps: 12 }] },
    ] }, ['2026-12-22']);
    assert.deepEqual(out[0].history, []);
    assert.equal(out[0].weight, 30);
});

test('junk is clamped or skipped', () => {
    const out = buildImport({ lifts: [
        { name: '  ', type: 'Chest', weight: 1, sets: 1, reps: 1 },
        { name: 'Squat', type: 'Legs', weight: 99999, sets: -2, reps: 'x', duplicate: 'yes' },
    ] }, []);
    assert.equal(out.length, 1);
    assert.deepEqual([out[0].weight, out[0].sets, out[0].reps, out[0].duplicate], [2000, 1, 8, false]);
});

test('missing or broken model output gives no lifts', () => {
    assert.deepEqual(buildImport(null, []), []);
    assert.deepEqual(buildImport({ lifts: 'nope' }, []), []);
});
