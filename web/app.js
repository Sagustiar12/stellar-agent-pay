/**
 * Stellar Agent Pay — browser demo.
 *
 * Reuses the exact same parser + policy modules as the CLI (src/parser.js,
 * src/policy.js), bundled by esbuild. Wallet state lives in localStorage.
 * TESTNET ONLY: the network is pinned in src/wallet.js.
 */
import { parseCommand, isStellarAddress } from '../src/parser.js';
import { evaluatePolicy, normalizePolicy, DEFAULT_POLICY } from '../src/policy.js';
import {
  horizon,
  createKeypair,
  keypairFromSecret,
  fundWithFriendbot,
  getXlmBalance,
  sendPayment,
  getRecentPayments,
  EXPLORER_TX,
  EXPLORER_ACCOUNT,
} from '../src/wallet.js';

const server = horizon();
const LS = {
  wallet: 'agentpay.wallet',
  policy: 'agentpay.policy',
  contacts: 'agentpay.contacts',
  spend: 'agentpay.spend',
  audit: 'agentpay.audit',
};

const $ = (id) => document.getElementById(id);
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));

function ensureWallet() {
  let w = load(LS.wallet, null);
  if (!w) {
    const kp = createKeypair();
    w = { publicKey: kp.publicKey(), secret: kp.secret() };
    save(LS.wallet, w);
    audit({ event: 'wallet_created', publicKey: w.publicKey });
  }
  return w;
}

function policy() {
  return normalizePolicy(load(LS.policy, {}));
}

function contacts() {
  return load(LS.contacts, {});
}

function utcDay() {
  return new Date().toISOString().slice(0, 10);
}

function spentToday() {
  return load(LS.spend, {})[utcDay()] ?? '0';
}

function recordSpend(amount) {
  const spend = load(LS.spend, {});
  const total = Number(spend[utcDay()] ?? '0') + Number(amount);
  spend[utcDay()] = total.toFixed(7).replace(/\.?0+$/, '') || '0';
  save(LS.spend, spend);
  return spend[utcDay()];
}

function audit(entry) {
  const log = load(LS.audit, []);
  log.push({ ts: new Date().toISOString(), ...entry });
  save(LS.audit, log.slice(-100));
  renderAudit();
}

function resolveDestination(token) {
  if (isStellarAddress(token)) return { address: token, via: 'address' };
  const key = String(token).trim().toLowerCase();
  const c = contacts();
  if (c[key]) return { address: c[key], via: `contact:${key}` };
  return null;
}

// --- rendering ---------------------------------------------------------------

async function renderWallet() {
  const w = ensureWallet();
  $('address').textContent = w.publicKey;
  $('explorerLink').href = EXPLORER_ACCOUNT(w.publicKey);
  const bal = await getXlmBalance(server, w.publicKey).catch(() => null);
  $('balance').textContent = bal === null ? 'not funded yet' : `${Number(bal).toLocaleString('en-US', { maximumFractionDigits: 4 })} XLM`;
}

function renderPolicy() {
  const p = policy();
  $('perTxCap').value = p.perTxCapXlm;
  $('dailyBudget').value = p.dailyBudgetXlm;
  $('autoApprove').value = p.autoApproveUnderXlm;
  const spent = Number(spentToday());
  const budget = Number(p.dailyBudgetXlm) || 0;
  $('spentLabel').textContent = `${spentToday()} / ${p.dailyBudgetXlm} XLM`;
  $('spentFill').style.width = budget > 0 ? `${Math.min(100, (spent / budget) * 100)}%` : '0%';
}

function renderContacts() {
  const c = contacts();
  const names = Object.keys(c);
  $('contactList').innerHTML = names.length
    ? names.map((n) => `<li><strong>${n}</strong><span class="mono">${c[n]}</span></li>`).join('')
    : '<li class="muted">No contacts yet — create a demo merchant below.</li>';
}

async function renderHistory() {
  const w = ensureWallet();
  const body = $('historyBody');
  try {
    const payments = await getRecentPayments(server, w.publicKey, 10);
    body.innerHTML = payments.length
      ? payments.map((p) => `<tr>
          <td>${new Date(p.createdAt).toLocaleString()}</td>
          <td>${p.from === w.publicKey ? '→ sent' : '← received'}</td>
          <td>${p.amount} ${p.asset}</td>
          <td><a href="${p.explorer}" target="_blank" rel="noopener">${p.txHash.slice(0, 12)}…</a></td>
        </tr>`).join('')
      : '<tr><td colspan="4" class="muted">No payments yet.</td></tr>';
  } catch {
    body.innerHTML = '<tr><td colspan="4" class="muted">Wallet not funded yet — fund it to see history.</td></tr>';
  }
}

function renderAudit() {
  const log = load(LS.audit, []).slice(-12).reverse();
  $('auditList').innerHTML = log.length
    ? log.map((e) => `<li><code>${e.ts.slice(11, 19)}</code> ${e.event}${e.decision ? ` — ${e.decision}` : ''}${e.txHash ? ` — <a href="${EXPLORER_TX(e.txHash)}" target="_blank" rel="noopener">${e.txHash.slice(0, 12)}…</a>` : ''}</li>`).join('')
    : '<li>No activity yet.</li>';
}

async function renderAll() {
  renderPolicy();
  renderContacts();
  renderAudit();
  await renderWallet();
  await renderHistory();
}

function showResult(html) {
  $('result').innerHTML = html;
}

// --- command execution ---------------------------------------------------------

