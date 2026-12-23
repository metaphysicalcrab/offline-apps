// Visual walkthrough of multiplayer: ONE real, headed Chrome window with TWO
// tabs in the same profile — the way a person tries it out on one computer.
// Tab 1 hosts, tab 2 joins; Blackjack, then Hold'em. Every step is screenshotted
// with the acting tab in front and written up as a storyboard (walkthrough.html).
//
// Unlike the scenario suite (multiplayer.e2e.mjs), the tab that is not in front
// is a genuine background tab here: hidden, with browser-throttled timers.
//
//   npm run walkthrough                 (builds first; needs a display)
//   xvfb-run -a --server-args="-screen 0 2600x1900x24" npm run walkthrough
//   node e2e/walkthrough.mjs [out-dir]  (uses the existing dist/)
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startStack, sleep } from './harness.mjs';
import { writeStoryboard } from './walkthrough-report.mjs';

const OUT = resolve(process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), 'walkthrough-output'));
mkdirSync(OUT, { recursive: true });

const PEER_HTTP = /^https:\/\/0\.peerjs\.com/;
const PEER_WS = /^wss:\/\/0\.peerjs\.com/;
// E2E_SIGNALING=real: the tabs use the app's own signaling server (the public
// PeerJS cloud) instead of the local stand-in. Nothing is rerouted and the
// service worker stays on; Playwright only sits on the socket so that the
// "connection drops" steps can still cut it.
const REAL_SIGNALING = process.env.E2E_SIGNALING === 'real';
const signalingUrls = [];

// Local PeerServer + preview of dist/ (its headless browser goes unused). With
// E2E_APP_URL set, the app is loaded from that site instead of the local build.
const stack = await startStack();
console.log(`app under test: ${stack.appUrl}`);
console.log(`signaling: ${process.env.E2E_SIGNALING === 'real' ? 'the app\'s own server (public PeerJS cloud)' : 'local PeerServer'}`);
const upstream = `127.0.0.1:${stack.peerPort}`;

