---
title: Run the multiplayer end-to-end suite
updated: 2026-12-23
tags: [testing, e2e, multiplayer]
related: [../decisions/2026-12-23-multiplayer-e2e-local-peerserver.md, ../learnings/2026-12-23-testing-webrtc-in-headless-containers.md, ../learnings/2026-12-23-playwright-keeps-background-tabs-awake.md, ../learnings/2026-12-23-a-wake-up-arrives-as-more-than-one-signal.md, ../features/multiplayer-rooms.md]
---

## When to use

Before merging anything that touches `src/hooks/useMultiplayer.js`, `src/game/room.js`, or the multiplayer wiring in `BlackjackGame.jsx` / `BlackjackLobby.jsx` / `HoldemGame.jsx`.

## Prerequisites

- `npm install`
- A Chromium for Playwright: `npx playwright install chromium` (once per machine).
- No internet needed. Nothing else may be required to listen on fixed ports — the suite picks free ones.

## Steps

1. **Everything:** `npm run test:e2e` — builds, then runs all scenarios (~6 minutes; several wait out real timeouts, the longest being the 45s Hold'em turn limit). Exit code 0 means every scenario passed.
2. **A subset** (uses the existing `dist/`, so `npm run build` first if the source changed): `node e2e/multiplayer.e2e.mjs BJ2 BJ7 HE2`
3. Read the summary at the end: one `PASS`/`FAIL` line per scenario, failed checks listed underneath, with the page text (and WebRTC link states for join failures) captured at the moment of failure.
4. **Against a deployment** (after a merge, to check what the site is actually serving): `E2E_APP_URL=https://offline-apps.vercel.app node e2e/multiplayer.e2e.mjs`. The pages and scripts are then loaded from that site (through `HTTPS_PROXY` if one is set); the first line of output names the app under test. Signaling is still the local PeerServer — see Limits.

## What the scenarios cover

| ID | Covers |
|---|---|
| BJ1 | Three devices, two full rounds, bets/balances/stats in sync |
| BJ2 | Host's broker socket drops — new players can still join |
| BJ3 | Late join at betting and mid-hand |
| BJ4 | Guest reload keeps seat and chips |
| BJ5 | Wrong / malformed / sloppy room codes |
| BJ6 | Guest's game link dies and heals |
| BJ7 | Guest fully offline, table continues, guest returns with chips |
| BJ8 | Away player's turn is auto-stood |
| BJ9 / BJ10 | Host closes the table / host vanishes |
| BJ11 | Host removes a player |
| BJ12 | Typed custom bets and top-ups |
| BJ13 | Same seat opened in a second tab |
| BJ14 / BJ15 | Per-player insurance; away and idle players can't stall it |
| BJ16 | A dead first dial is retried |
| BJ17 | Typing an amount while the table syncs underneath |
| BJ18 | A player removed while disconnected is told on reconnect |
| BJ19 | After the table closes, guests who joined by link or reloaded land on the lobby menu, not a stale join form |
| BJ20 / HE5 | A guest who can't reach the host (reconnecting, or table closed) has no action buttons |
| BJ21 | The host can deal without a player who is here but hasn't bet; that player sits the hand out and is back next round |
| BJ22 | Guests see the turn clock, in step with the host's, down to the auto-stand; offline or closed, a guest's remaining controls are out of reach |
| BJ23 | A hosting tab in the background keeps its broker link and stays joinable; back in front, the link is refreshed once |
| LINK | `/?join=CODE` link and QR for both games |
| HE1–HE4 | Hold'em: full hands with chip conservation, dropped player folded and restored, late joiner, custom raise, top-up, heads-up drop and return |
| HE6 | Hold'em turn limit: an idle player is timed out, goes on the short clock, and comes back with "I'm back"; nothing stale is left on screen when the table closes |

## The two-tab visual walkthrough

`npm run walkthrough` plays one scripted session — Blackjack, then Hold'em — in a single real Chrome window with two tabs, and writes `e2e/walkthrough-output/walkthrough.html`: a storyboard with both tabs side by side at every step and the checks made there. Use it when you want to *see* a change, and after touching heartbeats, timers or reconnect logic: it is the only run where the tab behind is a genuine background tab (hidden, timers throttled), and it asserts that it is.

- It opens a browser window, so it needs a display. On a server: `xvfb-run -a --server-args="-screen 0 2600x1900x24" npm run walkthrough`.
- `node e2e/walkthrough.mjs [out-dir]` reuses the existing `dist/`.
- `E2E_APP_URL=https://offline-apps.vercel.app node e2e/walkthrough.mjs [out-dir]` walks through a deployed site instead; the storyboard says so at the top and the window screenshot shows the address. Signaling is still local (see Limits).
- The window screenshot at the top of the storyboard needs ImageMagick's `import`; without it that one picture is skipped.

## Adding a scenario

Use the helpers in `e2e/multiplayer.e2e.mjs` (`gather`, `startBlackjack`, `playOutBlackjackHand`, `dealUntilGuestTurn`, `balancesIn`, `playOutHoldemHand`, `untilHoldemTurn`) and the device methods in `e2e/harness.mjs` (`sees`, `button`, `dropSignaling`, `killGameLink`, `goOffline`, `comeOnline`, `breakNextLink`, and for background-tab behaviour `setHidden`, `nap`, `signalingConnections`). Assert on what a player can see. End with `noProblems(...)` and `closeAll(...)`.

## If it fails

- **One scenario, once:** re-run just that ID. A join that fails with link states in the message is worth reading before retrying — it says whether ICE or signaling stalled.
- **Everything times out at "ROOM CODE":** the build is missing or stale (`npm run build`), or Chromium isn't installed.
- **`EAFNOSUPPORT` / ICE never connects in a container:** see the testing learning linked above.

## Limits

Chromium only, loopback only. The scenario suite keeps every tab awake ([why](../learnings/2026-12-23-playwright-keeps-background-tabs-awake.md)); BJ23 *tells* a page it is hidden and jumps its clock, which exercises the app's own handling but not the browser's throttling, and only the walkthrough backgrounds a tab for real. Neither proves the public PeerJS broker or the TURN relay are up, and neither covers Safari. That holds for a run against a deployment too: `E2E_APP_URL` changes where the app's files come from, not where the players' connections go — every device is still a Chromium on this machine, signaling through the local PeerServer over loopback. After changes to the connection code, also do one real two-phone game (one on Wi-Fi, one on cellular).
