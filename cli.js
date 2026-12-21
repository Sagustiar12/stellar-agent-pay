#!/usr/bin/env node
/**
 * Stellar Agent Pay CLI — talk to your Stellar testnet wallet in plain words.
 *
 *   agentpay init
 *   agentpay fund
 *   agentpay contact add warung-kopi G...
 *   agentpay "send 5 XLM to warung-kopi for coffee"
 *   agentpay "kirim 2,5 ke warung-kopi buat bayar kopi"
 *   agentpay balance | history | policy | audit
 *
 * Payments above the policy's auto-approve limit ask for confirmation
 * (or pass --yes in scripts). TESTNET ONLY.
 */
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { AgentPay } from './src/agent.js';
import { loadPolicy, savePolicy, loadContacts, addContact, readAudit, spentToday } from './src/store.js';
import { EXPLORER_ACCOUNT } from './src/wallet.js';

const args = process.argv.slice(2);
const yes = args.includes('--yes') || args.includes('-y');
const positional = args.filter((a) => a !== '--yes' && a !== '-y');
const base = process.cwd();
const agent = new AgentPay({ base });

function print(obj) {
  console.log(JSON.stringify(obj, null, 2));
}

async function confirm(intent, decision) {
  if (yes) return true;
  const rl = createInterface({ input: stdin, output: stdout });
  const answer = await rl.question(
    `Policy: ${decision.reasons.join(' ')}\nSend ${intent.amount} XLM to ${intent.destination}? [y/N] `,
  );
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

function humanize(intent, result) {
  if (result.error) return `✗ ${result.error}`;
  if (intent.type === 'balance') {
    return result.balance === null
      ? `Wallet ${result.publicKey} is not funded yet. Run: agentpay fund`
      : `Balance: ${result.balance} XLM\nWallet: ${result.publicKey}\nExplorer: ${result.explorer}`;
  }
  if (intent.type === 'fund') {
    return `Funded via Friendbot. Balance: ${result.balance} XLM\nWallet: ${result.publicKey}\nExplorer: ${result.explorer}`;
  }
  if (intent.type === 'history') {
    if (!result.payments.length) return 'No payments yet.';
    return result.payments
      .map((p) => `${p.createdAt}  ${p.from === result.publicKey ? '→ sent' : '← received'}  ${p.amount} ${p.asset}  ${p.txHash.slice(0, 12)}…`)
      .join('\n');
  }
  if (intent.type === 'send') {
    if (result.denied) return `⛔ Blocked by policy: ${result.reasons.join(' ')}`;
    if (result.sent) {
      return [
        `✅ Sent ${result.amount} XLM to ${result.destination} (${result.via})`,
        result.memo ? `Memo: ${result.memo}${result.memoTruncated ? ' (truncated to 28 bytes)' : ''}` : null,
        result.createdAccount ? 'Note: destination account was created by this payment.' : null,
        `Tx: ${result.hash}`,
        `Explorer: ${result.explorer}`,
        `Spent today: ${result.spentTodayXlm} / ${result.dailyBudgetXlm} XLM`,
      ].filter(Boolean).join('\n');
    }
  }
  return JSON.stringify(result, null, 2);
}

async function main() {
  const [cmd, ...rest] = positional;

  if (!cmd || cmd === 'help' || cmd === '--help') {
    console.log(`Stellar Agent Pay (testnet)

Usage:
  agentpay init                      create the agent wallet
  agentpay fund                      fund it with testnet XLM (Friendbot)
  agentpay "<sentence>"              run a natural-language command
  agentpay balance | history         shortcuts
  agentpay contact add <name> <G..>  add a contact
  agentpay contact list              list contacts
  agentpay policy                    show spending policy + today's spend
  agentpay policy set <key> <value>  e.g. policy set perTxCapXlm 50
  agentpay audit                     show the audit trail

Examples:
  agentpay "send 5 XLM to warung-kopi for coffee"
  agentpay "kirim 2,5 ke warung-kopi buat bayar kopi"
  agentpay "cek saldo"`);
    return;
  }

  if (cmd === 'init') {
    const { publicKey, created } = agent.ensureWallet();
    console.log(`${created ? 'Created' : 'Existing'} agent wallet (testnet): ${publicKey}`);
    console.log(`Explorer: ${EXPLORER_ACCOUNT(publicKey)}`);
    console.log('Next: agentpay fund');
    return;
  }

  if (cmd === 'contact') {
    const [sub, name, address] = rest;
    if (sub === 'add') {
      const contacts = addContact(base, name, address);
      console.log(`Contact saved: ${name.toLowerCase()} -> ${address}`);
      print(contacts);
    } else {
      print(loadContacts(base));
    }
    return;
  }

  if (cmd === 'policy') {
    const [sub, key, value] = rest;
    if (sub === 'set') {
      const policy = loadPolicy(base);
      policy[key] = ['allowlist', 'blocklist'].includes(key)
        ? value.split(',').map((s) => s.trim()).filter(Boolean)
        : value;
      savePolicy(base, policy);
      console.log(`Policy updated: ${key} = ${JSON.stringify(policy[key])}`);
    }
    print({ policy: loadPolicy(base), spentTodayXlm: spentToday(base) });
    return;
  }

  if (cmd === 'audit') {
    print(readAudit(base, 30));
    return;
  }

  // Everything else is a natural-language sentence.
  const sentence = positional.join(' ');
  const { intent, result } = await agent.run(sentence, { confirm });
  console.log(humanize(intent, result));
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
