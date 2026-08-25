---
title: Wire up multiplayer state sync & polish
date: 2026-03-24
author: metaphysicalcrab
related: [../decisions/2026-03-24-host-authoritative-state-sync.md]
---

**Focus:** Connect existing multiplayer infrastructure to game state, add animations and reconnection

- Wired host-authoritative multiplayer: host broadcasts game state on every phase change, guests render from synced state
- Added SYNC_STATE reducer action for guests to receive full state from host
- Added action routing: guests send actions to host via PeerJS, host dispatches and re-broadcasts
- Updated player identity system with peer IDs for multiplayer turn management
- Added multiplayer betting UI: all players place bets independently, host controls deal
- Added connection status bar (room code, player count, green/red indicator)
- Added 30-second turn timeout with countdown for multiplayer (auto-stand on timeout)
- Added card deal animation (slide-in with stagger) and dealer hole card flip animation
- Added guest reconnection with exponential backoff (3 attempts: 1s, 2s, 4s)
- Added "Waiting for..." indicators throughout multiplayer flow (lobby, betting, turns, results)
- Decisions made: DEC-004 (host-authoritative state sync pattern)
