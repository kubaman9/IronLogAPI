const test = require('node:test');
const assert = require('node:assert/strict');
const { checkMessage } = require('../lib/messageFilter');

test('normal gym talk passes', () => {
    for (const t of ['Push today at 5?', 'hit 225 on bench!!', 'legs again lol', "I'm at the SRSC", 'see you at 6.30']) {
        assert.equal(checkMessage(t), null, t);
    }
});
test('links and abuse are blocked', () => {
    assert.ok(checkMessage('check https://scam.example'));
    assert.ok(checkMessage('go to free-gains.com now'));
    assert.ok(checkMessage('kys'));
    assert.ok(checkMessage('you are a r3tard'));
});
