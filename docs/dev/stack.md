# Stack — Draw

> Singleton, current-state. Update when dependencies are added, removed, or upgraded.
> Last updated: 2026-12-24

## Runtime & language

| Component | Version | Notes |
|---|---|---|
| JavaScript | ES2020+ | Plain JS + JSX via Vite; no TypeScript |
| Node.js | — | Build-time only (Vite); check local version |

## Core dependencies

| Dependency | Version | Why it's here |
|---|---|---|
| react | ^18.3.1 | UI framework |
| react-dom | ^18.3.1 | React DOM renderer |
| peerjs | ^1.5.5 | WebRTC multiplayer (lazy-loaded via dynamic import) |
| qrcode-generator | ^2.0.4 | Scan-to-join room QR codes (lazy-loaded with multiplayer) |

## Dev dependencies

| Dependency | Version | Why it's here |
|---|---|---|
| vite | ^6.0.0 | Build tool & dev server |
| @vitejs/plugin-react | ^4.3.4 | React support for Vite |
| vite-plugin-pwa | ^0.21.1 | PWA/service worker generation (Workbox) |
| vitest | ^4.1.11 | Unit tests for `src/game/` engines, the blackjack reducer and the two mahjong hooks' pacing rules (`npm test`) |
| playwright | ^1.63.0 | Drives real Chromium contexts for the multiplayer e2e suite (`npm run test:e2e`) and the two mahjong browser runs (`npm run test:e2e:mahjong`, `npm run test:e2e:american-mahjong`) |
| peer | ^1.0.2 | Local PeerJS signaling server for the e2e suite (stands in for PeerJS Cloud) |
| sharp | ^0.33.5 | Icon generation script (`scripts/generate-icons.js`) |

## External services

| Service | Purpose | Auth | Docs |
|---|---|---|---|
| PeerJS Cloud | WebRTC signaling for multiplayer room connections | None (public) | peerjs.com |
| Open Relay (metered.ca) | Free TURN relay for strict-NAT WebRTC connections (80/443) | Static public credentials | openrelayproject.org |
| Google STUN | Public IP discovery for WebRTC | None (public) | — |
| Vercel | Static hosting | — | vercel.com |

## Version constraints & upgrade log

| Date | Change | Notes |
|---|---|---|