// A real, headed Chrome started the ordinary way, with its own profile. Playwright
// only attaches to it (noDefaults: no forced focus, no emulation), so a tab that
// is not in front is a genuine background tab: hidden, with throttled timers.
const DEBUG_PORT = 9377;
const profileDir = mkdtempSync(join(tmpdir(), 'walkthrough-profile-'));
const chrome = spawn(chromium.executablePath(), [
  `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profileDir}`,
  '--no-first-run', '--no-default-browser-check', '--no-sandbox',
  '--window-size=1180,860', '--window-position=0,0', '--force-device-scale-factor=2',
  '--disable-background-networking', '--disable-component-update', '--disable-sync',
  // Needed for WebRTC in a container whose only network interface is loopback.
  '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection',
  // E2E_APP_URL (a deployed site) may only be reachable through the machine's proxy.
  ...(process.env.E2E_APP_URL && process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`] : []),
  'about:blank',
], { stdio: 'ignore' });
for (let i = 0; ; i++) {
  try { if ((await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).ok) break; } catch { /* not up yet */ }
  if (i > 100) throw new Error('Chrome did not start');
  await sleep(100);
}
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${DEBUG_PORT}`, { noDefaults: true });
const context = browser.contexts()[0];
await context.addInitScript((keepServiceWorker) => {
  // Test scaffolding only: the signaling bridge below cannot see requests that
  // go through a service worker, so the PWA's worker is not registered here.
  // (With real signaling there is no bridge, and the worker is left alone.)
  if (!keepServiceWorker) {
    try { delete Navigator.prototype.serviceWorker; } catch { /* leave it */ }
  }
  if (window.__pcs) return;
  window.__pcs = [];
  const Native = window.RTCPeerConnection;
  window.RTCPeerConnection = function Tracked(...args) {
    const pc = new Native(...args);
    window.__pcs.push(pc);
    return pc;
  };
  window.RTCPeerConnection.prototype = Native.prototype;
  Object.assign(window.RTCPeerConnection, Native);
}, REAL_SIGNALING);
const spare = context.pages(); // the about:blank tab Chrome opened with

async function openTab(name) {
  const page = spare.shift() ?? await context.newPage();
  const link = { blocked: false, sockets: new Set() };
  await page.route(PEER_HTTP, async (route) => {
    if (link.blocked) return route.abort('internetdisconnected');
    if (REAL_SIGNALING) return route.continue();
    const url = new URL(route.request().url());
    try {
      const res = await fetch(`http://${upstream}${url.pathname}${url.search}`);
      await route.fulfill({
        status: res.status,
        headers: { 'content-type': res.headers.get('content-type') || 'text/plain', 'access-control-allow-origin': '*' },
        body: await res.text(),
      });
    } catch { await route.abort('failed').catch(() => {}); }
  });
  await page.routeWebSocket(PEER_WS, (ws) => {
    if (link.blocked) { ws.close({ code: 1006 }); return; }
    const url = new URL(ws.url());
    if (REAL_SIGNALING) {
      // The browser itself connects to the real server; frames pass both ways
      // untouched. Kept in `link.sockets` only so cutOff() can close it.
      const real = ws.connectToServer();
      signalingUrls.push(`${name}: ${url.origin}${url.pathname}?id=${url.searchParams.get('id')}`);
      const pair = { ws, up: real };
      link.sockets.add(pair);
      ws.onClose(() => { link.sockets.delete(pair); });
      return;
    }
    const up = new WebSocket(`ws://${upstream}${url.pathname}${url.search}`);
    const pending = [];
    const pair = { ws, up };
    link.sockets.add(pair);
    const closeBoth = () => {
      link.sockets.delete(pair);
      try { ws.close(); } catch { /* closed */ }
      try { up.close(); } catch { /* closed */ }
    };
    up.addEventListener('open', () => { pending.splice(0).forEach((m) => up.send(m)); });
    up.addEventListener('message', (e) => { try { ws.send(e.data); } catch { /* page gone */ } });
    up.addEventListener('close', closeBoth);
    up.addEventListener('error', closeBoth);
    ws.onMessage((m) => { if (up.readyState === 1) up.send(m); else pending.push(m); });
    ws.onClose(closeBoth);
  });

  const problems = [];
  page.on('dialog', (dialog) => dialog.accept().catch(() => {})); // "Leave the table?" -> OK
  page.on('pageerror', (e) => problems.push(`uncaught: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console.error: ${m.text()}`); });

  const tab = {
    name, page, problems,
    async front() { await page.bringToFront(); await sleep(250); },
    text: () => page.evaluate(() => document.body.innerText.replace(/\s*\n\s*/g, ' | ')),
    async sees(pattern, timeout = 15000) {
      try {
        await page.waitForFunction(
          ([source, flags]) => new RegExp(source, flags).test(document.body.innerText.replace(/\s*\n\s*/g, ' | ')),
          [pattern.source, pattern.flags],
          { timeout, polling: 200 }, // timers, not rAF: rAF never fires in a background tab
        );
        return true;
      } catch { return false; }
    },
    // Wait for something to go away.
    async gone(pattern, timeout = 30000) {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        if (!pattern.test(await tab.text())) return true;
        await sleep(250);
      }
      return false;
    },
    // Is this tab a real background tab right now? Count timer ticks for 3s.
    backgroundState: () => page.evaluate(() => new Promise((resolve) => {
      let ticks = 0;
      const timer = setInterval(() => { ticks++; }, 100);
      setTimeout(() => { clearInterval(timer); resolve({ visibility: document.visibilityState, ticksIn3s: ticks }); }, 3000);
    })),
    button: (label, options = {}) => page.getByRole('button', { name: label, exact: typeof label === 'string', ...options }),
    // This tab's network dies: broker socket and game link, staying down.
    async cutOff() {
      link.blocked = true;
      for (const { ws, up } of [...link.sockets]) {
        try { up.close(); } catch { /* closed */ }
        try { ws.close({ code: 1006 }); } catch { /* closed */ }
      }
      await page.evaluate(() => (window.__pcs || []).forEach((pc) => pc.close()));
    },
    async restore() {
      link.blocked = false;
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
    },
  };
  return tab;
}

