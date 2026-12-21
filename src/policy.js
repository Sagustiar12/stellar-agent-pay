/**
 * Spending-policy engine for Stellar Agent Pay.
 *
 * An AI agent should never have an unlimited wallet. Every payment intent
 * passes through this policy before anything is signed:
 *
 *   - perTxCapXlm        hard cap on a single payment
 *   - dailyBudgetXlm     hard cap on total sent per UTC day
 *   - autoApproveUnderXlm payments at or below this run without confirmation;
 *                         anything above needs an explicit human "yes"
 *   - allowlist          if non-empty, only these destinations (addresses or
 *                         contact names) may be paid
 *   - blocklist          destinations that may never be paid
 *
 * The engine is pure and synchronous: it takes an intent + today's spend and
 * returns a decision. The caller is responsible for persisting spend/audit.
 */

export const DEFAULT_POLICY = Object.freeze({
  perTxCapXlm: '25',
  dailyBudgetXlm: '100',
  autoApproveUnderXlm: '10',
  allowlist: [],
  blocklist: [],
});

function toNum(x) {
  const n = Number(x);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * @param {object} policy   merged policy (see DEFAULT_POLICY)
 * @param {object} intent   parsed send intent { amount, destination, destinationIsAddress }
 * @param {object} context  { spentTodayXlm: string, contactNames: string[] }
 * @returns {{ decision: 'approved'|'needs_confirmation'|'denied', reasons: string[] }}
 */
export function evaluatePolicy(policy, intent, context = {}) {
  const p = { ...DEFAULT_POLICY, ...policy };
  const reasons = [];
  const amount = toNum(intent.amount);
  const spentToday = toNum(context.spentTodayXlm ?? '0');
  const contactNames = (context.contactNames ?? []).map((n) => n.toLowerCase());

  if (Number.isNaN(amount) || amount <= 0) {
    return { decision: 'denied', reasons: ['Amount is not a positive number.'] };
  }

  const destKey = String(intent.destination ?? '').toLowerCase();

  // Blocklist wins over everything.
  if ((p.blocklist ?? []).some((b) => String(b).toLowerCase() === destKey)) {
    return { decision: 'denied', reasons: [`Destination "${intent.destination}" is on the blocklist.`] };
  }

  // Allowlist: when configured, destination must be listed (by address or by
  // contact name). Raw addresses not in the list are denied.
  const allow = (p.allowlist ?? []).map((a) => String(a).toLowerCase());
  if (allow.length > 0) {
    const allowed =
      allow.includes(destKey) ||
      (!intent.destinationIsAddress && contactNames.includes(destKey) && allow.includes(destKey));
    if (!allowed) {
      return {
        decision: 'denied',
        reasons: [`Destination "${intent.destination}" is not on the allowlist.`],
      };
    }
  }

  const cap = toNum(p.perTxCapXlm);
  if (!Number.isNaN(cap) && amount > cap) {
    return {
      decision: 'denied',
      reasons: [`Amount ${intent.amount} XLM exceeds the per-payment cap of ${p.perTxCapXlm} XLM.`],
    };
  }

  const budget = toNum(p.dailyBudgetXlm);
  if (!Number.isNaN(budget) && spentToday + amount > budget) {
    return {
      decision: 'denied',
      reasons: [
        `Daily budget exceeded: already sent ${context.spentTodayXlm ?? '0'} XLM today, ` +
          `this payment would bring it to ${(spentToday + amount).toFixed(7).replace(/\.?0+$/, '')} XLM ` +
          `(budget ${p.dailyBudgetXlm} XLM).`,
      ],
    };
  }

  const auto = toNum(p.autoApproveUnderXlm);
  if (!Number.isNaN(auto) && amount > auto) {
    reasons.push(
      `Amount ${intent.amount} XLM is above the auto-approve limit of ${p.autoApproveUnderXlm} XLM; human confirmation required.`,
    );
    return { decision: 'needs_confirmation', reasons };
  }

  reasons.push('Within per-payment cap, daily budget, and auto-approve limit.');
  return { decision: 'approved', reasons };
}

/** Merge user policy JSON over defaults, ignoring unknown keys. */
export function normalizePolicy(input = {}) {
  const out = { ...DEFAULT_POLICY };
  for (const key of Object.keys(DEFAULT_POLICY)) {
    if (input[key] !== undefined) out[key] = input[key];
  }
  return out;
}
