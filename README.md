# Stellar Agent Pay

**Tell your agent what to pay. Your policy decides if it may.**

Stellar Agent Pay is a policy-guarded payment wallet for AI agents on Stellar.
You talk to it in plain sentences — English or Indonesian — and it turns them
into Stellar payments, but only after a deterministic spending policy approves:
per-payment caps, a daily budget, merchant allowlists, and human confirmation
above an auto-approve limit. Every decision, approval or denial, lands in an
audit trail with the transaction hash.

Built for **Stellar Hacks: Full Orbit** (Dec 2026). This build is pinned to
the **Stellar testnet** — no real funds can be touched.

## Why

2026 made agents first-class on Stellar: agent payments (x402/MPP) are live,
and the official Full Orbit ideas list asks for *"an agent wallet with real
limits"*. Most agent wallets still hand the model an unlimited key. Stellar
Agent Pay is the missing guardrail layer:

- **Natural language in, structured intent out.** A deterministic parser (no
  LLM call) turns `"send 5 XLM to warung-kopi for coffee"` or
  `"kirim 2,5 ke warung-kopi buat bayar kopi"` into a payment intent. Same
  sentence, same intent, every time — the parser never guesses money moves.
- **Policy before signature.** Per-payment cap, daily budget, auto-approve
  threshold with human confirmation, allow/block lists. Denials happen
  *before* anything is signed, with a human-readable reason.
- **Audit trail.** Every command, policy decision, confirmation, and payment
  is appended to a JSONL log with tx hashes — "what did my agent try to do,
  and why?" is always answerable.
- **Bilingual by design.** English and Indonesian commands, including
  Indonesian number formats (`2,5`, `1.000,50`) — built for the
  remittance-and-small-merchant reality of Southeast Asia.

## How to run

Requires Node.js ≥ 18 and internet access (Horizon testnet + Friendbot).

```bash
npm install
npm run demo        # builds the web bundle and serves http://localhost:4173
```

Then in the browser: **Fund via Friendbot** → **Create + fund a demo
merchant** → type `send 5 XLM to warung-kopi for coffee` → watch the policy
approve it and the payment settle on testnet.

### CLI

```bash
node cli.js init                                   # create the agent wallet
node cli.js fund                                   # 10,000 testnet XLM via Friendbot
node cli.js contact add warung-kopi G...           # address book
node cli.js "send 5 XLM to warung-kopi for coffee"
node cli.js "kirim 2,5 ke warung-kopi buat bayar kopi"
node cli.js "send 500 XLM to warung-kopi"          # blocked by policy (cap 25)
node cli.js "pay 15 XLM to warung-kopi for catering"   # asks for confirmation
node cli.js "cek saldo"                            # balance (Indonesian)
node cli.js "riwayat transaksi"                    # history
node cli.js policy                                 # show policy + today's spend
node cli.js policy set perTxCapXlm 50              # tune the guardrails
node cli.js audit                                  # the audit trail
```

Payments above the auto-approve limit prompt for confirmation; pass `--yes`
to confirm in scripts. State lives in `.agentpay/` (gitignored): wallet,
policy, contacts, spend ledger, audit log.

### Tests & evidence

```bash
npm test            # 14 unit tests: parser (EN/ID) + policy engine
npm run evidence    # full end-to-end testnet run, writes evidence/evidence.json
```

## Proof it runs on Stellar

