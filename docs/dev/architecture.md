# Architecture — Draw

> Singleton, current-state. Update when components, boundaries, or data flow change.
> Last updated: 2026-12-24

## System overview

Draw is an offline-first PWA of card and tile games built on React 18 + Vite 6. A game registry (`src/games.js`) powers ten modes in three groups — Party (Free Draw, King's Cup, High-Low, Ride the Bus), Casino (Blackjack, Video Poker, Baccarat, Texas Hold'em) and Tiles (Riichi Mahjong, American Mah Jongg) — with multi-device multiplayer over PeerJS WebRTC for Blackjack and Hold'em. There is no backend: state lives in memory and localStorage, hosting is static (Vercel), and the service worker (vite-plugin-pwa/Workbox) makes everything but multiplayer signaling work offline. The pure engines in `src/game/` are covered by a Vitest suite (`npm test`); multiplayer is covered end to end by a browser suite (`npm run test:e2e`), and each mahjong table by its own (`npm run test:e2e:mahjong`, `npm run test:e2e:american-mahjong`).

## Components

Three strict layers:

| Layer | Location | Rule |
|---|---|---|
| Pure game logic | `src/game/` | No React imports; plain functions over plain data |
| Stateful hooks | `src/hooks/` | Own all state, timers, connections, persistence |
| Components | `src/components/` + `App.jsx` | Mostly render logic; receive state/actions via props |

### Features (user-facing)

| Name | One-liner | Key files / docs |
|---|---|---|
| Blackjack | Full casino rules (configurable table rules incl. S17/H17), advisor, multiplayer, NPCs | `src/components/Blackjack*.jsx`, `src/hooks/useBlackjack.js`, `src/game/blackjack.js` |
| Blackjack practice | Strategy drills, counting trainer, table rules, stats dashboard | [features/blackjack-practice.md](features/blackjack-practice.md) |
| Free Draw | Basic deck drawing for any card game | `src/hooks/useDeck.js`, `DeckControls.jsx` |
| King's Cup | Drinking game with customizable rules per card rank | `src/game/kingsCupRules.js`, `KingsCupOverlay.jsx`, `RulesEditor.jsx` |
| High-Low | Guess if next card is higher or lower, track streaks | `HighLowControls.jsx` |
| Ride the Bus | Four-call party game with sip bookkeeping | [features/ride-the-bus.md](features/ride-the-bus.md) |
| Video Poker | 9/6 Jacks or Better with persistent credits | [features/video-poker.md](features/video-poker.md) |
| Baccarat | Punto banco with the full tableau and road strip | [features/baccarat.md](features/baccarat.md) |
| Texas Hold'em | No-limit poker vs NPCs or multi-device rooms | [features/texas-holdem.md](features/texas-holdem.md) |
| Riichi Mahjong | Four-player Japanese mahjong against three computer players, full yaku and scoring | [features/riichi-mahjong.md](features/riichi-mahjong.md) |
| American Mah Jongg | Jokers, flowers, the Charleston and a card of hands, against three computer players | [features/american-mah-jongg.md](features/american-mah-jongg.md) |

### Systems (engine infrastructure)

| Name | One-liner | Key files / docs |
|---|---|---|
| Game registry & picker | One registry drives the header switcher, picker, and routing | [features/game-registry.md](features/game-registry.md) |
| Deck system | Card creation, shuffling, shoe management | `src/game/deck.js`, `src/game/blackjack.js` |
| Multiplayer rooms | PeerJS WebRTC (STUN + Open Relay TURN), host-authoritative sync, token-keyed seats that survive reconnects/reloads, heartbeats, per-game room tags, QR/deep-link join | [features/multiplayer-rooms.md](features/multiplayer-rooms.md) — `src/hooks/useMultiplayer.js`, `src/game/room.js` |
| Typed amounts | Shared "type an amount" dialog for bets, bet sizing and adding funds | [features/custom-amounts.md](features/custom-amounts.md) — `src/components/AmountDialog.jsx`, `src/game/amounts.js` |
| Blackjack strategy engine | Rule-aware basic strategy (S17 base + H17 overlay) and Hi-Lo counting | `src/game/blackjackStrategy.js` |
| Poker evaluator | Shared 5/7-card hand ranking for Video Poker and Hold'em | [features/poker-evaluator.md](features/poker-evaluator.md) |
| NPC players | Blackjack NPCs (`npcPlayer.js`), Hold'em personalities (`holdemNpc.js`) and mahjong opponents (`mahjongAi.js`, `americanMahjongAi.js`) | `src/game/npcPlayer.js`, `src/game/holdemNpc.js`, `src/game/mahjongAi.js`, `src/game/americanMahjongAi.js` |
| Mahjong engine | Tiles, hand shapes and shanten, yaku and fu, payments, turn flow, game settlement — eight pure modules | [features/riichi-mahjong.md](features/riichi-mahjong.md) — `src/game/mahjong*.js` |
| American Mah Jongg engine | Tiles, the card of hands and its variants, matching, the Charleston and turn flow, payments — six pure modules | [features/american-mah-jongg.md](features/american-mah-jongg.md) — `src/game/americanMahjong*.js` |

