import {
  AbsoluteFill,
  Sequence,
  Img,
  staticFile,
  useCurrentFrame,
  interpolate,
  spring,
  useVideoConfig,
} from 'remotion';

const BG = '#0b1020';
const CARD = '#141a30';
const BORDER = '#232c4d';
const TEXT = '#eef1ff';
const MUTED = '#9aa5c7';
const ACCENT = '#ffd60a';
const GREEN = '#2ee59d';
const RED = '#ff6b6b';
const MONO = 'ui-monospace, "Cascadia Mono", Consolas, monospace';
const SANS = '"Segoe UI", system-ui, sans-serif';

const fadeIn = (frame, start, dur = 15) =>
  interpolate(frame, [start, start + dur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

// --- Scene 1: title ---------------------------------------------------------
const Title = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = spring({ frame, fps, config: { damping: 14 } });
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1200px 600px at 80% -10%, #1d2a5e 0%, ${BG} 55%)`, fontFamily: SANS, color: TEXT, justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ transform: `scale(${0.9 + 0.1 * scale})`, textAlign: 'center', opacity: fadeIn(frame, 0, 20) }}>
        <div style={{ fontSize: 90 }}>✦</div>
        <div style={{ fontSize: 92, fontWeight: 800, letterSpacing: 0.5 }}>Stellar Agent Pay</div>
        <div style={{ fontSize: 34, color: MUTED, marginTop: 14 }}>
          Tell your agent what to pay. Your policy decides if it may.
        </div>
        <div style={{ marginTop: 30, display: 'inline-block', border: `1px solid ${ACCENT}`, color: ACCENT, borderRadius: 999, padding: '8px 22px', fontSize: 20, letterSpacing: 3, fontWeight: 700 }}>
          STELLAR TESTNET DEMO
        </div>
      </div>
    </AbsoluteFill>
  );
};

