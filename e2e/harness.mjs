// End-to-end harness for multiplayer: real browsers, real WebRTC, and a local
// PeerJS signaling server standing in for the PeerJS cloud.
//
// The app under test is the production build, completely unmodified. Each
// "device" is an isolated browser context whose traffic to 0.peerjs.com is
// bridged to the local PeerServer here in the test process — which also lets
// a test cut a device's signaling socket on demand (what a phone does when
// its screen locks or the app is backgrounded).
import { createServer } from 'node:net';
import { PeerServer } from 'peer';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PEER_CLOUD_HTTP = /^https:\/\/0\.peerjs\.com/;
const PEER_CLOUD_WS = /^wss:\/\/0\.peerjs\.com/;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// E2E_APP_URL points the suite at a site that is already being served — a
// preview or production deployment — instead of the local build. The pages
// and scripts then come from that site. Signaling is still the local
// PeerServer, so this checks what the deployment serves, not the public
// broker or the TURN relay.
const REMOTE_APP_URL = process.env.E2E_APP_URL?.replace(/\/+$/, '') || null;

export async function startStack() {
  const peerPort = await freePort();
  // The callback receives the underlying http.Server once it's listening.
  const peerHttpServer = await new Promise((resolve) => {
    PeerServer({ port: peerPort, host: '127.0.0.1', path: '/' }, resolve);
  });

  let app = null;
  let appUrl = REMOTE_APP_URL;
  if (!appUrl) {
    const appPort = await freePort();
    app = await preview({ preview: { port: appPort, strictPort: true, host: '127.0.0.1' }, logLevel: 'silent' });
    appUrl = `http://127.0.0.1:${appPort}`;
  }

  const browser = await chromium.launch({
    args: [
      // CI containers have no mDNS responder, so let WebRTC use real host
      // candidates (and loopback) instead of obfuscated .local names.
      '--disable-features=WebRtcHideLocalIpsWithMdns',
      '--allow-loopback-in-peer-connection',
    ],
    // A remote site may only be reachable through the machine's proxy.
    ...(REMOTE_APP_URL && process.env.HTTPS_PROXY
      ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } }
      : {}),
  });

  return {
    appUrl,
    peerPort,
    browser,
    async stop() {
      await browser.close();
      if (app) await new Promise((resolve) => app.httpServer.close(resolve));
      peerHttpServer.closeAllConnections?.();
      await new Promise((resolve) => peerHttpServer.close(resolve));
    },
  };
}

