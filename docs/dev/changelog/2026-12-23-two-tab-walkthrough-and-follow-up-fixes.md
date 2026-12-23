---
title: Two-tab visual walkthrough of multiplayer; three fixes it turned up
date: 2026-12-23
author: metaphysicalcrab
related: [../runbooks/multiplayer-e2e.md, ../features/multiplayer-rooms.md, ../learnings/2026-12-23-playwright-keeps-background-tabs-awake.md, ../learnings/2026-12-23-mount-time-prefill-outlives-its-purpose.md, 2026-12-23-multiplayer-reliability-custom-amounts.md]
---

**Focus:** After the multiplayer work merged (PR #25): "do a visual walkthrough test of multiplayer with a couple browser tabs."

- **The walkthrough** (`npm run walkthrough`, new): one real, headed Chrome window, two tabs in one profile. Tab 1 hosts, tab 2 joins by link; Blackjack then Hold'em — typed bet, a hand, results, typed top-up, reload, connection drop and return, host tab left in the background, a second hand, host leaves; then Hold'em create/join, typed raise, showdown, top-up, mid-hand drop, return, host leaves. Each step is screenshotted with the acting tab in front and written to a single-file storyboard. 26 steps, 57 checks, all passing on the final build.
- **Real background tabs.** Playwright normally keeps every tab focused and visible, so the first pass proved nothing about a tab that is behind another. The walkthrough attaches to a Chrome it starts itself (`connectOverCDP`, `noDefaults`), and measures it: the tab behind reports `hidden` and gets 4 of 30 timer ticks in 3 seconds. The room held, and the hidden host tab still accepted bets, for 20 seconds in the background.
- **Fixed — stale join form.** A guest who had joined by link, or had reloaded mid-game, pressed "Return to Lobby" after the table closed and landed on the join form with the dead room code filled in. The link code and the saved session are now spent once used (BJ19).
- **Fixed — buttons that did nothing.** A guest whose link to the host was down (reconnecting, or the host had closed the table) still had Hit/Stand or Fold/Call on screen; taps went nowhere. A guest's action buttons now show only while connected; on their turn while reconnecting they see "Your turn — reconnecting…" (BJ20, HE5).
- **Fixed — results squeezing the table.** The blackjack round-over panel stacked one block per player, so with several players in a short window the hands shrank to a strip with the cards cut off. Results now sit side by side and wrap.
- **Validation:** `npm test` 403 passing; `npm run test:e2e` 26 scenarios (BJ19, BJ20, HE5 new — each shown failing on the old code first); walkthrough 57/57.
- **Still not validated:** the public PeerJS broker, the TURN relay and Safari/iOS — unchanged from the previous entry. Two tabs on one computer share a browser profile, so "Rebet" amounts and lifetime stats are shared between them; that is the browser, not the room.
