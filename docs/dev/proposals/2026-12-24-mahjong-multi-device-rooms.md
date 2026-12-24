---
title: Mahjong with friends — multi-device rooms
date: 2026-12-24
status: draft
tags: [mahjong, multiplayer, game-mode]
author: metaphysicalcrab
related: [../features/riichi-mahjong.md, ../features/multiplayer-rooms.md, ../decisions/2026-03-24-host-authoritative-state-sync.md, ../decisions/2026-12-23-token-seats-and-reconnect-protocol.md]
---

**Summary:** Let two to four people play the same mahjong game from their own devices, with computer players filling empty seats, using the room layer Blackjack and Hold'em already share (`useMultiplayer`, room codes, QR join, token-keyed seats).

**Motivation:** Mahjong is a four-player game; the first version is one person against three computer players. The engine is already seat-agnostic — `applyAction(state, seat, action)` and `getLegalActions(state, seat)` take any seat, state is plain JSON, and `players[].isNPC` decides who is driven by `chooseMahjongAction`.

**What it would take:**
- **Hidden information.** The existing pattern broadcasts full state to every guest (accepted for the blackjack shoe and Hold'em hole cards). For mahjong that would put all four hands and the whole wall on every device. The host should send each guest a *view*: their own hand, everyone's discards and melds, the dora indicators, wall count, and their own legal actions. That is a new function (`viewFor(state, seat)`) and a per-guest send instead of a broadcast.
- **The table from any seat.** `MahjongTable` assumes the viewer is seat 0 (`HUMAN_SEAT`); `tablePosition(seat, viewer)` already takes the viewer, so this is threading a prop through.
- **Claim windows over a network.** Today the computer players wait for the one person to answer. With several people, every window needs a clock everyone can see, and an away player must auto-pass — the same turn-clock work Hold'em went through.
- **Seats.** Join before the first deal; a player who drops is played for (pass on every claim, discard the drawn tile) rather than removed, and takes the seat back on reconnecting.
- **Checks.** Scenarios in the multiplayer e2e suite: join, a claim contested by two devices, a drop mid-hand, a reload.

**Open points:** Whether to keep host-authoritative play given that the host device necessarily holds everyone's tiles (fine among friends; the same trade-off as DEC-004). Whether three-player mahjong (sanma) is wanted — it is a different rule set, not a smaller table.
