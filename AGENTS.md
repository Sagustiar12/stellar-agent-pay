# AGENTS.md — judge runbook

Stellar Agent Pay: a policy-guarded natural-language payment wallet for AI
agents, running on the Stellar testnet. Built for Stellar Hacks: Full Orbit.

## Run it (one command)

```bash
npm install && npm run demo
```

Open http://localhost:4173, then:
1. Click **Fund via Friendbot** (creates + funds a testnet wallet in-browser).
2. Click **Create + fund a demo merchant** (adds contact `warung-kopi`).
3. Run `send 5 XLM to warung-kopi for coffee` — approved, settles on testnet,
   tx hash + explorer link appear.
4. Run `send 500 XLM to warung-kopi for a franchise` — refused by policy
   (per-payment cap 25 XLM) before signing.
5. Run `pay 15 XLM to warung-kopi for catering` — above the 10 XLM
   auto-approve limit, so the browser asks for confirmation first.
6. Try Indonesian: `kirim 2,5 ke warung-kopi buat bayar kopi`, `cek saldo`,
   `riwayat transaksi`.

Requirements: Node.js ≥ 18, internet access to `horizon-testnet.stellar.org`
and `friendbot.stellar.org`. No secrets, no API keys, no env vars needed.

## CLI

```bash
node cli.js init
node cli.js fund
node cli.js contact add warung-kopi G...
node cli.js "send 5 XLM to warung-kopi for coffee"
node cli.js policy
node cli.js audit
```

## Verify

```bash
npm test            # 14 unit tests (parser EN/ID + policy engine)
npm run evidence    # end-to-end testnet run -> evidence/evidence.json
```

Pre-recorded proof (already on-chain, no need to re-run):
- `d02c663ede3cf885b619a15a89a27405a6ed21951c4e266e86b62492c52601cd` (ledger 6291708, successful)
- `144dc05433b985e5ba7ab1b68d5c77983a9e697a71dde83316665a276f9a5aa7` (ledger 6291709, successful)
- `0f85e74edeffc95d0af83c6a71b6c33f8228b4d0e0c1c20aac715c877e8fa0dd` (ledger 6291710, successful)
- Web demo: `a0d7cb0095bd270d52da11b9ca452959deeb9ea2f0d49a1e973c66052a5e5b2d` (ledger 6291849, successful)

Check any of them: `https://horizon-testnet.stellar.org/transactions/<hash>`
or `https://stellar.expert/explorer/testnet/tx/<hash>`.

## What is real vs mocked

- Real: wallet creation, Friendbot funding, XLM payments with memos,
  account creation for unfunded destinations, Horizon history/balance reads,
  policy enforcement, audit trail. CLI and web demo share the same
  parser/policy modules.
- Not included (stated in README): mainnet, issued assets (USDC), on-chain
  policy enforcement, LLM parsing. Testnet only, keys in local state.
