import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePolicy, DEFAULT_POLICY } from '../src/policy.js';

const ADDR = 'GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H';
const send = (amount, destination = ADDR, destinationIsAddress = true) => ({
  type: 'send',
  amount,
  destination,
  destinationIsAddress,
});

test('small payment within all limits is approved', () => {
  const d = evaluatePolicy(DEFAULT_POLICY, send('5'), { spentTodayXlm: '0' });
  assert.equal(d.decision, 'approved');
});

test('payment above per-tx cap is denied', () => {
  const d = evaluatePolicy(DEFAULT_POLICY, send('30'), { spentTodayXlm: '0' });
  assert.equal(d.decision, 'denied');
  assert.match(d.reasons[0], /per-payment cap/);
});

test('payment above auto-approve limit needs confirmation', () => {
  const d = evaluatePolicy(DEFAULT_POLICY, send('15'), { spentTodayXlm: '0' });
  assert.equal(d.decision, 'needs_confirmation');
});

test('daily budget is enforced across payments', () => {
  const d = evaluatePolicy(DEFAULT_POLICY, send('5'), { spentTodayXlm: '98' });
  assert.equal(d.decision, 'denied');
  assert.match(d.reasons[0], /Daily budget/);
});

test('allowlist blocks unlisted destinations, allows listed contacts', () => {
  const policy = { ...DEFAULT_POLICY, allowlist: ['warung-kopi'] };
  const blocked = evaluatePolicy(policy, send('5'), { spentTodayXlm: '0', contactNames: ['warung-kopi'] });
  assert.equal(blocked.decision, 'denied');
  const allowed = evaluatePolicy(policy, send('5', 'warung-kopi', false), {
    spentTodayXlm: '0',
    contactNames: ['warung-kopi'],
  });
  assert.equal(allowed.decision, 'approved');
});

test('blocklist wins over everything', () => {
  const policy = { ...DEFAULT_POLICY, blocklist: [ADDR], allowlist: [ADDR] };
  const d = evaluatePolicy(policy, send('1'), { spentTodayXlm: '0' });
  assert.equal(d.decision, 'denied');
  assert.match(d.reasons[0], /blocklist/);
});

test('non-positive amounts are denied', () => {
  assert.equal(evaluatePolicy(DEFAULT_POLICY, send('0'), {}).decision, 'denied');
  assert.equal(evaluatePolicy(DEFAULT_POLICY, send('abc'), {}).decision, 'denied');
});
