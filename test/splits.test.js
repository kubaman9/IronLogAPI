const test = require('node:test');
const assert = require('node:assert/strict');
const { splitOf, nextSplit } = require('../lib/splits');

test('names common splits', () => {
    assert.equal(splitOf(['Chest', 'Chest', 'Shoulders', 'Tricept']), 'Push');
    assert.equal(splitOf(['Back', 'Back', 'Bicept', 'Abbs']), 'Pull');
    assert.equal(splitOf(['Legs', 'Legs', 'Legs', 'Abbs']), 'Legs');
    assert.equal(splitOf(['Chest', 'Back', 'Shoulders', 'Bicept']), 'Upper');
    assert.equal(splitOf(['Legs', 'Legs', 'Chest', 'Back']), 'Full body');
    assert.equal(splitOf(['Bicept', 'Tricept']), 'Arms');
    assert.equal(splitOf(['Cardio']), 'Cardio');
    assert.equal(splitOf([]), null);
});

const w = (...types) => ({ lifts: types.map(type => ({ type })) });

test('rotates push/pull/legs and upper/lower', () => {
    assert.equal(nextSplit([w('Chest', 'Tricept')]), 'Pull');
    assert.equal(nextSplit([w('Back', 'Bicept')]), 'Legs');
    assert.equal(nextSplit([w('Legs', 'Legs')]), 'Push');
    assert.equal(nextSplit([w('Chest', 'Back')]), 'Lower');
    assert.equal(nextSplit([w('Legs', 'Legs'), w('Chest', 'Back')]), 'Upper');
    assert.equal(nextSplit([w('Cardio'), w('Chest', 'Tricept')]), 'Pull');
    assert.equal(nextSplit([w('Cardio')]), 'Cardio');
    assert.equal(nextSplit([]), null);
});
