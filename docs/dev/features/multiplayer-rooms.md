---
title: Multiplayer rooms
updated: 2026-12-23
tags: [multiplayer, peerjs, webrtc, reconnect, system]
related: [../decisions/2026-12-23-token-seats-and-reconnect-protocol.md, ../decisions/2026-03-24-host-authoritative-state-sync.md, ../decisions/2026-03-24-peerjs-webrtc-multiplayer.md, ../runbooks/multiplayer-e2e.md]
---

## Purpose

The room layer under multi-device Blackjack and Hold'em: one player hosts, up to five join by code / QR / link, and the table survives the things phones actually do — app switches, screen locks, reloads, network changes.

## Key files

| File | Role |
|---|---|
| `src/game/room.js` | Pure rules: room codes, name sanitising, the seat roster (token → seat), message types, retry backoff. Unit-tested. |
| `src/hooks/useMultiplayer.js` | The PeerJS session: host/guest state machines, handshake, heartbeat, reconnection, session resume |
| `src/components/BlackjackGame.jsx`, `BlackjackLobby.jsx`, `HoldemGame.jsx` | Game-side wiring: seating from the roster, action validation, away-player handling, status UI |
| `e2e/harness.mjs`, `e2e/multiplayer.e2e.mjs` | End-to-end suite (see the runbook) |
| `e2e/walkthrough.mjs`, `e2e/walkthrough-report.mjs` | Two-tab visual walkthrough and its storyboard (see the runbook) |

## How it works

**Two links per player.** A WebSocket to the PeerJS broker (only for setting up connections) and a WebRTC data channel to the host (the game). They fail independently and are repaired independently.

**Seats.** Each tab has a secret token in `sessionStorage`. `JOIN {name, token}` → the host's roster returns the seat for that token or creates one (`p-xxxxxxxx`; the host is `host`) → `WELCOME {playerId, players, state}`. Everything in the games is keyed by that public player ID. Reconnecting or reloading with the same token gets the same seat and chips back.

**Messages.** Guest → host: `JOIN`, `PLAYER_ACTION`, `PONG`, `LEAVE`. Host → guest: `WELCOME`, `PLAYER_LIST`, `GAME_STATE`, `PING`, `KICKED`, `ROOM_CLOSED`, `ROOM_FULL`, `REPLACED`. Game state is still the full-state broadcast of DEC-004; a guest who connects late gets the latest state inside `WELCOME`.

**Liveness and recovery** (constants at the top of the hook):

| Situation | What happens |
|---|---|
| Host's broker socket drops (app switched) | Table unaffected; host re-registers the same code with backoff and on wake; lobby shows "new players can join again in a moment" |
| Guest hears nothing for 6s | "Reconnecting…" shown, channel kept. The guest's action buttons are hidden until the link is back ("Your turn — reconnecting…" if it is their turn), and whatever else is tappable — chips, insurance, add funds — is dimmed and `inert` |
| Guest hears nothing for 15s, or the channel closes | Redial with backoff (0.5–5s) for 90s, then "Try Again" |
| First join: room found but the dial goes nowhere | Redial for 20s before reporting it |
| Guest reloads the page | Room + name restored from `sessionStorage`; rejoins automatically into the same seat |
| Guest's link is silent/closed, or they left mid-hand (host view) | Seat is **away** (a dropped link keeps it 120s): skipped at the deal with chips remembered, auto-stood / auto-folded after 5s on their turn — each split hand gets its own clock — and insurance declined for them |
| Same seat opened in a second tab | New tab takes the seat; the old one is told `REPLACED` |
| Host removes a player | They get `KICKED` and don't auto-rejoin; if their link was down at the time, they're told on their device's next redial |
| Host leaves / closes the table | Guests get `ROOM_CLOSED` ("The host closed the table") — no retry offered, action buttons removed, the table that is left on screen dimmed and `inert`, and no "waiting for…" / "thinking" lines or turn clock; "Return to Lobby" opens the lobby menu (a join link or resumed session is spent once used) |
| A player is here but doesn't act (Blackjack) | 30s turn clock, shown to everyone in the room strip; then the host stands for them. At betting, once the host's own bet is in the host can "Deal without <name>" — whoever hasn't bet sits that hand out and is back, with their chips, at the next betting round |
| A player is here but doesn't act (Hold'em) | 45s turn clock, shown to everyone in the table bar; then the seat checks if it can, folds if it can't, and is marked **idle**: shown as away, and on the 5s clock from then on. Any tap that reaches the host — an action, a top-up, or "I'm back" on the notice the player gets — puts them back on the full clock |
| Host vanishes | Guests show "Reconnecting…" and can leave; the game does not continue without the host (DEC-004) |

