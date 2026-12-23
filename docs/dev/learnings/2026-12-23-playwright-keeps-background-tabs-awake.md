---
title: Playwright keeps every tab focused and visible — background-tab behaviour goes untested
date: 2026-12-23
severity: medium
tags: [testing, e2e, playwright, multiplayer, background-tabs]
author: metaphysicalcrab
related: [2026-12-23-testing-webrtc-in-headless-containers.md, ../runbooks/multiplayer-e2e.md]
---

**What happened:** A "two tabs in one browser" walkthrough passed while proving nothing about the tab that was behind the other one. Measured from inside the page, the back tab reported `document.visibilityState === 'visible'` and ran a 100 ms interval at full speed. A person's back tab is `hidden` and its timers are throttled to about one a second — exactly the condition a heartbeat-driven room has to survive.

**Root cause:** Playwright sends `Emulation.setFocusEmulationEnabled` to every page it creates, and launches Chromium with background throttling switched off. Removing the launch flags is not enough, and turning focus emulation off from a second CDP session does not restore real visibility. Headed versus headless makes no difference.

**Fix:** Start Chrome yourself (`--remote-debugging-port`, own `--user-data-dir`) and attach with `chromium.connectOverCDP(url, { noDefaults: true })`, using the browser's default context. Then tabs are real: the back tab measures `hidden` with ~4 of 30 ticks in 3 s. `e2e/walkthrough.mjs` does this and asserts the measurement, so the claim can't quietly stop being true.

**Consequences of real tabs, for anyone writing steps:**
- Bring a tab to the front before clicking in it or screenshotting it. Clicks wait on animation frames, which never arrive in a hidden tab.
- Poll with timers (`waitForFunction(..., { polling: 200 })`), not the default animation-frame polling.
- The default context can't block service workers; remove `Navigator.prototype.serviceWorker` in an init script instead, or the signaling bridge won't see the requests.
- Register one persistent `dialog` handler per page. A `page.once('dialog')` for a confirm that doesn't appear stays armed and double-handles the next dialog.

**Prevention:** The scenario suite (`multiplayer.e2e.mjs`) still uses ordinary Playwright contexts and so never backgrounds a tab. After changes to heartbeats, timers or reconnect logic, run `npm run walkthrough` as well.
