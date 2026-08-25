---
title: Blackjack lobby pattern for mode entry
date: 2026-03-24
status: accepted
tags: [blackjack, navigation, ui]
author: metaphysicalcrab
id: DEC-003
related: []
---

**Context:** Blackjack has multiplayer and solo modes needing a pre-game entry point, unlike other modes which start immediately.

**Decision:** BlackjackGame renders a lobby (BlackjackLobby) first, where players choose solo/create/join. After selection, the lobby hides and the game table renders.

**Consequences:** Blackjack has its own navigation flow within the game mode. Future multiplayer modes can reuse this pattern.
