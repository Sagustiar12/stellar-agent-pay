/**
 * Drive the web demo in a real headless Chromium: fund the wallet, create a
 * demo merchant, send real testnet payments through the UI, capture
 * screenshots, and verify the resulting tx hashes on Horizon.
 *
 * Usage: node scripts/web-evidence.mjs
 * Requires: puppeteer-core (devDependency) + a Chromium binary
 * (CHROME_PATH env, defaults to the Playwright headless shell cache).
 */
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { horizon, verifyTransaction } from '../src/wallet.js';

const PORT = 4173;
const CHROME =
  process.env.CHROME_PATH ??
  join(process.env.HOME, '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell');
const OUT = join(process.cwd(), 'evidence');

if (!existsSync(CHROME)) {
  console.error(`Chromium not found at ${CHROME}. Set CHROME_PATH.`);
  process.exit(1);
}

const server = spawn('node', ['server.js'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
await new Promise((resolve) => server.stdout.on('data', resolve));
console.log(`Demo server on http://localhost:${PORT}`);

// Some sandboxes block direct browser egress (proxy CONNECT quirks) while
// Node can reach the network fine. Relay Horizon/Friendbot requests through
// Node fetch so the demo runs end-to-end anywhere; on a normal machine this
// relay is a transparent pass-through of the same HTTP calls.
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();
await page.setRequestInterception(true);
page.on('request', async (req) => {
  const url = req.url();
  const isStellar = url.startsWith('https://horizon-testnet.stellar.org') || url.startsWith('https://friendbot.stellar.org');
  if (!isStellar) return req.continue().catch(() => {});
  try {
    const headers = { ...req.headers() };
    delete headers.host;
    delete headers['content-length'];
    const res = await fetch(url, {
      method: req.method(),
      headers,
      body: req.method() === 'GET' || req.method() === 'HEAD' ? undefined : req.postData(),
    });
    const body = Buffer.from(await res.arrayBuffer());
    const respHeaders = {};
    res.headers.forEach((v, k) => { respHeaders[k] = v; });
    respHeaders['access-control-allow-origin'] = '*';
    await req.respond({ status: res.status, headers: respHeaders, body });
  } catch {
    await req.abort().catch(() => {});
  }
});
await page.setViewport({ width: 1280, height: 900 });
page.on('dialog', async (dialog) => {
  console.log(`  [confirm dialog] ${dialog.message().split('\n')[0]} -> accepting`);
  await dialog.accept();
});
page.on('pageerror', (err) => console.error('  [page error]', err.message));

mkdirSync(OUT, { recursive: true });
const shot = async (name) => {
  await page.screenshot({ path: join(OUT, name), fullPage: true });
  console.log(`  screenshot: evidence/${name}`);
};
const waitResult = (text, timeout = 90000) =>
  page.waitForFunction(
    (t) => document.getElementById('result')?.textContent?.includes(t),
    { timeout },
    text,
  );

const evidence = { ranAt: new Date().toISOString(), steps: [] };

try {
  await page.goto(`http://localhost:${PORT}`, { waitUntil: 'networkidle0', timeout: 60000 });
  await page.waitForFunction(() => document.getElementById('address')?.textContent?.startsWith('G'));
  const address = await page.$eval('#address', (el) => el.textContent);
  console.log(`Web wallet: ${address}`);
  evidence.webWallet = address;
  await shot('web-01-initial.png');

  console.log('Funding via Friendbot…');
  await page.click('#fundBtn');
  await waitResult('Funded');
  await shot('web-02-funded.png');

  console.log('Creating demo merchant…');
  await page.click('#demoMerchantBtn');
  await waitResult('ready');
  await shot('web-03-merchant.png');

  console.log('Sending 5 XLM (EN command)…');
  await page.type('#commandInput', 'send 5 XLM to warung-kopi for coffee');
  await page.click('#runBtn');
  await waitResult('Sent 5 XLM');
  await shot('web-04-payment-sent.png');

  console.log('Sending 500 XLM (expect policy block)…');
  await page.$eval('#commandInput', (el) => { el.value = ''; });
  await page.type('#commandInput', 'send 500 XLM to warung-kopi for a franchise');
  await page.click('#runBtn');
  await waitResult('Blocked by policy');
  await shot('web-05-policy-blocked.png');

  console.log('Sending 15 XLM (expect confirmation dialog)…');
  await page.$eval('#commandInput', (el) => { el.value = ''; });
  await page.type('#commandInput', 'pay 15 XLM to warung-kopi for catering');
  await page.click('#runBtn');
  await waitResult('Sent 15 XLM');
  await shot('web-06-confirmed-payment.png');

  const audit = await page.$$eval('#auditList li', (els) => els.map((e) => e.textContent.trim()));
  const history = await page.$$eval('#historyBody tr', (els) => els.map((e) => e.textContent.trim().replace(/\s+/g, ' ')));
  const balance = await page.$eval('#balance', (el) => el.textContent);
  evidence.balanceAfter = balance;
  evidence.historyRows = history;
  evidence.auditTrail = audit;
  console.log('Balance after:', balance);

  // Verify every tx hash visible in the audit trail on Horizon.
  const server2 = horizon();
  const hashes = [...new Set(audit.join(' ').match(/[0-9a-f]{64}/g) ?? [])];
  // Audit shows truncated hashes; pull full hashes from history links instead.
  const hrefs = await page.$$eval('#historyBody a', (els) => els.map((e) => e.href));
  const fullHashes = [...new Set(hrefs.map((h) => h.split('/tx/')[1]).filter(Boolean))];
  evidence.verifications = [];
  for (const hash of fullHashes) {
    const v = await verifyTransaction(server2, hash);
    evidence.verifications.push(v);
    console.log(`Verified ${hash.slice(0, 12)}… successful=${v.successful} ledger=${v.ledger}`);
  }
  void hashes;

  writeFileSync(join(OUT, 'web-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log('Web evidence written to evidence/web-evidence.json');
} finally {
  await browser.close();
  server.kill();
}
