/**
 * Natural-language command parser for Stellar Agent Pay.
 *
 * Turns plain sentences (English or Indonesian) into structured intents:
 *   "send 5 XLM to GABC... for coffee"        -> { type: 'send', amount: '5', destination: 'GABC...', memo: 'coffee' }
 *   "kirim 2,5 ke warung-kopi buat bayar kopi" -> { type: 'send', amount: '2.5', destination: 'warung-kopi', memo: 'bayar kopi' }
 *   "what is my balance?" / "cek saldo"        -> { type: 'balance' }
 *   "show recent payments" / "riwayat"         -> { type: 'history' }
 *   "fund my wallet" / "isi saldo"             -> { type: 'fund' }
 *
 * The parser is deterministic (no LLM call), so the same sentence always
 * produces the same intent — important when the intent moves money.
 */

const STELLAR_ADDRESS_RE = /\bG[A-Z2-7]{55}\b/;

// Amounts: "5", "2.5", "2,5" (Indonesian decimal comma), "1.000" / "1.000,50"
// (Indonesian thousand separator). Returns a canonical decimal string or null.
export function parseAmount(raw) {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s) return null;

  // Indonesian format with thousand separators: 1.000 or 1.000,50
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d+,\d+$/.test(s)) {
    // Decimal comma: 2,5
    s = s.replace(',', '.');
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;

  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  // Stellar amounts allow at most 7 decimal places.
  const fixed = n.toFixed(7).replace(/\.?0+$/, '');
  return fixed === '' ? null : fixed;
}

const SEND_VERBS = ['send', 'pay', 'transfer', 'kirim', 'bayar', 'transferkan', 'kirimkan'];
const TO_WORDS = ['to', 'ke', 'kepada', 'untuk'];
const FOR_WORDS = ['for', 'buat', 'untuk', 'memo', 'note', 'catatan'];

function cleanDestination(token) {
  return token.replace(/[.,;:!?]+$/, '').trim();
}

/**
 * Parse one user sentence into an intent object.
 * Returns { type: 'unknown', raw } when nothing matches.
 */
export function parseCommand(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return { type: 'unknown', raw };
  const lower = raw.toLowerCase();

  // --- balance -------------------------------------------------------------
  if (/\b(balance|saldo|how much|berapa|cek saldo|sisa)\b/.test(lower) &&
      !SEND_VERBS.some((v) => lower.startsWith(v))) {
    return { type: 'balance', raw };
  }

  // --- history -------------------------------------------------------------
  if (/\b(history|riwayat|transactions?|transaksi|recent|terakhir|payments?|pembayaran)\b/.test(lower) &&
      !SEND_VERBS.some((v) => lower.startsWith(v))) {
    return { type: 'history', raw };
  }

  // --- fund (testnet Friendbot) -------------------------------------------
  if (/\b(fund|top ?up|isi saldo|minta dana|friendbot|faucet)\b/.test(lower)) {
    return { type: 'fund', raw };
  }

  // --- send ----------------------------------------------------------------
  // Pattern: <verb> <amount> [xlm] <to> <destination> [<for> <memo...>]
  const verbAlt = SEND_VERBS.join('|');
  const toAlt = TO_WORDS.join('|');
  const forAlt = FOR_WORDS.join('|');
  const sendRe = new RegExp(
    `^(?:${verbAlt})\\s+([0-9][0-9.,]*)\\s*(?:xlm|lumens?)?\\s+(?:${toAlt})\\s+(\\S+)(?:\\s+(?:${forAlt})[:\\s]+(.+))?$`,
    'i',
  );
  const m = raw.match(sendRe);
  if (m) {
    const amount = parseAmount(m[1]);
    const destination = cleanDestination(m[2]);
    const memo = (m[3] ?? '').trim().replace(/[.!]+$/, '');
    if (!amount) return { type: 'error', raw, error: `Could not parse amount "${m[1]}".` };
    if (!destination) return { type: 'error', raw, error: 'Missing destination.' };
    return {
      type: 'send',
      raw,
      amount,
      destination,
      destinationIsAddress: STELLAR_ADDRESS_RE.test(destination),
      memo: memo || undefined,
    };
  }

  // Loose fallback: a bare Stellar address + an amount anywhere in the sentence.
  const addr = raw.match(STELLAR_ADDRESS_RE);
  const amt = raw.match(/([0-9][0-9.,]*)\s*(?:xlm|lumens?)/i);
  if (addr && amt && SEND_VERBS.some((v) => lower.includes(v))) {
    const amount = parseAmount(amt[1]);
    if (amount) {
      return {
        type: 'send',
        raw,
        amount,
        destination: addr[0],
        destinationIsAddress: true,
        memo: undefined,
      };
    }
  }

  return { type: 'unknown', raw };
}

export function isStellarAddress(value) {
  return typeof value === 'string' && STELLAR_ADDRESS_RE.test(value) && value.length === 56;
}
