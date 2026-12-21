# Draf Submission — Stellar Hacks: Full Orbit (DoraHacks)

Dokumen ini berisi teks submission siap salin (Bahasa Inggris, untuk formulir
DoraHacks) + penjelasan Bahasa Indonesia untuk Bali. Agen utama yang
melakukan login + submit; subagent tidak login ke DoraHacks.

---

## 🇮🇩 Penjelasan untuk Bali (baca ini dulu)

**Proyeknya:** Stellar Agent Pay — dompet pembayaran untuk agen AI di
jaringan Stellar (testnet). Cara pakainya: beri perintah pakai kalimat biasa
("send 5 XLM to warung-kopi for coffee" atau "kirim 2,5 ke warung-kopi buat
bayar kopi"), agen memeriksa dulu aturan belanja yang kita tetapkan (batas
per transaksi 25 XLM, anggaran harian 100 XLM, di atas 10 XLM harus
konfirmasi manusia, daftar merchant yang boleh dibayar), baru mengirim
pembayaran sungguhan di testnet Stellar. Semua keputusan tercatat di audit
trail beserta hash transaksinya.

**Kenapa ini berpeluang:** halaman ide resmi hackathon ini secara eksplisit
menyebut "Agent wallet with real limits" sebagai ide tingkat Medium — proyek
kita menjawab persis itu, ditambah antarmuka bahasa alami dua bahasa
(Inggris + Indonesia) dan bukti transaksi testnet nyata yang bisa diverifikasi
juri di Horizon. Kriteria nilai: produk berfungsi 30, inovasi 25, market fit
25, kualitas kode 20.

**Bukti nyata (sudah terverifikasi di Horizon, semua `successful=true`):**
- 5 XLM: `d02c663e…2601cd` (ledger 6291708)
- 2,5 XLM (perintah Bahasa Indonesia): `144dc054…a5aa7` (ledger 6291709)
- 15 XLM (sesudah konfirmasi manusia): `0f85e74e…fa0dd` (ledger 6291710)
- Demo web: `a0d7cb00…e5b2d` (ledger 6291849)
- Penolakan policy terbukti: perintah 500 XLM ditolak sebelum tanda tangan.

**Yang perlu dilakukan agen utama saat submit:**
1. Push repo ini ke GitHub publik (akun Sagustiar12), misalnya repo
   `stellar-agent-pay`. Repo lokal sudah siap (git commit dibuat subagent).
2. Isi formulir DoraHacks dengan teks Inggris di bawah + link repo.
3. Unggah video demo `video/out/demo.mp4` (opsional tapi membantu) dan
   screenshot dari folder `evidence/`.
4. Tenggat: **29 Des 2026** (event berakhir 29 Des 2026 20:00 UTC =
   30 Des 03:00 WIB; halaman event menyebut deadline 29 Des 12:00 UTC-8).
   Submit jauh sebelum itu.
5. **Payout bila menang:** hadiah dibayar XLM senilai dolar pada hari
   pembayaran. Pemenang wajib verifikasi identitas + selfie via Didit dan
   formulir pajak W-8BEN (untuk non-AS) dalam 14 hari. Bali tidak punya
   paspor — KTP Indonesia umumnya diterima Didit, tapi ini risiko yang
   perlu disiapkan bila menang. Satu hadiah per proyek; peserta 18+.

**Kejujuran keterbatasan (sudah tertulis di README):** testnet saja (sengaja
dikunci, tidak ada mainnet), hanya XLM (belum USDC), kunci tersimpan lokal
(bukan penyimpanan produksi), parser deterministik bukan LLM, policy masih
di sisi agen (roadmap: penegakan on-chain via smart account Soroban).

---

## 🇬🇧 Submission text (copy-paste for DoraHacks)

### Project name
Stellar Agent Pay

### One-liner
A policy-guarded payment wallet for AI agents: talk to it in plain English or
Indonesian, and it pays on Stellar only within spending limits you set —
per-payment caps, a daily budget, merchant allowlists, and human confirmation
above an auto-approve threshold.

### Description

**The problem.** 2026 put agents on Stellar — x402/MPP agent payments are
live — but most agent wallets still hand the model an unlimited key. One
hallucinated instruction or prompt injection can drain the wallet. The Full
Orbit ideas list asks for "an agent wallet with real limits". Stellar Agent
Pay is that guardrail layer, with a natural-language interface on top.

**What it does.** You give the agent a sentence:

- `send 5 XLM to warung-kopi for coffee`
- `kirim 2,5 ke warung-kopi buat bayar kopi` (Indonesian, decimal comma and all)
- `pay 15 XLM to warung-kopi for catering`

A deterministic parser (no LLM call — the same sentence always yields the
same intent) extracts amount, destination (raw address or contact name), and
memo. A pure policy engine then decides: approve, deny with a
human-readable reason, or ask a human to confirm. Only then does the agent
sign and submit a real Stellar payment. Every command, decision,
confirmation, and payment is appended to an audit trail with its tx hash.

**Policy defaults:** 25 XLM per-payment cap · 100 XLM daily budget · human
confirmation above 10 XLM · optional merchant allowlist/blocklist.

**Proof it runs** (Stellar testnet, verify on Horizon):
- 5 XLM coffee payment — `d02c663ede3cf885b619a15a89a27405a6ed21951c4e266e86b62492c52601cd` (ledger 6291708)
- 2.5 XLM Indonesian-command payment — `144dc05433b985e5ba7ab1b68d5c77983a9e697a71dde83316665a276f9a5aa7` (ledger 6291709)
- 15 XLM confirmation-gated payment — `0f85e74edeffc95d0af83c6a71b6c33f8228b4d0e0c1c20aac715c877e8fa0dd` (ledger 6291710)
- A 500 XLM command refused by policy before signing (in the audit trail)

**Two front doors, one codebase.** A CLI for agents/scripts and a browser
demo (`npm run demo`) that bundles the exact same parser + policy modules —
the guardrails behave identically in both. 14 unit tests cover the parser
(EN/ID number formats) and every policy branch.

**Who it's for.** Builders shipping paying agents (agent commerce, x402
buyers, automated ops) who need hard spending limits and an audit trail;
and, with bilingual EN/ID commands, the Southeast-Asian merchant/remittance
users Stellar already serves.

**Honest scope.** Testnet-only build (network pinned, no mainnet switch),
native XLM payments, local key storage. The roadmap moves policy
enforcement on-chain via Soroban smart accounts with delegated signers, adds
issued assets (USDC/EURC), and puts x402/MPP merchant payments behind the
same policy gate.

### Links
- Repo: (GitHub link after push)
- Demo: `npm install && npm run demo` → http://localhost:4173
- Video: (uploaded demo video)
- Evidence: `evidence/evidence.json`, `evidence/web-evidence.json`, screenshots in `evidence/`

### Tech
Node.js · @stellar/stellar-sdk · Horizon testnet · Friendbot · esbuild ·
Remotion (demo video) · MIT license