// ---- recording -------------------------------------------------------------
const steps = [];
let pendingChecks = [];
let failures = 0;
function check(label, ok, detail = '') {
  pendingChecks.push({ label, ok: Boolean(ok), detail: ok ? '' : String(detail).slice(0, 500) });
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n        ${String(detail).slice(0, 500)}`}`);
  return Boolean(ok);
}
async function step(id, title, note, tabs) {
  const shots = [];
  for (const tab of tabs) {
    await tab.front();
    await sleep(450); // let transitions settle, as an eye would
    const file = `${id}-${tab.name}.jpg`;
    await tab.page.screenshot({ path: `${OUT}/${file}`, type: 'jpeg', quality: 84 });
    shots.push({ tab: tab.name, file, text: await tab.text() });
  }
  steps.push({ id, title, note, shots, checks: pendingChecks });
  pendingChecks = [];
  console.log(`[${id}] ${title}`);
}

// The whole browser window, tab strip included, grabbed off the X display.
function windowShot(file) {
  try {
    execFileSync('import', ['-window', 'root', '-crop', '2360x1720+0+0', '+repage', '-quality', '84', `${OUT}/${file}`]);
    return true;
  } catch { return false; } // optional extra: needs ImageMagick and an X display
}

const balanceOf = async (tab) => Number((await tab.text()).match(/Balance: \$(\d+)/)?.[1]);
function resultBalances(text, names) {
  const out = {};
  for (const name of names) {
    const m = text.match(new RegExp(`${name}(?: \\(You\\))? \\| (?:(?!Balance:).)*Balance: \\$(\\d+)`));
    if (m) out[name] = Number(m[1]);
  }
  return out;
}

// =============================================================================
// BLACKJACK
// =============================================================================
const host = await openTab('tab1');
await host.front();
await host.page.goto(stack.appUrl);
await host.page.getByRole('button', { name: /Choose a game/ }).click();
await host.page.getByRole('dialog', { name: 'Choose a game' }).getByRole('button', { name: /Blackjack/ }).click();
await host.button(/Create Room/).click();
await host.page.getByPlaceholder('Your name').fill('Alex');
await host.button('Create').click();
check('tab 1 gets a room code', await host.sees(/ROOM CODE/, 20000), await host.text());
const bjCode = (await host.text()).match(/BJ-[A-Z2-9]{4}/)?.[0];
await host.page.getByRole('img', { name: `QR code to join room ${bjCode}` }).waitFor({ timeout: 5000 }).catch(() => {});
await step('bj-01', 'Tab 1 creates a Blackjack room', `Alex picks Blackjack from the game picker, taps Create Room and gets code ${bjCode} with a scan-to-join QR.`, [host]);

const guest = await openTab('tab2');
await guest.front();
await guest.page.goto(`${stack.appUrl}/?join=${bjCode}`); // the link the QR encodes
check('the join link lands on the join form with the code filled in',
  await guest.page.getByLabel('Room code').inputValue().catch(() => null) === bjCode, await guest.text());
await guest.page.getByPlaceholder('Your name').fill('Sam');
await step('bj-02', 'Tab 2 opens the join link', `A second tab in the same browser opens /?join=${bjCode}. It lands on the join form with the code already filled in.`, [guest]);

await guest.button('Join').click();
check('tab 2 joins', await guest.sees(/Joined Room/, 20000), await guest.text());
await host.front();
check('tab 1 lists both players', await host.sees(/Players \(2\/6\)/), await host.text());