Real testnet transactions from the evidence run (verify any of them on
[Horizon](https://horizon-testnet.stellar.org) or
[stellar.expert](https://stellar.expert/explorer/testnet)):

| What | Tx hash | Ledger |
|---|---|---|
| `send 5 XLM to warung-kopi for coffee` | `d02c663ede3cf885b619a15a89a27405a6ed21951c4e266e86b62492c52601cd` | 6291708 |
| `kirim 2,5 ke warung-kopi buat bayar kopi` | `144dc05433b985e5ba7ab1b68d5c77983a9e697a71dde83316665a276f9a5aa7` | 6291709 |
| `pay 15 XLM … for catering` (confirmed) | `0f85e74edeffc95d0af83c6a71b6c33f8228b4d0e0c1c20aac715c877e8fa0dd` | 6291710 |
| Web demo payment | `a0d7cb0095bd270d52da11b9ca452959deeb9ea2f0d49a1e973c66052a5e5b2d` | 6291849 |

Agent wallet: `GCGR4KI5SORCQYPMZNVHNTMLTONZTKRFM7NKFFMZDI5ZFMBT6V2I5DDA` ·
Merchant: `GD3LHUSD7CUZUPZQIFW3CV2CHEHHYG2XM3TIYSS64MZ2XOZ4OUPZRD3J`.
Full machine-readable evidence: [`evidence/evidence.json`](evidence/evidence.json),
browser-run evidence: [`evidence/web-evidence.json`](evidence/web-evidence.json),
screenshots in [`evidence/`](evidence/), demo video in [`video/out/demo.mp4`](video/out/demo.mp4).

## Architecture

```
sentence ──▶ parser ──▶ intent ──▶ policy engine ──▶ approved ──▶ sign + submit ──▶ Horizon
   (EN/ID)      │            │            │                              │
                │            │            ├─ denied (reason)              ▼
                │            │            └─ needs confirmation ──▶ human yes/no
                └────────────┴──────────── audit trail (JSONL) ◀─────────┘
```

| Module | Role |
|---|---|
| `src/parser.js` | Deterministic NL → intent parser (EN + ID, ID number formats) |
| `src/policy.js` | Pure spending-policy engine (caps, budget, allow/block, confirmation) |
| `src/wallet.js` | Stellar testnet ops: Friendbot, balances, payments, history, verify |
| `src/store.js` | Local state: wallet, policy, contacts, spend ledger, audit log |
| `src/agent.js` | The loop: parse → resolve → policy → confirm → execute → audit |
| `cli.js` | Command-line interface |
| `web/` | Browser demo — bundles the *same* parser + policy modules via esbuild |

The web demo and the CLI share one codebase for parsing and policy, so the
guardrails behave identically in both.

## Policy defaults

| Setting | Default | Meaning |
|---|---|---|
| `perTxCapXlm` | 25 | Hard cap on a single payment |
| `dailyBudgetXlm` | 100 | Hard cap on total sent per UTC day |
| `autoApproveUnderXlm` | 10 | Above this, a human must confirm |
| `allowlist` | `[]` (off) | If set, only listed destinations may be paid |
| `blocklist` | `[]` | Destinations that may never be paid |

## Honest limitations

- **Testnet only, by design.** The network passphrase and Horizon URL are
  pinned to testnet; there is no mainnet switch in this build. Keys are
  stored in plaintext local state (`.agentpay/wallet.json`, browser
  localStorage) — acceptable for a testnet demo, **not** a production key
  store. A production version should hold keys in a smart account with
  delegated, policy-scoped signers (Stellar's 2026 smart-account work) so
  the policy is enforced on-chain, not just in the agent process.
- **XLM only.** Payments are native XLM; issued assets (USDC etc.) and
  trustlines are future work. The parser already carries an asset slot.
- **Deterministic parser, not an LLM.** It covers send/balance/history/fund
  phrasings in EN/ID, not free-form conversation. That is a deliberate
  safety choice for a money-moving interface; an LLM front-end can sit in
  front of the same intent + policy pipeline.
- **Policy state is local.** Spend tracking is per-machine; a multi-device
  agent needs shared state (or on-chain enforcement) to make the daily
  budget global.

## Roadmap

1. Soroban smart-account enforcement: move caps/budgets on-chain with
   delegated signers, so even a compromised agent process cannot overspend.
2. Issued-asset payments (USDC/EURC) with per-asset policies.
3. x402/MPP merchant payments behind the same policy gate.
4. Shared spend state + multi-agent budgets for teams.

## License

MIT

## Hackathon status

- **Event:** Stellar Hacks: Full Orbit (DoraHacks) — submission deadline **29 Dec 2026**.
- **Network:** Stellar **testnet** only; end-to-end payments verified on-chain (see `evidence/evidence.json`).
- **Tests:** `npm test` — 14/14 unit tests passing.
