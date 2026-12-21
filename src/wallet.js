/**
 * Stellar testnet wallet operations for Stellar Agent Pay.
 *
 * TESTNET ONLY. The network passphrase and Horizon URL are pinned to the
 * Stellar test network; there is deliberately no mainnet switch in this
 * demo build, so no real funds can ever be touched by accident.
 */
import {
  Keypair,
  Horizon,
  TransactionBuilder,
  Networks,
  Operation,
  Asset,
  Memo,
  BASE_FEE,
} from '@stellar/stellar-sdk';

export const HORIZON_URL = 'https://horizon-testnet.stellar.org';
export const FRIENDBOT_URL = 'https://friendbot.stellar.org';
export const NETWORK_PASSPHRASE = Networks.TESTNET;
export const EXPLORER_TX = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const EXPLORER_ACCOUNT = (addr) => `https://stellar.expert/explorer/testnet/account/${addr}`;

export function horizon() {
  return new Horizon.Server(HORIZON_URL);
}

export function createKeypair() {
  return Keypair.random();
}

export function keypairFromSecret(secret) {
  return Keypair.fromSecret(secret);
}

/** Fund an account with testnet XLM via Friendbot. Returns the Horizon response. */
export async function fundWithFriendbot(publicKey, fetchImpl = fetch) {
  const res = await fetchImpl(`${FRIENDBOT_URL}/?addr=${encodeURIComponent(publicKey)}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = body?.detail ?? res.statusText;
    // Friendbot returns 400 when the account is already funded — not an error for us.
    if (/already funded/i.test(detail)) return { alreadyFunded: true, ...body };
    throw new Error(`Friendbot failed (${res.status}): ${detail}`);
  }
  return body;
}

export async function accountExists(server, publicKey) {
  try {
    await server.loadAccount(publicKey);
    return true;
  } catch (err) {
    if (err?.response?.status === 404 || err?.name === 'NotFoundError') return false;
    throw err;
  }
}

/** Native (XLM) balance as a decimal string, or null if the account does not exist. */
export async function getXlmBalance(server, publicKey) {
  try {
    const account = await server.loadAccount(publicKey);
    const native = account.balances.find((b) => b.asset_type === 'native');
    return native ? native.balance : '0';
  } catch (err) {
    if (err?.response?.status === 404 || err?.name === 'NotFoundError') return null;
    throw err;
  }
}

/**
 * Send an XLM payment. If the destination account does not exist yet, a
 * createAccount operation is used instead (amount becomes its starting
 * balance, minimum 1 XLM). Memos are truncated to Stellar's 28-byte text
 * memo limit, with the truncation reported back to the caller.
 */
export async function sendPayment(server, sourceKeypair, { destination, amount, memo }) {
  const source = await server.loadAccount(sourceKeypair.publicKey());
  const destExists = await accountExists(server, destination);

  let op;
  if (destExists) {
    op = Operation.payment({ destination, asset: Asset.native(), amount: String(amount) });
  } else {
    if (Number(amount) < 1) {
      throw new Error(
        `Destination account does not exist yet; creating it needs at least 1 XLM (got ${amount}).`,
      );
    }
    op = Operation.createAccount({ destination, startingBalance: String(amount) });
  }

  const builder = new TransactionBuilder(source, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  }).addOperation(op);

  let memoTruncated = false;
  if (memo) {
    const bytes = new TextEncoder().encode(memo);
    if (bytes.length > 28) {
      memoTruncated = true;
      const cut = new TextDecoder().decode(bytes.slice(0, 28));
      builder.addMemo(Memo.text(cut));
    } else {
      builder.addMemo(Memo.text(memo));
    }
  }

  const tx = builder.setTimeout(120).build();
  tx.sign(sourceKeypair);
  const result = await server.submitTransaction(tx);
  return {
    hash: result.hash,
    ledger: result.ledger,
    createdAccount: !destExists,
    memoTruncated,
    explorer: EXPLORER_TX(result.hash),
  };
}

/** Recent payments involving an account, newest first. */
export async function getRecentPayments(server, publicKey, limit = 10) {
  const page = await server
    .payments()
    .forAccount(publicKey)
    .order('desc')
    .limit(limit)
    .call();
  return page.records.map((r) => ({
    id: r.id,
    type: r.type,
    from: r.from ?? r.funder ?? null,
    to: r.to ?? r.account ?? null,
    amount: r.amount ?? r.starting_balance ?? null,
    asset:
      r.type === 'create_account' || r.asset_type === 'native'
        ? 'XLM'
        : `${r.asset_code ?? ''}:${r.asset_issuer ?? ''}`,
    createdAt: r.created_at,
    txHash: r.transaction_hash,
    explorer: EXPLORER_TX(r.transaction_hash),
  }));
}

/** Verify a transaction hash on Horizon. Returns { successful, ledger, ... }. */
export async function verifyTransaction(server, hash) {
  const tx = await server.transactions().transaction(hash).call();
  return {
    hash: tx.hash,
    successful: tx.successful,
    // In stellar-sdk v13 `ledger` is a link-builder function; the raw
    // ledger sequence lives in `ledger_attr`.
    ledger: tx.ledger_attr ?? (typeof tx.ledger === 'number' ? tx.ledger : null),
    createdAt: tx.created_at,
    feeCharged: tx.fee_charged,
    operationCount: tx.operation_count,
    explorer: EXPLORER_TX(tx.hash),
  };
}