// --- Scene 2: problem + policy ----------------------------------------------
const PolicyScene = () => {
  const frame = useCurrentFrame();
  const rows = [
    ['Per-payment cap', '25 XLM', 'No single payment can exceed it.'],
    ['Daily budget', '100 XLM', 'Hard stop when the day is spent.'],
    ['Auto-approve limit', '10 XLM', 'Above it, a human must say yes.'],
    ['Allow / block lists', 'contacts', 'Only approved merchants get paid.'],
    ['Audit trail', 'every decision', 'Approvals, denials, tx hashes — logged.'],
  ];
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: SANS, color: TEXT, padding: '90px 140px' }}>
      <div style={{ fontSize: 54, fontWeight: 800, opacity: fadeIn(frame, 0) }}>Agents can act. Can they pay — safely?</div>
      <div style={{ fontSize: 28, color: MUTED, marginTop: 16, maxWidth: 1400, lineHeight: 1.5, opacity: fadeIn(frame, 15) }}>
        An AI agent with an unlimited wallet is a liability. Stellar Agent Pay puts a
        deterministic spending policy between the sentence and the signature:
      </div>
      <div style={{ marginTop: 46, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {rows.map(([k, v, d], i) => (
          <div key={k} style={{ opacity: fadeIn(frame, 40 + i * 22), display: 'flex', gap: 26, alignItems: 'baseline', background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, padding: '20px 28px' }}>
            <div style={{ width: 360, fontSize: 28, fontWeight: 700 }}>{k}</div>
            <div style={{ width: 300, fontSize: 28, color: ACCENT, fontFamily: MONO }}>{v}</div>
            <div style={{ fontSize: 26, color: MUTED }}>{d}</div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

// --- Terminal ---------------------------------------------------------------
const TermLine = ({ line, startFrame }) => {
  const frame = useCurrentFrame();
  const local = frame - startFrame;
  if (local < 0) return null;
  if (line.kind === 'cmd') {
    const chars = Math.min(line.text.length, Math.floor(local * 1.6));
    return (
      <div style={{ fontFamily: MONO, fontSize: 27, marginTop: 22, color: TEXT }}>
        <span style={{ color: ACCENT }}>$ </span>
        {line.text.slice(0, chars)}
        {chars < line.text.length && <span style={{ color: ACCENT }}>▌</span>}
      </div>
    );
  }
  const color = line.kind === 'ok' ? GREEN : line.kind === 'blocked' ? RED : MUTED;
  return (
    <div style={{ fontFamily: MONO, fontSize: 25, marginTop: 8, color, opacity: fadeIn(local, 0, 8) }}>
      {line.text}
    </div>
  );
};

const TerminalScene = ({ title, lines }) => (
  <AbsoluteFill style={{ background: BG, fontFamily: SANS, color: TEXT, padding: '80px 140px' }}>
    <div style={{ fontSize: 44, fontWeight: 800 }}>{title}</div>
    <div style={{ marginTop: 34, background: '#0d1330', border: `1px solid ${BORDER}`, borderRadius: 18, padding: '30px 38px', minHeight: 640 }}>
      {lines.map((line, i) => (
        <TermLine key={i} line={line} startFrame={line.at} />
      ))}
    </div>
  </AbsoluteFill>
);

const PAY_LINES = [
  { kind: 'cmd', at: 10, text: 'agentpay init' },
  { kind: 'out', at: 55, text: 'Created agent wallet (testnet): GCGR4KI5SORCQYPMZNVHNTMLTONZTKRFM7NKFFMZDI5ZFMBT6V2I5DDA' },
  { kind: 'cmd', at: 95, text: 'agentpay fund' },
  { kind: 'out', at: 140, text: 'Funded via Friendbot. Balance: 10000 XLM' },
  { kind: 'cmd', at: 180, text: 'agentpay contact add warung-kopi GD3LHUSD7CUZUPZQIFW3CV2CHEHHYG2XM3TIYSS64MZ2XOZ4OUPZRD3J' },
  { kind: 'out', at: 250, text: 'Contact saved: warung-kopi' },
  { kind: 'cmd', at: 290, text: 'agentpay "send 5 XLM to warung-kopi for coffee"' },
  { kind: 'ok', at: 370, text: '✅ Sent 5 XLM to warung-kopi · memo "coffee"' },
  { kind: 'out', at: 385, text: 'Tx d02c663ede3cf885b619a15a89a27405a6ed21951c4e266e86b62492c52601cd · ledger 6291708' },
  { kind: 'cmd', at: 440, text: 'agentpay "kirim 2,5 ke warung-kopi buat bayar kopi"' },
  { kind: 'ok', at: 525, text: '✅ Sent 2.5 XLM · memo "bayar kopi"  (Indonesian works too)' },
  { kind: 'out', at: 540, text: 'Tx 144dc05433b985e5ba7ab1b68d5c77983a9e697a71dde83316665a276f9a5aa7 · ledger 6291709' },
];

const POLICY_LINES = [
  { kind: 'cmd', at: 10, text: 'agentpay "send 500 XLM to warung-kopi for a franchise"' },
  { kind: 'blocked', at: 95, text: '⛔ Blocked by policy: Amount 500 XLM exceeds the per-payment cap of 25 XLM.' },
  { kind: 'out', at: 120, text: 'Nothing was signed. The denial is in the audit trail.' },
  { kind: 'cmd', at: 190, text: 'agentpay "pay 15 XLM to warung-kopi for catering"' },
  { kind: 'out', at: 270, text: 'Policy: 15 XLM is above the auto-approve limit of 10 XLM.' },
  { kind: 'out', at: 300, text: 'Send 15 XLM to warung-kopi? [y/N] y' },
  { kind: 'ok', at: 350, text: '✅ Sent 15 XLM · memo "catering"' },
  { kind: 'out', at: 365, text: 'Tx 0f85e74edeffc95d0af83c6a71b6c33f8228b4d0e0c1c20aac715c877e8fa0dd · ledger 6291710' },
  { kind: 'out', at: 410, text: 'Spent today: 22.5 / 100 XLM · Merchant balance: 10022.5 XLM' },
];

// --- Scene 5: web demo --------------------------------------------------------
const WebScene = () => {
  const frame = useCurrentFrame();
  const zoom = interpolate(frame, [0, 360], [1.02, 1.12]);
  const second = fadeIn(frame, 180, 30);
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: SANS, color: TEXT, padding: '70px 140px' }}>
      <div style={{ fontSize: 44, fontWeight: 800 }}>Same agent, in the browser</div>
      <div style={{ fontSize: 26, color: MUTED, marginTop: 10 }}>
        One codebase: the web demo bundles the same parser + policy modules as the CLI.
      </div>
      <div style={{ marginTop: 30, position: 'relative', borderRadius: 18, overflow: 'hidden', border: `1px solid ${BORDER}`, height: 720 }}>
        <Img src={staticFile('web-04-payment-sent.png')} style={{ width: '100%', transform: `scale(${zoom})`, transformOrigin: '50% 30%' }} />
        <Img src={staticFile('web-06-confirmed-payment.png')} style={{ width: '100%', position: 'absolute', inset: 0, opacity: second, transform: `scale(${zoom})`, transformOrigin: '50% 30%' }} />
      </div>
    </AbsoluteFill>
  );
};

// --- Scene 6: proof + close ---------------------------------------------------
const CloseScene = () => {
  const frame = useCurrentFrame();
  const txs = [
    ['5 XLM · coffee', 'd02c663e…2601cd', 'ledger 6291708'],
    ['2.5 XLM · bayar kopi', '144dc054…a5aa7', 'ledger 6291709'],
    ['15 XLM · catering (confirmed)', '0f85e74e…fa0dd', 'ledger 6291710'],
    ['Web demo · 5 XLM', 'a0d7cb00…e5b2d', 'ledger 6291849'],
  ];
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1200px 600px at 80% -10%, #1d2a5e 0%, ${BG} 55%)`, fontFamily: SANS, color: TEXT, padding: '90px 140px' }}>
      <div style={{ fontSize: 54, fontWeight: 800, opacity: fadeIn(frame, 0) }}>Real payments. Verifiable on Horizon.</div>
      <div style={{ marginTop: 40, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {txs.map(([what, hash, ledger], i) => (
          <div key={hash} style={{ opacity: fadeIn(frame, 30 + i * 24), display: 'flex', gap: 30, background: CARD, border: `1px solid ${BORDER}`, borderRadius: 14, padding: '18px 26px', fontSize: 27 }}>
            <span style={{ color: GREEN }}>✓</span>
            <span style={{ width: 520, fontWeight: 700 }}>{what}</span>
            <span style={{ fontFamily: MONO, color: ACCENT }}>{hash}</span>
            <span style={{ color: MUTED }}>{ledger} · successful</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 52, opacity: fadeIn(frame, 150), fontSize: 30, lineHeight: 1.6 }}>
        <div><span style={{ fontFamily: MONO, color: ACCENT }}>npm install && npm run demo</span> — then talk to your agent.</div>
        <div style={{ color: MUTED, fontSize: 26, marginTop: 10 }}>
          Stellar Agent Pay · Stellar Hacks: Full Orbit · testnet demo, MIT licensed
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const Demo = () => (
  <AbsoluteFill style={{ background: BG }}>
    <Sequence from={0} durationInFrames={240}><Title /></Sequence>
    <Sequence from={240} durationInFrames={360}><PolicyScene /></Sequence>
    <Sequence from={600} durationInFrames={750}><TerminalScene title="Paying by sentence — CLI" lines={PAY_LINES} /></Sequence>
    <Sequence from={1350} durationInFrames={450}><TerminalScene title="The policy says no — until a human says yes" lines={POLICY_LINES} /></Sequence>
    <Sequence from={1800} durationInFrames={360}><WebScene /></Sequence>
    <Sequence from={2160} durationInFrames={300}><CloseScene /></Sequence>
  </AbsoluteFill>
);
