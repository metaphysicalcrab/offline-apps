---
title: Typed custom amounts (bets, bet sizing, adding funds)
updated: 2026-12-23
tags: [ui, betting, bankroll, blackjack, holdem, baccarat]
related: [../decisions/2026-08-25-card-room-design-system.md, multiplayer-rooms.md]
---

## Purpose

Type any amount instead of building it out of chips: the bet in Blackjack, the raise size in Hold'em, the chip value in Baccarat, and how much to add when topping up a stack.

## Key files

| File | Role |
|---|---|
| `src/game/amounts.js` | Pure rules: `parseAmountInput`, `describeAmountProblem`, `isValidAmount`, `betPresets`, `ADD_FUNDS_PRESETS`, `MAX_ADD_FUNDS` (unit-tested) |
| `src/components/AmountDialog.jsx` | The shared dialog: `$` field, quick-pick pills, Cancel / Confirm |
| `src/components/AddFundsButton.jsx` | "＋ Add funds" button that opens the dialog prefilled with the table's usual top-up |
| `src/index.css` (`.amount-field`) | Focus ring on the field wrapper |

## How it works

`AmountDialog` takes `title`, `min`, `max`, `presets`, `initialValue`, `confirmLabel`, `onConfirm`, `onClose`. Input is digits (and commas) only, whole dollars, with the numeric keypad on phones. The confirm button names the amount ("Bet $137") and is disabled until the amount is in range; an out-of-range entry explains itself ("The most you can enter is $1,000.") rather than being silently clamped. Enter confirms, Escape or the backdrop cancels.

Where it appears:

| Game | Control | Range |
|---|---|---|
| Blackjack | Tap the bet readout ("Type amount") | $1 – your stack; presets ¼ / ½ / All in |
| Blackjack | "＋ Add funds" (always on the betting screen; on the results screen when you're out of chips) | $1 – $100,000; presets $100 / $500 / $1,000 / $5,000 |
| Hold'em | "Custom" next to Min / ½ Pot / Pot / All-in | the engine's legal min – max raise |
| Hold'em | "＋ Add funds" between hands | $1 – $100,000 |
| Baccarat | "Custom" chip (shows the amount once set) | $1 – what's left of your stack |
| Baccarat | "＋ Add funds" when out of chips | $1 – $100,000 |

In multiplayer the guest's amount is sent to the host as an action and validated there again (`PLACE_BET`, `RECHARGE`, `HOLDEM_RECHARGE`, raise amounts through `getLegalActions`).

## Extension points / gotchas

- Chip buttons still work exactly as before; the dialog is an addition, not a replacement.
- The dialog selects its prefilled amount once, when it opens. Don't tie that to props: at a multiplayer table the parent re-renders on every state sync, and re-selecting mid-entry makes the next keystroke replace what was typed (e2e BJ17).
- Video Poker is untouched: it bets 1–5 coins on a fixed paytable, so a free-form amount doesn't apply.
- Amounts are whole dollars everywhere — the engines assume integer chips.
- `aria-label` on the field is `"<title> amount in dollars"`; the e2e suite finds it that way.