// Tab 1 is in front. Is tab 2 a genuine background tab?
const background = await guest.backgroundState();
const foreground = await host.backgroundState();
console.log('tab 2 (behind):', JSON.stringify(background), ' tab 1 (in front):', JSON.stringify(foreground));
check(`the tab that is not in front is a real background tab (visibility "${background.visibility}", ${background.ticksIn3s} of 30 timer ticks in 3s)`,
  background.visibility === 'hidden' && background.ticksIn3s <= 6, JSON.stringify(background));
check(`while the front tab runs at full speed (visibility "${foreground.visibility}", ${foreground.ticksIn3s} of 30 ticks)`,
  foreground.visibility === 'visible' && foreground.ticksIn3s >= 25, JSON.stringify(foreground));
const windowFile = windowShot('window-tab1-front.jpg') ? 'window-tab1-front.jpg' : null;
await step('bj-03', 'Both tabs are in the room', 'Tab 2 is seated as Sam; tab 1 (the host) sees the player list go to 2/6 and can start the game.', [host, guest]);

await host.front();
await host.button('Start Game').click();
check('tab 1 reaches betting', await host.sees(/PLACE YOUR BET/));
check('tab 2 reaches betting (while in the background)', await guest.sees(/PLACE YOUR BET/));

await guest.front();
await guest.button(/Type a custom amount/).click();
await guest.page.getByLabel('Your bet amount in dollars').fill('137');
await step('bj-04', 'Tab 2 types a custom bet', 'Sam taps the bet readout and types $137 instead of building it from chips.', [guest]);
await guest.page.getByLabel('Your bet amount in dollars').press('Enter');
await host.front();
await host.button('Bet $25').click();
await host.button('Bet $25').click();
check('tab 1 shows both bets (its own $50, Sam\'s typed $137)', await host.sees(/Alex \| \$50 \| Sam \| \$137/), await host.text());
check('tab 2 shows both bets', await guest.sees(/Alex \| \$50 \| Sam \| \$137/), await guest.text());
await guest.front();
check('only the host has a Deal button', await guest.button('Deal').count() === 0);
await step('bj-05', 'Bets are in on both tabs', 'Alex bet $50 with chips, Sam typed $137. Each tab shows both bets; only the host has Deal.', [host, guest]);

async function playBlackjackHand(prefix, firstTurnTitle) {
  await host.front();
  await host.button('Deal').click();
  const deadline = Date.now() + 90000;
  const shotTurns = new Set();
  let insuranceShot = false;
  let twoAtOnce = false;
  while (Date.now() < deadline) {
    if (await host.button(/Next Hand|New Shoe & Deal/).count()) break;
    for (const tab of [host, guest]) {
      if (await tab.button('No Thanks').count()) {
        if (!insuranceShot) {
          insuranceShot = true;
          await step(`${prefix}-ins`, 'Dealer shows an Ace — insurance is offered to each player', 'Each tab answers for itself.', [host, guest]);
        }
        await tab.front();
        await tab.button('No Thanks').click().catch(() => {});
      }
    }
    const withControls = [];
    for (const tab of [host, guest]) if (await tab.button('Stand').count()) withControls.push(tab);
    if (withControls.length > 1) twoAtOnce = true;
    if (withControls.length === 1) {
      const tab = withControls[0];
      if (firstTurnTitle && !shotTurns.has(tab.name)) {
        shotTurns.add(tab.name);
        const who = tab === host ? 'Alex (tab 1)' : 'Sam (tab 2)';
        const clocks = [];
        for (const t of [host, guest]) clocks.push((await t.text()).match(/\| (\d+)s( \||$)/)?.[1]);
        check(`both tabs show the turn clock (tab 1: ${clocks[0]}s, tab 2: ${clocks[1]}s)`, clocks.every((c) => Number(c) > 0 && Number(c) <= 30), `${await host.text()} /// ${await guest.text()}`);
        await step(`${prefix}-turn-${tab.name}`, `${firstTurnTitle}: ${who} to act`,
          `The action buttons are on ${tab === host ? 'tab 1' : 'tab 2'} only; the other tab is waiting. Both show the 30-second turn clock in the room strip.`, [host, guest]);
      }
      await tab.front();
      await tab.button('Stand').click().catch(() => {});
    }
    await sleep(300);
  }
  check('the hand reaches a result', await host.button(/Next Hand|New Shoe & Deal/).count() > 0, await host.text());
  check('the action buttons were never on both tabs at once', !twoAtOnce);
}

