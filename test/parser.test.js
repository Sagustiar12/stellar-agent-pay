import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand, parseAmount, isStellarAddress } from '../src/parser.js';

const ADDR = 'GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H';

test('parseAmount handles EN and ID number formats', () => {
  assert.equal(parseAmount('5'), '5');
  assert.equal(parseAmount('2.5'), '2.5');
  assert.equal(parseAmount('2,5'), '2.5'); // Indonesian decimal comma
  assert.equal(parseAmount('1.000'), '1000'); // Indonesian thousand separator
  assert.equal(parseAmount('1.000,50'), '1000.5');
  assert.equal(parseAmount('0'), null);
  assert.equal(parseAmount('-3'), null);
  assert.equal(parseAmount('abc'), null);
});

test('parses an English send command with memo', () => {
  const intent = parseCommand(`send 5 XLM to ${ADDR} for coffee`);
  assert.equal(intent.type, 'send');
  assert.equal(intent.amount, '5');
  assert.equal(intent.destination, ADDR);
  assert.equal(intent.destinationIsAddress, true);
  assert.equal(intent.memo, 'coffee');
});

test('parses an Indonesian send command to a contact', () => {
  const intent = parseCommand('kirim 2,5 ke warung-kopi buat bayar kopi');
  assert.equal(intent.type, 'send');
  assert.equal(intent.amount, '2.5');
  assert.equal(intent.destination, 'warung-kopi');
  assert.equal(intent.destinationIsAddress, false);
  assert.equal(intent.memo, 'bayar kopi');
});

test('parses pay/transfer verbs and strips trailing punctuation', () => {
  const intent = parseCommand(`pay 12 to ${ADDR}.`);
  assert.equal(intent.type, 'send');
  assert.equal(intent.amount, '12');
  assert.equal(intent.destination, ADDR);
});

test('parses balance and history in both languages', () => {
  assert.equal(parseCommand('what is my balance?').type, 'balance');
  assert.equal(parseCommand('cek saldo').type, 'balance');
  assert.equal(parseCommand('show recent payments').type, 'history');
  assert.equal(parseCommand('riwayat transaksi').type, 'history');
  assert.equal(parseCommand('fund my wallet').type, 'fund');
});

test('unknown sentences stay unknown (never guessed into a payment)', () => {
  assert.equal(parseCommand('hello there').type, 'unknown');
  assert.equal(parseCommand('').type, 'unknown');
  assert.equal(parseCommand('send money please').type, 'unknown');
});

test('isStellarAddress validates shape', () => {
  assert.equal(isStellarAddress(ADDR), true);
  assert.equal(isStellarAddress('warung-kopi'), false);
  assert.equal(isStellarAddress(ADDR.slice(0, 55)), false);
});