### Utilities (cross-cutting)

| Name | One-liner | Key files |
|---|---|---|
| useLocalStorage | Generic localStorage persistence hook | `src/hooks/useLocalStorage.js` |
| useAudio | Web Audio API sound effects | `src/hooks/useAudio.js` |
| useHaptics | Vibration feedback patterns (self-guarded on setting + support) | `src/hooks/useHaptics.js` |
| Theme system | Dark/light via CSS custom properties (`data-theme` on `<html>`); inline styles read `var(...)` from one shared theme object | `src/index.css` (tokens), `src/hooks/useTheme.js`, `src/styles/themes.js` |

## Data flow

- **Single-player:** components dispatch → hook reducers (`useBlackjack` is a `useReducer` state machine: betting → dealing → insurance → player turn → dealer turn → resolve) → re-render. Stats/settings persist through `useLocalStorage`.
- **Mahjong (both games):** one JSON-serialisable game object each; `useMahjong` / `useAmericanMahjong` applies the person's actions and, on a timer, the computer players' (`applyAction` in `src/game/mahjong.js` / `americanMahjong.js`), and writes the whole game to localStorage after every action so it can be resumed.
- **Multiplayer (host-authoritative, see [DEC-004](decisions/2026-03-24-host-authoritative-state-sync.md)):** guests send actions to the host over PeerJS; the host dispatches into its reducer and broadcasts the full resulting state via `SYNC_STATE`; guests replace local state wholesale. Long-lived PeerJS callbacks read current state via refs, not closures. Underneath, the room layer ([DEC: token seats + reconnect protocol](decisions/2026-12-23-token-seats-and-reconnect-protocol.md)) gives every player a stable ID, detects dead links with heartbeats, and rebuilds the broker socket and the game channel independently; players whose link is down are *away* — sat out and auto-acted for, not removed.

## Integration points

| Service | Purpose | Notes |
|---|---|---|
| PeerJS Cloud | WebRTC signaling for room codes | Public, no auth, no SLA; 12s timeouts, automatic re-registration when the socket drops; `peerjs` is lazy-loaded so the offline core never depends on it |
| Google STUN / Open Relay TURN | NAT traversal for the game channel | Public; TURN uses Open Relay's shared static credentials |
| Vercel | Static hosting | No server code |

## Constraints & known debt

- Vitest covers every `src/game/` engine plus the blackjack reducer and the two mahjong hooks' pacing rules (743 tests, `npm test`). Components and the multiplayer hook have no unit tests; multiplayer is validated by the Playwright suite in `e2e/` (30 scenarios, `npm run test:e2e`, Chromium + local PeerServer; `npm run walkthrough` is the two-tab visual pass — see the [runbook](runbooks/multiplayer-e2e.md)), and the two mahjong tables by `npm run test:e2e:mahjong` and `npm run test:e2e:american-mahjong` ([runbook](runbooks/mahjong-checks.md)). None of the browser runs is in CI.
- Both mahjong games are solo only: the state holds all four hands and the wall, so the full-state broadcast used for Blackjack and Hold'em cannot be reused as it is ([proposal](proposals/2026-12-24-mahjong-multi-device-rooms.md)).
- Losing the host (closed tab, reload, dead device) ends a multiplayer game for everyone (accepted in DEC-004). A host whose *connection* blips keeps the room, and guests reconnect to their seats.
- `SYNC_STATE` payloads include the full ~300-card shoe (accepted in DEC-004; simplifies protocol).
- All colors come from CSS custom properties in `src/index.css` (see [decision: Card Room design system](decisions/2026-08-25-card-room-design-system.md)); responsive layout lives in utility classes there — inline styles must not set properties those classes control.
- Multiplayer broadcasts are not cheat-proof: every guest receives the blackjack shoe and all Hold'em hole cards.
- The automated multiplayer suite never touches the public broker/TURN services or Safari; those need a hands-on check after connection-code changes.