await playBlackjackHand('bj-06', 'Cards are out');
await guest.sees(/Balance: \$\d+/);
const names = ['Alex', 'Sam'];
const hostResults = resultBalances(await host.text(), names);
const guestResults = resultBalances(await guest.text(), names);
check(`both tabs show the same result balances ${JSON.stringify(hostResults)}`,
  Object.keys(hostResults).length === 2 && JSON.stringify(hostResults) === JSON.stringify(guestResults),
  `${JSON.stringify(hostResults)} vs ${JSON.stringify(guestResults)}`);
await step('bj-07', 'Round over — same result on both tabs', 'Dealer\'s hand, each player\'s outcome and the new balances match across the two tabs.', [host, guest]);

await host.front();
await host.button(/Next Hand|New Shoe & Deal/).click();
check('both tabs are back at betting', await host.sees(/PLACE YOUR BET/) && await guest.sees(/PLACE YOUR BET/));
await guest.front();
const samBefore = await balanceOf(guest);
await guest.button('＋ Add funds').click();
await guest.page.getByLabel('Add funds amount in dollars').fill('2,500');
await step('bj-08', 'Tab 2 adds a custom amount of funds', `Sam has $${samBefore} and types $2,500 into the Add funds dialog.`, [guest]);
await guest.button(/^Add \$2,500$/).click();
check(`Sam's balance goes from $${samBefore} to $${samBefore + 2500} on tab 2`, await guest.sees(new RegExp(`Balance: \\$${samBefore + 2500}`)), await guest.text());
check('and the host tab shows the same stack for Sam', await host.sees(new RegExp(`Sam \\| \\$${samBefore + 2500}`)), await host.text());
await step('bj-09', 'The top-up shows on both tabs', `Sam's stack is $${samBefore + 2500} on both.`, [host, guest]);

// --- reload the guest tab ---
await guest.front();
await guest.page.reload();
check('after a reload, tab 2 is back at the table by itself', await guest.sees(/PLACE YOUR BET/, 25000), await guest.text());
check(`with the same seat and chips ($${samBefore + 2500})`, await guest.sees(new RegExp(`Balance: \\$${samBefore + 2500}`)) && /Sam \(You\)/.test(await guest.text()), await guest.text());
await host.front();
check('the host still has exactly two players', /Alex/.test(await host.text()) && (await host.text()).split('Sam').length - 1 >= 1 && !/Sam[^|]*\| [^|]*\| Sam \|/.test(await host.text()), await host.text());
await step('bj-10', 'Tab 2 is reloaded (F5) and resumes its seat', 'No retyping the code: the tab rejoins on its own with the same seat and the same chips.', [host, guest]);

// --- the guest tab loses its connection ---
await guest.front();
await guest.cutOff();
check('tab 2 shows "Reconnecting…" once the link has been quiet', await guest.sees(/Reconnecting…/, 30000), await guest.text());
await host.front();
check('tab 1 marks Sam as away', await host.sees(/Sam[^|]*(\| )?· away|away/, 30000), await host.text());
await step('bj-11', 'Tab 2 loses its connection', 'Tab 2 says it is reconnecting; the host marks Sam as away and keeps the seat.', [host, guest]);
await guest.front();
await guest.restore();
check('tab 2 reconnects by itself when the network is back', await guest.gone(/Reconnecting…/, 30000) && await guest.sees(/Room: BJ-/, 5000), await guest.text());
await host.front();
let cleared = false;
for (let i = 0; i < 60 && !cleared; i++) { cleared = !/away/.test(await host.text()); if (!cleared) await sleep(250); }
check('tab 1 no longer shows Sam as away', cleared, await host.text());
check(`Sam still has $${samBefore + 2500}`, (await balanceOf(guest)) === samBefore + 2500, await guest.text());
await step('bj-12', 'The connection comes back', 'Tab 2 rejoins the same seat on its own; the away marker clears on the host.', [host, guest]);

