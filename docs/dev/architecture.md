# Architecture — Draw

> Singleton, current-state. Update when components, boundaries, or data flow change.
> Last updated: 2026-08-25

## System overview

Draw is an offline-first PWA of card games built on React 18 + Vite 6. One deck-drawing core powers four modes — Free Draw, King's Cup, High-Low, and a full casino Blackjack (solo with NPCs, or multi-device multiplayer over PeerJS WebRTC). There is no backend: state lives in memory and localStorage, hosting is static (Vercel), and the service worker (vite-plugin-pwa/Workbox) makes everything but multiplayer signaling work offline.

## Components

Three strict layers:

| Layer | Location | Rule |
|---|---|---|
| Pure game logic | `src/game/` | No React imports; plain functions over plain data |
| Stateful hooks | `src/hooks/` | Own all state, timers, connections, persistence |
| Components | `src/components/` + `App.jsx` | Mostly render logic; receive state/actions via props |

### Features (user-facing)

| Name | One-liner | Key files |
|---|---|---|
| Blackjack | Casino blackjack with full rules (6-deck shoe, split/double/insurance/surrender, dealer peek, double-for-less), practice tools, multiplayer, and NPC players | `src/components/Blackjack*.jsx`, `src/hooks/useBlackjack.js`, `src/game/blackjack.js` |
| Free Draw | Basic deck drawing for any card game | `src/hooks/useDeck.js`, `DeckControls.jsx` |
| King's Cup | Drinking game with customizable rules per card rank | `src/game/kingsCupRules.js`, `KingsCupOverlay.jsx`, `RulesEditor.jsx` |
| High-Low | Guess if next card is higher or lower, track streaks | `HighLowControls.jsx` |

### Systems (engine infrastructure)

| Name | One-liner | Key files |
|---|---|---|
| Deck system | Card creation, shuffling, shoe management | `src/game/deck.js`, `src/game/blackjack.js` |
| Multiplayer | PeerJS WebRTC peer-to-peer connections, host-authoritative sync | `src/hooks/useMultiplayer.js` |
| Strategy engine | Basic strategy lookup and Hi-Lo card counting | `src/game/blackjackStrategy.js` |
| NPC player system | AI-controlled players for solo blackjack (betting, decisions, timing) | `src/game/npcPlayer.js` |

### Utilities (cross-cutting)

| Name | One-liner | Key files |
|---|---|---|
| useLocalStorage | Generic localStorage persistence hook | `src/hooks/useLocalStorage.js` |
| useAudio | Web Audio API sound effects | `src/hooks/useAudio.js` |
| useHaptics | Vibration feedback patterns (self-guarded on setting + support) | `src/hooks/useHaptics.js` |
| Theme system | Dark/light via CSS custom properties (`data-theme` on `<html>`); inline styles read `var(...)` from one shared theme object | `src/index.css` (tokens), `src/hooks/useTheme.js`, `src/styles/themes.js` |

## Data flow

- **Single-player:** components dispatch → hook reducers (`useBlackjack` is a `useReducer` state machine: betting → dealing → insurance → player turn → dealer turn → resolve) → re-render. Stats/settings persist through `useLocalStorage`.
- **Multiplayer (host-authoritative, see [DEC-004](decisions/2026-03-24-host-authoritative-state-sync.md)):** guests send actions to the host over PeerJS; the host dispatches into its reducer and broadcasts the full resulting state via `SYNC_STATE`; guests replace local state wholesale. Long-lived PeerJS callbacks read current state via refs, not closures.

## Integration points

| Service | Purpose | Notes |
|---|---|---|
| PeerJS Cloud | WebRTC signaling for room codes | Public, no auth; explicit STUN config + 8s connect timeout; `peerjs` is lazy-loaded so the offline core never depends on it |
| Vercel | Static hosting | No server code |

## Constraints & known debt

- No test framework is set up — game engines in `src/game/` are pure and testable, but nothing exercises them automatically.
- Host disconnect ends a multiplayer game for everyone (accepted in DEC-004).
- `SYNC_STATE` payloads include the full ~300-card shoe (accepted in DEC-004; simplifies protocol).
- All colors come from CSS custom properties in `src/index.css` (see [decision: Card Room design system](decisions/2026-08-25-card-room-design-system.md)); responsive layout lives in utility classes there — inline styles must not set properties those classes control.
- Multiplayer insurance is still a single shared decision point: the first player to decide resolves the peek for the table (each player's chips are only staked by their own choice).