async function runCommand(sentence) {
  const intent = parseCommand(sentence);
  audit({ event: 'command', raw: sentence, intent });

  if (intent.type === 'balance') {
    await renderWallet();
    const bal = await getXlmBalance(server, ensureWallet().publicKey);
    showResult(bal === null ? 'Wallet is not funded yet — click <strong>Fund via Friendbot</strong>.' : `Balance: <strong>${bal} XLM</strong>`);
    return;
  }
  if (intent.type === 'history') {
    await renderHistory();
    showResult('History refreshed below.');
    return;
  }
  if (intent.type === 'fund') {
    await fund();
    return;
  }
  if (intent.type === 'error') {
    showResult(`<span class="blocked">✗</span> ${intent.error}`);
    return;
  }
  if (intent.type !== 'send') {
    showResult('I could not understand that. Try one of the example commands.');
    return;
  }

  const resolved = resolveDestination(intent.destination);
  if (!resolved) {
    audit({ event: 'send_rejected', reason: 'unknown destination', intent });
    showResult(`<span class="blocked">✗</span> Unknown destination "${intent.destination}". Add it as a contact first.`);
    return;
  }

  const decision = evaluatePolicy(policy(), intent, {
    spentTodayXlm: spentToday(),
    contactNames: Object.keys(contacts()),
  });
  audit({ event: 'policy_decision', decision: decision.decision, reasons: decision.reasons, amount: intent.amount, destination: resolved.address });

  if (decision.decision === 'denied') {
    showResult(`<span class="blocked">⛔ Blocked by policy:</span> ${decision.reasons.join(' ')}`);
    return;
  }
  if (decision.decision === 'needs_confirmation') {
    const ok = window.confirm(`${decision.reasons.join(' ')}\n\nSend ${intent.amount} XLM to ${intent.destination}?`);
    audit({ event: 'confirmation', confirmed: ok });
    if (!ok) {
      showResult('<span class="warn">Cancelled.</span> Payment not sent.');
      return;
    }
  }

  showResult('Submitting to Stellar testnet…');
  try {
    const sent = await sendPayment(server, keypairFromSecret(ensureWallet().secret), {
      destination: resolved.address,
      amount: intent.amount,
      memo: intent.memo,
    });
    const spent = recordSpend(intent.amount);
    audit({ event: 'payment_sent', amount: intent.amount, destination: resolved.address, txHash: sent.hash, ledger: sent.ledger });
    showResult(
      `<span class="ok">✅ Sent ${intent.amount} XLM</span> to ${intent.destination} (${resolved.via})` +
      (intent.memo ? ` · memo “${intent.memo}”${sent.memoTruncated ? ' (truncated)' : ''}` : '') +
      `<br>Tx <a href="${sent.explorer}" target="_blank" rel="noopener"><code>${sent.hash}</code></a> · ledger ${sent.ledger} · spent today ${spent} XLM`,
    );
  } catch (err) {
    audit({ event: 'payment_failed', error: err.message });
    showResult(`<span class="blocked">✗ Payment failed:</span> ${err.message}`);
  }
  renderPolicy();
  await renderWallet();
  // Horizon indexes new payments with a short lag; give it a moment.
  await new Promise((r) => setTimeout(r, 2500));
  await renderHistory();
}

async function fund() {
  showResult('Requesting testnet funds from Friendbot…');
  try {
    const w = ensureWallet();
    const res = await fundWithFriendbot(w.publicKey);
    audit({ event: 'funded', alreadyFunded: !!res.alreadyFunded });
    showResult(res.alreadyFunded ? 'Wallet already funded.' : '<span class="ok">Funded.</span> 10,000 testnet XLM received.');
  } catch (err) {
    showResult(`<span class="blocked">✗ Funding failed:</span> ${err.message}`);
  }
  await renderWallet();
  await renderHistory();
}

// --- wiring --------------------------------------------------------------------

$('runBtn').addEventListener('click', () => runCommand($('commandInput').value));
$('commandInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') runCommand($('commandInput').value); });
document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    $('commandInput').value = chip.dataset.cmd;
    runCommand(chip.dataset.cmd);
  });
});
$('fundBtn').addEventListener('click', fund);
$('newWalletBtn').addEventListener('click', () => {
  if (!window.confirm('Create a new testnet wallet? The current one will be forgotten by this browser.')) return;
  localStorage.removeItem(LS.wallet);
  localStorage.removeItem(LS.spend);
  ensureWallet();
  renderAll();
});
for (const [id, key] of [['perTxCap', 'perTxCapXlm'], ['dailyBudget', 'dailyBudgetXlm'], ['autoApprove', 'autoApproveUnderXlm']]) {
  $(id).addEventListener('change', () => {
    const p = policy();
    p[key] = $(id).value;
    save(LS.policy, p);
    audit({ event: 'policy_updated', key, value: $(id).value });
    renderPolicy();
  });
}
$('addContactBtn').addEventListener('click', () => {
  const name = $('contactName').value.trim().toLowerCase();
  const address = $('contactAddress').value.trim();
  if (!name || !isStellarAddress(address)) {
    showResult('<span class="blocked">✗</span> Contact needs a name and a valid G… address.');
    return;
  }
  const c = contacts();
  c[name] = address;
  save(LS.contacts, c);
  audit({ event: 'contact_added', name, address });
  renderContacts();
  showResult(`Contact <strong>${name}</strong> saved.`);
});
$('demoMerchantBtn').addEventListener('click', async () => {
  showResult('Creating and funding a demo merchant…');
  const kp = createKeypair();
  await fundWithFriendbot(kp.publicKey());
  const c = contacts();
  c['warung-kopi'] = kp.publicKey();
  save(LS.contacts, c);
  audit({ event: 'demo_merchant_created', address: kp.publicKey() });
  renderContacts();
  showResult(`Demo merchant <strong>warung-kopi</strong> ready: <code>${kp.publicKey()}</code>`);
});

renderAll();
