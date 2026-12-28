const test = require('node:test');
const assert = require('node:assert/strict');
const { annotateDates, isoToMs } = require('../lib/noteDates');

const NOW = new Date(Date.UTC(2026, 11, 28, 18)); // Dec 28 2026
const run = (t) => annotateDates(t, NOW);

test('date headings in common formats', () => {
    const r = run([
        'Monday 12/22', 'Bench 185x5',
        'Wed Dec 24', 'Squat 225 3x5',
        '2026-12-26', 'OHP 95 3x8',
        'March 3, 2026', 'Curls 30 3x12',
        '14th Feb', 'Row 135 3x10',
        '11/6/25', 'Dips 3x10',
    ].join('\n'));
    assert.deepEqual(r.dates, ['2026-12-22', '2026-12-24', '2026-12-26', '2026-03-03', '2026-02-14', '2025-11-06']);
    assert.match(r.text, /^@@DATE 2026-12-22@@\nBench 185x5/);
});

test('date at the start of a set line keeps the set', () => {
    const r = run('12/26 OHP 95 3x8');
    assert.equal(r.text, '@@DATE 2026-12-26@@ OHP 95 3x8');
});

test('day label next to a date is kept', () => {
    assert.equal(run('Push day 3/14').text, '@@DATE 2026-03-14@@ Push day');
    assert.equal(run('Week 3 - 11/5').text, '@@DATE 2026-11-05@@');
});

test('no year: the latest such day that is not in the future', () => {
    assert.deepEqual(run('1/3').dates, ['2026-01-03']);
    assert.deepEqual(run('12/31').dates, ['2025-12-31']); // this year's 12/31 is still ahead
    assert.deepEqual(run('12/28').dates, ['2026-12-28']);
});

test('day-first notes', () => {
    assert.deepEqual(run('14/12\nbench 185x5\n3/12').dates, ['2026-12-14', '2026-12-03']);
    assert.deepEqual(run('14.03.2025').dates, ['2025-03-14']);
});

test('numbers that are not dates stay untouched', () => {
    const lines = [
        'Bench 185 3/10',
        '5/3/1 week 2',
        '3-4 sets of curls 30',
        'Incline DB 70 3x8-10',
        '20-30 min treadmill',
        'Run 3.5 miles',
        '8/10 reps lat pulldown',
    ];
    const r = run(lines.join('\n'));
    assert.deepEqual(r.dates, []);
    assert.equal(r.text, lines.join('\n'));
});

test('impossible or future dates are ignored', () => {
    assert.deepEqual(run('2/30\n13/13\n2027-06-01\n1999-01-01').dates, []);
});

test('notes with no dates come back unchanged', () => {
    const t = 'Bench press 185x5\nLat pulldown 130 4x12';
    assert.deepEqual(run(t), { text: t, dates: [], todayKey: '2026-12-28' });
});

test('isoToMs lands on noon UTC', () => {
    assert.equal(new Date(isoToMs('2026-03-14')).toISOString(), '2026-03-14T12:00:00.000Z');
});
