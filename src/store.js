/**
 * Local state store for Stellar Agent Pay (Node side).
 *
 * Everything lives under .agentpay/ in the working directory:
 *   wallet.json   agent keypair (TESTNET ONLY — never reuse on mainnet)
 *   policy.json   spending policy overrides
 *   contacts.json address book { name: G... }
 *   audit.jsonl   append-only audit trail, one JSON object per line
 *   spend.json    { "2026-12-17": "12.5" } XLM sent per UTC day
 *
 * The directory is gitignored; judges generate their own testnet wallet.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizePolicy } from './policy.js';
import { isStellarAddress } from './parser.js';

export function stateDir(base = process.cwd()) {
  return join(base, '.agentpay');
}

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

export function ensureStateDir(base) {
  const dir = stateDir(base);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function loadWallet(base) {
  return readJson(join(stateDir(base), 'wallet.json'), null);
}

export function saveWallet(base, { publicKey, secret }) {
  ensureStateDir(base);
  writeJson(join(stateDir(base), 'wallet.json'), {
    network: 'testnet',
    warning: 'Testnet-only key generated for the Stellar Agent Pay demo. Never fund it on mainnet.',
    publicKey,
    secret,
  });
}

export function loadPolicy(base) {
  return normalizePolicy(readJson(join(stateDir(base), 'policy.json'), {}));
}

export function savePolicy(base, policy) {
  ensureStateDir(base);
  writeJson(join(stateDir(base), 'policy.json'), normalizePolicy(policy));
}

export function loadContacts(base) {
  return readJson(join(stateDir(base), 'contacts.json'), {});
}

export function addContact(base, name, address) {
  if (!isStellarAddress(address)) throw new Error(`"${address}" is not a valid Stellar address.`);
  const key = String(name).trim().toLowerCase();
  if (!key) throw new Error('Contact name is required.');
  const contacts = loadContacts(base);
  contacts[key] = address;
  ensureStateDir(base);
  writeJson(join(stateDir(base), 'contacts.json'), contacts);
  return contacts;
}

/** Resolve a destination token to an address: raw G-address or contact name. */
export function resolveDestination(base, token) {
  if (isStellarAddress(token)) return { address: token, via: 'address' };
  const contacts = loadContacts(base);
  const key = String(token).trim().toLowerCase();
  if (contacts[key]) return { address: contacts[key], via: `contact:${key}` };
  return null;
}

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function spentToday(base, date = new Date()) {
  const spend = readJson(join(stateDir(base), 'spend.json'), {});
  return spend[utcDay(date)] ?? '0';
}

export function recordSpend(base, amount, date = new Date()) {
  const path = join(stateDir(base), 'spend.json');
  const spend = readJson(path, {});
  const day = utcDay(date);
  const total = Number(spend[day] ?? '0') + Number(amount);
  spend[day] = total.toFixed(7).replace(/\.?0+$/, '') || '0';
  ensureStateDir(base);
  writeJson(path, spend);
  return spend[day];
}

export function appendAudit(base, entry) {
  ensureStateDir(base);
  const line = JSON.stringify({ ts: new Date().toISOString(), ...entry });
  appendFileSync(join(stateDir(base), 'audit.jsonl'), line + '\n');
}

export function readAudit(base, limit = 20) {
  const path = join(stateDir(base), 'audit.jsonl');
  if (!existsSync(path)) return [];
  const lines = readFileSync(path, 'utf8').trim().split('\n').filter(Boolean);
  return lines.slice(-limit).map((l) => JSON.parse(l));
}
