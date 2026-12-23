// Turns a walkthrough run (walkthrough.json + screenshots) into one
// self-contained HTML storyboard: every step, both tabs side by side, and the
// checks that were made at that step.
//
//   node e2e/walkthrough-report.mjs <output-dir>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const TAB_LABELS = { tab1: 'Tab 1 · Alex (host)', tab2: 'Tab 2 · Sam' };
const GAME_TITLES = { bj: 'Blackjack', he: 'Hold\u2019em' };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function writeStoryboard(dir) {
  const run = JSON.parse(readFileSync(join(dir, 'walkthrough.json'), 'utf8'));
  const image = (file) => `data:image/jpeg;base64,${readFileSync(join(dir, file)).toString('base64')}`;
  const total = run.steps.reduce((n, s) => n + s.checks.length, 0);
  const passed = total - run.failures;

  const checkList = (checks) => (checks.length ? `<ul class="checks">${checks.map((c) => `
        <li class="${c.ok ? 'ok' : 'bad'}"><span class="mark">${c.ok ? '✓' : '✗'}</span><span>${esc(c.label)}${c.ok || !c.detail ? '' : `<br><code>${esc(c.detail)}</code>`}</span></li>`).join('')}
      </ul>` : '');

  let sections = '';
  let currentGame = null;
  let number = 0;
  for (const step of run.steps) {
    if (!step.shots.length) {
      sections += `<section class="step"><h3>${esc(step.title)}</h3>${checkList(step.checks)}</section>`;
      continue;
    }
    const game = step.id.slice(0, 2);
    if (game !== currentGame) {
      currentGame = game;
      sections += `<h2>${esc(GAME_TITLES[game] || game)}</h2>`;
    }
    number += 1;
    sections += `
    <section class="step" id="${esc(step.id)}">
      <h3><span class="num">${number}</span>${esc(step.title)}</h3>
      <p class="note">${esc(step.note)}</p>
      <div class="shots n${step.shots.length}">${step.shots.map((shot) => `
        <figure>
          <figcaption>${esc(TAB_LABELS[shot.tab] || shot.tab)}</figcaption>
          <img loading="lazy" alt="${esc(`${TAB_LABELS[shot.tab] || shot.tab}: ${step.title}`)}" src="${image(shot.file)}">
        </figure>`).join('')}
      </div>
      ${checkList(step.checks)}
    </section>`;
  }

  const bg = run.background;
  const fg = run.foreground;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Multiplayer walkthrough — two tabs</title>
<style>
  :root { color-scheme: light dark; --bg: #f6f5f1; --panel: #ffffff; --ink: #1c211e; --muted: #5d6a63; --line: #dcdcd4; --ok: #1d7a4a; --bad: #b3372f; --accent: #8a6d2c; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #0d1512; --panel: #142019; --ink: #ecebe4; --muted: #9aa8a0; --line: #26362d; --ok: #5ec08a; --bad: #f0857c; --accent: #d1b36a; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 1240px; margin: 0 auto; padding: 32px 20px 64px; }
  h1 { font-size: 26px; line-height: 1.2; margin: 0 0 6px; }
  h2 { font-size: 20px; margin: 44px 0 4px; padding-top: 20px; border-top: 1px solid var(--line); color: var(--accent); letter-spacing: 0.02em; }
  h3 { font-size: 16px; margin: 0 0 4px; display: flex; gap: 10px; align-items: baseline; }
  p { margin: 0 0 10px; }
  .lede { color: var(--muted); max-width: 78ch; }
  .verdict { display: inline-block; margin: 14px 0 18px; padding: 8px 14px; border-radius: 999px; font-weight: 650; border: 1px solid currentColor; color: var(${run.failures ? '--bad' : '--ok'}); }
  .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 12px; margin: 0 0 20px; padding: 0; list-style: none; }
  .facts li { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; }
  .facts b { display: block; margin-bottom: 2px; }
  .facts span { color: var(--muted); font-size: 14px; }
  .step { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 16px; margin: 16px 0; }
  .num { flex: none; min-width: 26px; height: 26px; border-radius: 999px; border: 1px solid var(--line); color: var(--muted); font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
  .note { color: var(--muted); max-width: 90ch; }
  .shots { display: grid; gap: 12px; align-items: start; }
  .shots.n2 { grid-template-columns: 1fr 1fr; }
  .shots.n1 { grid-template-columns: minmax(0, 720px); }
  @media (max-width: 760px) { .shots.n2 { grid-template-columns: 1fr; } }
  figure { margin: 0; }
  figcaption { font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); margin-bottom: 4px; }
  img { display: block; width: 100%; height: auto; border-radius: 8px; border: 1px solid var(--line); }
  .checks { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 3px; font-size: 14px; }
  .checks li { display: flex; gap: 8px; }
  .checks .mark { flex: none; font-weight: 700; }
  .checks .ok .mark { color: var(--ok); }
  .checks .bad { color: var(--bad); }
  code { font-size: 12px; word-break: break-word; }
  .window { max-width: 760px; margin: 8px 0 0; }
</style>
</head>
<body>
<main>
  <h1>Multiplayer walkthrough — two tabs in one browser</h1>
  <p class="lede">One Chrome window, two tabs: tab 1 hosts as Alex, tab 2 joins as Sam. Every step below was clicked through in ${run.appUrl ? `the live site, <b>${esc(run.appUrl)}</b>,` : 'the built app'} and photographed with the acting tab in front.</p>
  <div class="verdict">${passed} of ${total} checks passed · ${number} steps</div>
  <ul class="facts">
    <li><b>Real tabs, really in the background</b><span>The tab that is not in front reported visibility “${esc(bg?.visibility)}” and ran ${esc(bg?.ticksIn3s)} of 30 timer ticks in 3 s; the front tab ran ${esc(fg?.ticksIn3s)} of 30.</span></li>
    <li><b>Real WebRTC between the tabs</b><span>The game traffic is a genuine peer-to-peer data channel, the same code path two phones use.${run.signaling === 'real' ? ' Both tabs are on one computer, so that link never crosses the internet and never needs the relay.' : ''}</span></li>
    ${run.appUrl ? `<li><b>Pages from the deployment</b><span>Every page and script was loaded from ${esc(run.appUrl)}, not from a local build.</span></li>` : ''}
    ${run.signaling === 'real'
    ? `<li><b>The real signaling server</b><span>Room lookup went to the public PeerJS server the live site uses for every player (0.peerjs.com) — ${(run.signalingUrls || []).length} connections over the session, none rerouted. The service worker was left on.</span></li>`
    : `<li><b>Local signaling server</b><span>Room lookup went to a PeerJS server on this machine, standing in for the public PeerJS cloud.${run.appUrl ? ' That is the one part of the live site this run does not exercise.' : ''}</span></li>`}
    <li><b>Same browser profile</b><span>Both tabs share saved settings, as two tabs on one computer do. “Rebet” amounts and lifetime stats are per browser, so the two tabs share those.</span></li>
  </ul>
  ${run.windowFile ? `<figure class="window"><figcaption>The browser window, tab strip included (tab 1 in front)</figcaption><img alt="Chrome window with two Draw tabs" src="${image(run.windowFile)}"></figure>` : ''}
  ${sections}
</main>
</body>
</html>
`;
  const out = join(dir, 'walkthrough.html');
  writeFileSync(out, html);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node walkthrough-report.mjs <output-dir>'); process.exit(2); }
  console.log(writeStoryboard(dir));
}
