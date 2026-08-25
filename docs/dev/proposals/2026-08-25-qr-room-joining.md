---
title: QR code room joining
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [multiplayer, ux, qr]
author: metaphysicalcrab
related: [2026-08-25-multiplayer-hardening.md]
---

**Summary:** The host's room screen shows a QR code encoding a join URL (`https://<app>/?join=BJ-XXXX`); scanning it opens the app with the room code prefilled (name entry still required). Generated client-side with the zero-dependency `qrcode-generator` package, lazy-loaded with the multiplayer chunk so the offline core is untouched.

**Motivation:** Typing a room code on a friend's phone is the clunkiest step in multiplayer. Scan-to-join makes hosting feel effortless — and premium.

**Outcome:** Implemented 2026-08-25. `qrcode-generator` (lazy-loaded) renders a scan-to-join QR on host room screens for both blackjack and hold’em; `/?join=CODE` deep-links into the right game (prefix-routed) with the code prefilled. Verified live with a second browser session.
