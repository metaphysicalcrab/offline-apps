# Stack — Draw

> Singleton, current-state. Update when dependencies are added, removed, or upgraded.
> Last updated: 2026-08-25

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

## Dev dependencies

| Dependency | Version | Why it's here |
|---|---|---|
| vite | ^6.0.0 | Build tool & dev server |
| @vitejs/plugin-react | ^4.3.4 | React support for Vite |
| vite-plugin-pwa | ^0.21.1 | PWA/service worker generation (Workbox) |
| sharp | ^0.33.5 | Icon generation script (`scripts/generate-icons.js`) |

## External services

| Service | Purpose | Auth | Docs |
|---|---|---|---|
| PeerJS Cloud | WebRTC signaling for multiplayer room connections | None (public) | peerjs.com |
| Vercel | Static hosting | — | vercel.com |

## Version constraints & upgrade log

| Date | Change | Notes |
|---|---|---|