// --- the host tab sits in the background for a while ---
await guest.front();
await sleep(20000); // tab 1 (the host) is hidden and throttled for 20s
const hostHidden = await host.backgroundState();
check(`the host tab was really in the background (visibility "${hostHidden.visibility}", ${hostHidden.ticksIn3s} of 30 ticks)`,
  hostHidden.visibility === 'hidden' && hostHidden.ticksIn3s <= 6, JSON.stringify(hostHidden));
check('tab 2 never lost the table while the host tab was hidden', !/Reconnecting|Disconnected/.test(await guest.text()), await guest.text());
await guest.button('Bet $5').click();
check('a $5 bet placed on tab 2 is accepted by the hidden host tab and comes back', await guest.sees(/Alex \| \.\.\. \| Sam \| \$5/, 8000), await guest.text());
await host.front();
await step('bj-12b', 'The host tab spends 20 seconds in the background', 'With tab 2 in front, the host tab is hidden and its timers are throttled by the browser. The room stays up and the host still accepts bets.', [guest, host]);

// --- a second hand, after all that ---
await guest.front();
await guest.button('Bet $100').click();
await host.front();
await host.button('Bet $25').click();
check('second hand: both bets show on both tabs', await host.sees(/Alex \| \$25 \| Sam \| \$105/) && await guest.sees(/Alex \| \$25 \| Sam \| \$105/), await host.text());
await playBlackjackHand('bj-13', null);
const hostResults2 = resultBalances(await host.text(), names);
await guest.sees(/Balance: \$\d+/);
const guestResults2 = resultBalances(await guest.text(), names);
check(`second hand: both tabs agree on the balances ${JSON.stringify(hostResults2)}`,
  Object.keys(hostResults2).length === 2 && JSON.stringify(hostResults2) === JSON.stringify(guestResults2),
  `${JSON.stringify(hostResults2)} vs ${JSON.stringify(guestResults2)}`);
await step('bj-13', 'A second hand plays normally after the reload and the drop', 'Same balances on both tabs again.', [host, guest]);

// --- host leaves ---
await host.front();
await host.button('Back to lobby').click();
check('tab 2 is told the host closed the table', await guest.sees(/The host closed the table/, 10000), await guest.text());
await step('bj-14', 'The host leaves', 'Tab 1 is back at the lobby; tab 2 is told the host closed the table instead of being left hanging.', [host, guest]);
await guest.front();
await guest.button('Return to Lobby').click();
check('tab 2 returns to the lobby menu', await guest.sees(/Play Solo/, 5000), await guest.text());
check('with no join form holding the closed room\'s code', await guest.page.getByLabel('Room code').count() === 0, await guest.text());
await step('bj-15', 'Tab 2 returns to the lobby', 'Back on the Blackjack menu, ready to play solo, host, or join another room.', [guest]);

