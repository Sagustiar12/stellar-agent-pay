/**
 * Stellar Agent Pay — the agent loop.
 *
 *   sentence -> parse -> resolve destination -> policy check
 *            -> (confirm if needed) -> sign + submit -> audit
 *
 * Every branch writes an audit entry, including denials, so a human can
 * always answer "what did my agent try to do, and why?"
 */
import { parseCommand } from './parser.js';
import { evaluatePolicy } from './policy.js';
import {
  horizon,
  createKeypair,
  keypairFromSecret,
  fundWithFriendbot,
  getXlmBalance,
  sendPayment,
  getRecentPayments,
  EXPLORER_ACCOUNT,
} from './wallet.js';
import {
  loadWallet,
  saveWallet,
  loadPolicy,
  loadContacts,
  resolveDestination,
  spentToday,
  recordSpend,
  appendAudit,
} from './store.js';

export class AgentPay {
  constructor({ base = process.cwd(), server = horizon() } = {}) {
    this.base = base;
    this.server = server;
  }

  /** Create the agent wallet if needed; returns { publicKey, created }. */
  ensureWallet() {
    const existing = loadWallet(this.base);
    if (existing?.publicKey && existing?.secret) {
      return { publicKey: existing.publicKey, created: false };
    }
    const kp = createKeypair();
    saveWallet(this.base, { publicKey: kp.publicKey(), secret: kp.secret() });
    appendAudit(this.base, { event: 'wallet_created', publicKey: kp.publicKey() });
    return { publicKey: kp.publicKey(), created: true };
  }

  keypair() {
    const w = loadWallet(this.base);
    if (!w) throw new Error('No agent wallet yet. Run `agentpay init` first.');
    return keypairFromSecret(w.secret);
  }

  async fund() {
    const { publicKey } = this.ensureWallet();
    const res = await fundWithFriendbot(publicKey);
    appendAudit(this.base, { event: 'funded', publicKey, alreadyFunded: !!res.alreadyFunded });
    const balance = await getXlmBalance(this.server, publicKey);
    return { publicKey, balance, alreadyFunded: !!res.alreadyFunded, explorer: EXPLORER_ACCOUNT(publicKey) };
  }

  async balance() {
    const { publicKey } = this.ensureWallet();
    const balance = await getXlmBalance(this.server, publicKey);
    return { publicKey, balance, explorer: EXPLORER_ACCOUNT(publicKey) };
  }

  async history(limit = 10) {
    const { publicKey } = this.ensureWallet();
    const payments = await getRecentPayments(this.server, publicKey, limit);
    return { publicKey, payments };
  }

  /**
   * Execute one natural-language command.
   * opts.confirm: async (intent, decision) => boolean — asked when policy
   *               returns needs_confirmation. Defaults to denying.
   */
  async run(sentence, { confirm } = {}) {
    const intent = parseCommand(sentence);
    appendAudit(this.base, { event: 'command', raw: sentence, intent });

    switch (intent.type) {
      case 'balance': {
        const result = await this.balance();
        appendAudit(this.base, { event: 'balance', ...result });
        return { intent, result };
      }
      case 'history': {
        const result = await this.history();
        appendAudit(this.base, { event: 'history', count: result.payments.length });
        return { intent, result };
      }
      case 'fund': {
        const result = await this.fund();
        return { intent, result };
      }
      case 'send':
        return this.executeSend(intent, { confirm });
      case 'error':
        appendAudit(this.base, { event: 'parse_error', error: intent.error });
        return { intent, result: { error: intent.error } };
      default:
        appendAudit(this.base, { event: 'unknown_command' });
        return {
          intent,
          result: {
            error:
              'I could not understand that. Try: "send 5 XLM to <address> for coffee", "balance", or "history".',
          },
        };
    }
  }

  async executeSend(intent, { confirm } = {}) {
    this.ensureWallet();
    const resolved = resolveDestination(this.base, intent.destination);
    if (!resolved) {
      const error = intent.destinationIsAddress
        ? `"${intent.destination}" does not look like a valid Stellar address.`
        : `Unknown contact "${intent.destination}". Add it first: agentpay contact add ${intent.destination} <G...address>`;
      appendAudit(this.base, { event: 'send_rejected', reason: error, intent });
      return { intent, result: { error } };
    }

    const policy = loadPolicy(this.base);
    const decision = evaluatePolicy(policy, intent, {
      spentTodayXlm: spentToday(this.base),
      contactNames: Object.keys(loadContacts(this.base)),
    });
    appendAudit(this.base, {
      event: 'policy_decision',
      decision: decision.decision,
      reasons: decision.reasons,
      amount: intent.amount,
      destination: resolved.address,
      via: resolved.via,
    });

    if (decision.decision === 'denied') {
      return { intent, result: { denied: true, reasons: decision.reasons } };
    }
    if (decision.decision === 'needs_confirmation') {
      const ok = confirm ? await confirm(intent, decision) : false;
      appendAudit(this.base, { event: 'confirmation', confirmed: !!ok });
      if (!ok) {
        return { intent, result: { denied: true, reasons: [...decision.reasons, 'Not confirmed by human.'] } };
      }
    }

    const sent = await sendPayment(this.server, this.keypair(), {
      destination: resolved.address,
      amount: intent.amount,
      memo: intent.memo,
    });
    const spent = recordSpend(this.base, intent.amount);
    appendAudit(this.base, {
      event: 'payment_sent',
      amount: intent.amount,
      destination: resolved.address,
      via: resolved.via,
      memo: intent.memo ?? null,
      txHash: sent.hash,
      ledger: sent.ledger,
      createdAccount: sent.createdAccount,
      spentTodayXlm: spent,
    });
    return {
      intent,
      result: {
        sent: true,
        amount: intent.amount,
        destination: resolved.address,
        via: resolved.via,
        memo: intent.memo ?? null,
        ...sent,
        spentTodayXlm: spent,
        dailyBudgetXlm: policy.dailyBudgetXlm,
      },
    };
  }
}