// One player's device: an isolated context (own storage, own connections).
export async function newDevice(stack, name, contextOptions = {}) {
  const context = await stack.browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
    ...contextOptions, // e.g. { deviceScaleFactor: 2 } for screenshots meant to be looked at
  });
  const link = { blocked: false, sockets: new Set(), opened: 0 };
  const upstreamBase = `127.0.0.1:${stack.peerPort}`;

  await context.route(PEER_CLOUD_HTTP, async (route) => {
    if (link.blocked) return route.abort('internetdisconnected');
    const url = new URL(route.request().url());
    try {
      const res = await fetch(`http://${upstreamBase}${url.pathname}${url.search}`);
      await route.fulfill({
        status: res.status,
        headers: {
          'content-type': res.headers.get('content-type') || 'text/plain',
          'access-control-allow-origin': '*',
        },
        body: await res.text(),
      });
    } catch {
      await route.abort('failed').catch(() => {});
    }
  });

  await context.routeWebSocket(PEER_CLOUD_WS, (ws) => {
    if (link.blocked) { ws.close({ code: 1006 }); return; }
    link.opened += 1;
    const url = new URL(ws.url());
    const upstream = new WebSocket(`ws://${upstreamBase}${url.pathname}${url.search}`);
    const pending = [];
    const pair = { ws, upstream };
    link.sockets.add(pair);
    const closeBoth = () => {
      link.sockets.delete(pair);
      try { ws.close(); } catch { /* already closed */ }
      try { upstream.close(); } catch { /* already closed */ }
    };
    upstream.addEventListener('open', () => { pending.splice(0).forEach((m) => upstream.send(m)); });
    upstream.addEventListener('message', (e) => { try { ws.send(e.data); } catch { /* page gone */ } });
    upstream.addEventListener('close', closeBoth);
    upstream.addEventListener('error', closeBoth);
    ws.onMessage((m) => { if (upstream.readyState === 1) upstream.send(m); else pending.push(m); });
    ws.onClose(closeBoth);
  });

  // Track RTCPeerConnections so a test can sever the game link itself.
  await context.addInitScript(() => {
    if (window.__pcs) return;
    window.__pcs = [];
    const Native = window.RTCPeerConnection;
    window.RTCPeerConnection = function TrackedPeerConnection(...args) {
      const pc = new Native(...args);
      window.__pcs.push(pc);
      // breakNextLink(): the next connection that starts negotiating is dead
      // on arrival. Closing locally fires no events, so the dial just never
      // completes — like an offer lost on the way. (Keyed on negotiation
      // because PeerJS also makes throwaway connections to probe features.)
      const setLocalDescription = pc.setLocalDescription.bind(pc);
      pc.setLocalDescription = (...sdp) => {
        if (window.__breakNextLink) {
          window.__breakNextLink = false;
          setTimeout(() => pc.close(), 0);
        }
        return setLocalDescription(...sdp);
      };
      return pc;
    };
    window.RTCPeerConnection.prototype = Native.prototype;
    Object.assign(window.RTCPeerConnection, Native);
  });

  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`[${name}] uncaught: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`[${name}] console.error: ${m.text()}`);
  });

  const device = {
    name, context, page, problems,

    // `fixedRandom` pins Math.random to one value while the app boots, which
    // makes the shoe shuffled at startup a known permutation (see
    // stackedInsuranceShoe in the suite); real randomness is restored as soon
    // as the first screen is up.
    async open(game, { fixedRandom = null } = {}) {
      await page.addInitScript((g) => localStorage.setItem('card-app-mode', JSON.stringify(g)), game);
      if (fixedRandom !== null) {
        await page.addInitScript((value) => {
          const real = Math.random;
          Math.random = () => value;
          window.__restoreRandom = () => { Math.random = real; };
        }, fixedRandom);
      }
      await page.goto(stack.appUrl);
      if (fixedRandom !== null) {
        await page.getByRole('button').first().waitFor();
        await page.evaluate(() => window.__restoreRandom());
      }
    },

    // The signaling socket dies (screen lock / app switch). `block: true`
    // keeps it dead until restoreSignaling().
    dropSignaling({ block = false } = {}) {
      link.blocked = block;
      for (const { ws, upstream } of [...link.sockets]) {
        try { upstream.close(); } catch { /* already closed */ }
        try { ws.close({ code: 1006 }); } catch { /* already closed */ }
      }
    },
    restoreSignaling() { link.blocked = false; },
    // How many times this device has connected to the signaling server.
    signalingConnections() { return link.opened; },

    // What the page is told when its tab goes behind another, or comes back.
    // (Playwright itself keeps every tab focused and visible.)
    setHidden(hidden) {
      return page.evaluate((isHidden) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (isHidden ? 'hidden' : 'visible') });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    },
    // The page's clock jumps forward `ms`, as it does for a tab whose timers
    // were held back: the next tick finds far more time gone than it expected.
    nap(ms) {
      return page.evaluate((jump) => {
        if (!window.__napClock) {
          const realNow = Date.now.bind(Date);
          window.__napClock = { skew: 0 };
          Date.now = () => realNow() + window.__napClock.skew;
        }
        window.__napClock.skew += jump;
      }, ms);
    },

    // The WebRTC link itself dies (network change, NAT rebinding, ...).
    killGameLink() {
      return page.evaluate(() => {
        const open = (window.__pcs || []).filter((pc) => pc.connectionState !== 'closed');
        open.forEach((pc) => pc.close());
        return open.length;
      });
    },

    // The next WebRTC connection this device starts silently goes nowhere.
    breakNextLink() {
      return page.evaluate(() => { window.__breakNextLink = true; });
    },

    // WebRTC connection states, for failure diagnostics.
    linkStates() {
      return page.evaluate(() => (window.__pcs || []).map((pc) => (
        `${pc.connectionState}/ice:${pc.iceConnectionState}/sig:${pc.signalingState}`
      )).join(', ') || 'no peer connections');
    },

    // Fully offline until reconnect(): both links down and staying down.
    async goOffline() {
      device.dropSignaling({ block: true });
      await device.killGameLink();
    },
    comeOnline() {
      device.restoreSignaling();
      // What the browser does when the network returns.
      return page.evaluate(() => window.dispatchEvent(new Event('online')));
    },

    text() {
      return page.evaluate(() => document.body.innerText.replace(/\s*\n\s*/g, ' | '));
    },

    // Wait until the visible page text (newlines → " | ") matches.
    async sees(pattern, timeout = 10000) {
      try {
        await page.waitForFunction(
          ([source, flags]) => new RegExp(source, flags).test(document.body.innerText.replace(/\s*\n\s*/g, ' | ')),
          [pattern.source, pattern.flags],
          { timeout },
        );
        return true;
      } catch {
        return false;
      }
    },

    button(name, options = {}) {
      return page.getByRole('button', { name, exact: typeof name === 'string', ...options });
    },

    close() { return context.close(); },
  };
  return device;
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---- Tiny test runner ------------------------------------------------------

export function createRunner({ only = null } = {}) {
  const results = [];
  let current = null;

  return {
    async scenario(id, title, fn) {
      if (only && !only.includes(id)) return;
      current = { id, title, failures: [], checks: 0 };
      results.push(current);
      console.log(`\n${id}  ${title}`);
      const started = Date.now();
      try {
        await fn();
      } catch (error) {
        current.failures.push(`threw: ${String(error?.message || error).split('\n')[0]}`);
        console.log(`  FAIL  threw: ${String(error?.message || error).split('\n')[0]}`);
      }
      console.log(`        (${((Date.now() - started) / 1000).toFixed(1)}s)`);
    },

    check(condition, label, detail = '') {
      current.checks++;
      if (condition) {
        console.log(`  ok    ${label}`);
      } else {
        current.failures.push(label);
        console.log(`  FAIL  ${label}${detail ? `\n        ${String(detail).slice(0, 400)}` : ''}`);
      }
      return Boolean(condition);
    },

    summarize() {
      const failed = results.filter((r) => r.failures.length > 0);
      const checks = results.reduce((sum, r) => sum + r.checks, 0);
      console.log(`\n${'='.repeat(64)}`);
      for (const r of results) {
        console.log(`${r.failures.length ? 'FAIL' : 'PASS'}  ${r.id}  ${r.title}`);
        for (const f of r.failures) console.log(`        - ${f}`);
      }
      console.log(`${'='.repeat(64)}`);
      console.log(`${results.length - failed.length}/${results.length} scenarios passed (${checks} checks)`);
      return failed.length === 0;
    },
  };
}
