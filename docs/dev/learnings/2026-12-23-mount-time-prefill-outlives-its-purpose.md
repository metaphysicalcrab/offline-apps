---
title: A "start here" value captured once keeps steering the screen every time it remounts
date: 2026-12-23
severity: low
tags: [react, state, multiplayer, lobby, deep-link]
author: metaphysicalcrab
related: [../features/multiplayer-rooms.md]
---

**What happened:** After the host closed a table, a guest pressed "Return to Lobby" and got the join form with the dead room code filled in, instead of the lobby menu. It only happened to guests who had arrived by `/?join=CODE` link or had reloaded mid-game — which is why the earlier "host closes the table" scenario (typed code, no reload) never saw it.

**Root cause:** Two values meant "open the lobby on the join form": the join-link code (read once in `App.jsx`) and the saved session (`useState(() => readSavedSession())` in `useMultiplayer`). Both were captured once per page load and never cleared. `BlackjackLobby` reads them in its own `useState` initialisers, and the lobby remounts every time the player comes back from a table — so each return replayed the original entry.

**Fix:** Both are now spent when used: `useMultiplayer` forgets the saved session whenever that session ends (leave, kicked, closed, gave up), and `BlackjackGame` drops the link code the first time the player leaves the lobby. BJ19 covers link and reload, plus a round of solo play in between.

**Prevention:** When a value exists to steer a *first* render, ask what clears it — especially if the component that reads it can mount more than once. Test the return trip, not just the arrival.