// =============================================================================
// HOLD'EM
// =============================================================================
await host.front();
await host.page.getByRole('button', { name: /Choose a game/ }).click();
await host.page.getByRole('dialog', { name: 'Choose a game' }).getByRole('button', { name: /Hold'em/ }).click();
await host.button(/Create Room/).click();
await host.page.getByPlaceholder('Your name').fill('Alex');
await host.button('Create').click();
check('tab 1 gets a Hold\'em room code', await host.sees(/ROOM CODE/, 20000), await host.text());
const heCode = (await host.text()).match(/HE-[A-Z2-9]{4}/)?.[0];
await guest.front();
await guest.page.goto(`${stack.appUrl}/?join=${heCode}`);
check('the HE- link opens Hold\'em with the code filled in', await guest.page.getByLabel('Room code').inputValue().catch(() => null) === heCode, await guest.text());
await guest.page.getByPlaceholder('Your name').fill('Sam');
await guest.button('Join').click();
check('tab 2 joins the Hold\'em table', await guest.sees(/Joined (Room|Table)/, 20000), await guest.text());
await host.sees(/Players \(2\/6\)/);
await step('he-01', 'Hold\'em: room created on tab 1, joined from tab 2', `The ${heCode} link routes tab 2 straight to Hold'em.`, [host, guest]);

await host.front();
await host.button('Start Game').click();
check('both tabs reach the table', await host.sees(/POT/) && await guest.sees(/POT/));
const bottom = (tab) => tab.page.locator('.bj-bottom').innerText();
check('each tab shows its own player at the bottom', (await bottom(host)).includes('Alex') && (await bottom(guest)).includes('Sam'));
await step('he-02', 'First hand is dealt', 'Each tab shows its own hole cards face up and the other player\'s face down.', [host, guest]);

let raiser = null;
for (let i = 0; i < 40 && !raiser; i++) {
  for (const tab of [host, guest]) if (await tab.button(/Type a custom (bet|raise)/).count()) raiser = tab;
  if (!raiser) await sleep(250);
}
check('one tab is offered a custom bet size', Boolean(raiser));
const other = raiser === host ? guest : host;
await raiser.front();
await raiser.button(/Type a custom (bet|raise)/).click();
await raiser.page.getByRole('dialog').getByRole('textbox').fill('73');
await step('he-03', `${raiser === host ? 'Tab 1' : 'Tab 2'} types a custom raise`, 'Raise to $73 — typed, not a preset.', [raiser]);
await raiser.page.getByRole('dialog').getByRole('textbox').press('Enter');
check('the other tab is asked to call the typed raise', await other.sees(/Call \$\d+/, 10000) && await other.sees(/\$73/), await other.text());
{
  const clocks = [];
  for (const t of [host, guest]) clocks.push((await t.text()).match(/Blinds \$\d+\/\$\d+ \| (\d+)s/)?.[1]);
  check(`both tabs show the turn clock (tab 1: ${clocks[0]}s, tab 2: ${clocks[1]}s)`, clocks.every((c) => Number(c) > 0 && Number(c) <= 45), `${await host.text()} /// ${await guest.text()}`);
}
await step('he-04', 'The raise arrives on the other tab', 'The typed $73 shows at the raiser\'s seat and the other tab gets Fold / Call. The 45-second turn clock is at the top right of both.', [host, guest]);

async function playHoldemHand(tabs) {
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    if (await host.button(/^(Next Hand|Deal|Waiting for players…)$/).count()) break;
    for (const tab of tabs) {
      if (!await tab.button('Fold').count()) continue;
      await tab.front();
      const choice = await tab.button('Check').count() ? tab.button('Check') : tab.button(/^Call \$/);
      await choice.click().catch(() => {});
      break;
    }
    await sleep(250);
  }
  return await host.button(/^(Next Hand|Deal|Waiting for players…)$/).count() > 0;
}
const chipTotal = (text) => ['Alex', 'Sam']
  .map((n) => Number(text.match(new RegExp(`${n}(?: \\(You\\))?[^$]*\\$(\\d+)`))?.[1] ?? NaN))
  .reduce((a, b) => a + b, 0);

check('the hand runs to a showdown', await playHoldemHand([host, guest]), await host.text());
await guest.sees(/Hand over/);
check('chips are conserved ($2,000 between the two stacks) on both tabs',
  chipTotal(await host.text()) === 2000 && chipTotal(await guest.text()) === 2000,
  `${chipTotal(await host.text())} / ${chipTotal(await guest.text())}`);
await step('he-05', 'Showdown', 'Both tabs show the board, both hands, the winner and the same stacks.', [host, guest]);

await guest.front();
const samStack = Number((await bottom(guest)).match(/\$(\d+)/)?.[1]);
await guest.button('＋ Add funds').click();
await guest.page.getByLabel('Add funds amount in dollars').fill('640');
await guest.button(/^Add \$640$/).click();
check(`Sam's stack goes from $${samStack} to $${samStack + 640} on both tabs`,
  await guest.sees(new RegExp(`\\$${samStack + 640}`)) && await host.sees(new RegExp(`\\$${samStack + 640}`)), await host.text());
await step('he-06', 'Tab 2 tops up between hands', `Sam adds a typed $640; both tabs show $${samStack + 640}.`, [host, guest]);

await host.front();
await host.button('Next Hand').click();
check('the next hand is dealt on both tabs', await host.sees(/Pre-flop/) && await guest.sees(/Pre-flop/));
await guest.front();
await guest.cutOff();
await host.front();
check('tab 1 marks Sam as away', await host.sees(/Sam\W*AWAY/i, 30000), await host.text());
const finished = await playHoldemHand([host]);
check('the hand finishes without Sam (his seat is checked/folded for him)', finished, await host.text());
await step('he-07', 'Tab 2 drops mid-hand', 'Sam is marked AWAY, his seat acts by itself after a few seconds, and the hand still finishes.', [host, guest]);
check('with only one player present the host is told the table is waiting', await host.button('Waiting for players…').count() === 1, await host.text());
await guest.front();
await guest.restore();
check('tab 2 reconnects to the table', await guest.gone(/Reconnecting/, 30000) && await guest.sees(/Hand over · HE-/, 5000), await guest.text());
await host.front();
const deal = host.button('Next Hand');
check('the host can deal again', await deal.waitFor({ timeout: 15000 }).then(() => deal.isEnabled(), () => false), await host.text());
await deal.click();
check('and Sam is dealt back in', await guest.sees(/Pre-flop/) && (await bottom(guest)).includes('Sam'), await guest.text());
await step('he-08', 'Tab 2 comes back and is dealt into the next hand', 'Same seat, same stack.', [host, guest]);

await host.front();
await host.button('Back to lobby').click();
check('Hold\'em: tab 2 is told the host closed the table', await guest.sees(/The host closed the table/, 10000), await guest.text());
check('and tab 2\'s Fold / Call buttons are gone with it', await guest.button('Fold').count() === 0 && await guest.button(/^Call \$/).count() === 0, await guest.text());
await step('he-09', 'Hold\'em: the host leaves', 'Tab 2 is told the table closed, and the action buttons it had a moment ago are gone.', [host, guest]);
await guest.front();
await guest.button('Return to Lobby').click();
check('Hold\'em: tab 2 returns to the Hold\'em menu', await guest.sees(/Create Room/, 5000) && await guest.page.getByLabel('Room code').count() === 0, await guest.text());

check('no uncaught errors or console errors on tab 1', host.problems.length === 0, host.problems.slice(0, 4).join(' || '));
check('no uncaught errors or console errors on tab 2', guest.problems.length === 0, guest.problems.slice(0, 4).join(' || '));
steps.push({ id: 'end', title: 'Console', note: '', shots: [], checks: pendingChecks });

writeFileSync(`${OUT}/walkthrough.json`, JSON.stringify({ appUrl: process.env.E2E_APP_URL ? stack.appUrl : null, signaling: REAL_SIGNALING ? 'real' : 'local', signalingUrls, background, foreground, hostHidden, windowFile, bjCode, heCode, failures, steps }, null, 2));
const total = steps.reduce((n, s) => n + s.checks.length, 0);
console.log(`\n${total - failures}/${total} checks passed across ${steps.length - 1} steps`);
console.log(`storyboard: ${writeStoryboard(OUT)}`);
await browser.close().catch(() => {});
const chromeGone = new Promise((done) => chrome.once('exit', done));
chrome.kill();
await Promise.race([chromeGone, sleep(5000)]);
await stack.stop();
// Chrome may still be flushing its profile as it exits (more so with the service
// worker on). A leftover temp profile is not a failed walkthrough.
try { rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* left in tmp */ }
process.exit(failures ? 1 : 0);
