/**
 * End-to-end testnet evidence run for Stellar Agent Pay.
 *
 * Creates a fresh agent wallet + a merchant wallet, funds both via
 * Friendbot, then drives the agent purely with natural-language sentences:
 * an approved payment, an Indonesian payment, a policy denial, and a
 * confirmation-gated payment. Every transaction is re-verified on Horizon
 * and written to evidence/evidence.json.
 *
 * Usage: npm run evidence
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { AgentPay } from '../src/agent.js';
import { createKeypair, fundWithFriendbot, getXlmBalance, verifyTransaction, horizon, EXPLORER_ACCOUNT } from '../src/wallet.js';
import { addContact } from '../src/store.js';

const base = process.cwd();
const server = horizon();
const agent = new AgentPay({ base, server });
const log = [];
const say = (line) => { console.log(line); log.push(line); };

async function main() {
  say('=== Stellar Agent Pay — testnet evidence run ===');

  // 1. Agent wallet
  const { publicKey: agentAddr, created } = agent.ensureWallet();
  say(`Agent wallet: ${agentAddr} (${created ? 'created' : 'existing'})`);
  say(`Explorer: ${EXPLORER_ACCOUNT(agentAddr)}`);

  // 2. Fund agent wallet
  const funded = await agent.fund();
  say(`Funded via Friendbot. Balance: ${funded.balance} XLM`);

  // 3. Merchant wallet ("warung-kopi" — an Indonesian coffee stall)
  const merchant = createKeypair();
  await fundWithFriendbot(merchant.publicKey());
  addContact(base, 'warung-kopi', merchant.publicKey());
  say(`Merchant contact "warung-kopi": ${merchant.publicKey()}`);
  say(`Merchant balance before: ${await getXlmBalance(server, merchant.publicKey())} XLM`);

  const evidence = {
    network: 'Stellar testnet',
    ranAt: new Date().toISOString(),
    agentWallet: agentAddr,
    agentExplorer: EXPLORER_ACCOUNT(agentAddr),
    merchantWallet: merchant.publicKey(),
    merchantExplorer: EXPLORER_ACCOUNT(merchant.publicKey()),
    steps: [],
  };

  async function step(title, sentence, opts) {
    say(`\n--- ${title} ---`);
    say(`> ${sentence}`);
    const { intent, result } = await agent.run(sentence, opts);
    say(JSON.stringify(result, null, 2));
    const entry = { title, sentence, intent, result };
    if (result.sent) {
      entry.verification = await verifyTransaction(server, result.hash);
      say(`Verified on Horizon: successful=${entry.verification.successful} ledger=${entry.verification.ledger}`);
    }
    evidence.steps.push(entry);
    return result;
  }

  // 4. Approved small payment (English)
  await step('Approved payment (EN)', 'send 5 XLM to warung-kopi for coffee');

  // 5. Indonesian payment with decimal comma
  await step('Indonesian payment (ID)', 'kirim 2,5 ke warung-kopi buat bayar kopi');

  // 6. Policy denial: above per-tx cap (default cap 25 XLM)
  await step('Policy denial (over cap)', 'send 500 XLM to warung-kopi for a franchise');

  // 7. Confirmation-gated payment (15 XLM > auto-approve 10) — human says yes
  await step('Confirmation-gated payment', 'pay 15 XLM to warung-kopi for catering', {
    confirm: async () => { say('(human confirmed: yes)'); return true; },
  });

  // 8. Balance + history via natural language
  await step('Balance check', 'cek saldo');
  await step('History', 'riwayat transaksi');

  evidence.agentBalanceAfter = await getXlmBalance(server, agentAddr);
  evidence.merchantBalanceAfter = await getXlmBalance(server, merchant.publicKey());
  say(`\nAgent balance after: ${evidence.agentBalanceAfter} XLM`);
  say(`Merchant balance after: ${evidence.merchantBalanceAfter} XLM`);

  mkdirSync(join(base, 'evidence'), { recursive: true });
  writeFileSync(join(base, 'evidence', 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  writeFileSync(join(base, 'evidence', 'evidence-log.txt'), log.join('\n') + '\n');
  say('\nEvidence written to evidence/evidence.json');
}

main().catch((err) => {
  console.error('Evidence run failed:', err);
  process.exit(1);
});