**Hook API.** `useMultiplayer(gameTag)` → `{ isHost, inRoom, isConnecting, connectionStatus ('idle'|'connecting'|'connected'|'reconnecting'|'disconnected'), canRetry, signalingUp, roomCode, players [{id, name, isHost, connected}], error, gameState, myPlayerId, savedSession, createRoom, joinRoom, leaveRoom, retry, broadcastGameState, sendAction, setOnAction, kickPlayer }`.

**Turn clocks.** The host's clock is the only one that acts (`TURN_TIMEOUT_MS` in `BlackjackGame.jsx`, `TURN_LIMIT_MS` in `HoldemGame.jsx`; away seats use the 5s constants beside them). Guests run the same countdown from the moment they see the turn change, for display only — nothing about time crosses the wire, so a guest who reloads mid-turn sees their display start over while the host's keeps going. Countdowns are read off `Date.now()`, not counted tick by tick, because a background tab gets few ticks. Hold'em's idle list rides along with the broadcast table state (`idleIds`).

**Game rules that only exist in multiplayer.** Only the host deals. A late joiner watches the current hand and is dealt in on the next. Bets and top-ups from guests are validated by the host (phase, whole dollars, within stack / `MAX_ADD_FUNDS`). Blackjack insurance is each player's own answer; the offer closes when everyone has answered, immediately for away players, and after 20s for idle ones. Guests play with the host's table rules and never write the table's chips into their own solo bankroll or stats (stats count only their own seat).

## Extension points / gotchas

- A new multiplayer game needs: a `gameTag`, a host `setOnAction` handler, validation of every remote action **in the engine/reducer** against the state it is applied to (the handler only sees the last rendered state — so address the action by seat id and let the reducer find the seat, as `blackjackReducer` does with `seatId`), seating driven by `players` (connected flags), and a policy for away *and idle* players on their turn.
- A hidden desktop tab is throttled, not suspended: its timers may fire once a minute, which looks like a nap on every tick. The host only cycles its broker socket for a "nap" when the page is visible again, and only once per wake-up (the visibility event and the next late tick both report it). A hosting tab left in the background for 6.5 minutes stayed joinable throughout.
- There is no way to remove a player once the game has started (the × is in the room lobby only). An idle player costs the table one full clock, then 5s a turn; in Blackjack the host can simply deal without them.
- The dimmed (`inert`) parts of a guest's table are keyed on the link state, so they remount when it changes; that is what closes an amount dialog that was open at the time. State that should survive a reconnect must not live inside them.
- Small buttons that must stay small visually (the lobby's remove ×, "＋ Add funds") use the `.tap-target` class in `index.css`, which gives them a 44px hit area without changing their look.
- Host reload or host loss still ends the room. Resuming a hosted table would need the host's state persisted and guests redialling the same code — the pieces exist (stable code, tokens), the persistence doesn't.
- Hold'em broadcasts every hole card to every guest (and Blackjack the shoe) — fine among friends, not cheat-proof.
- NAT traversal depends on public services: Google STUN, the free Open Relay TURN relay, and the PeerJS cloud broker. None has an SLA; the e2e suite does not exercise them.
- Only Chromium is covered by the automated suite. Safari/iOS behaviour (the main reason the wake/visibility handling exists) needs a hands-on check.
