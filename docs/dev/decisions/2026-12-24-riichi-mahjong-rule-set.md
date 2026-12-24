---
title: Riichi mahjong — the variant and the house rules
date: 2026-12-24
status: accepted
tags: [mahjong, rules, game-mode]
author: metaphysicalcrab
related: [../features/riichi-mahjong.md, ../proposals/2026-12-24-mahjong-multi-device-rooms.md]
---

**Context:** The request was "a complete implementation of mahjong". Mahjong is a family of games with different tiles in play, scoring and winning conditions; the variant had to be picked before anything else, and riichi itself leaves a few dozen points to house rules.

**Options considered:**
1. **Riichi (Japanese) (chosen)** — Pros: one well-documented modern rule set, played the same way on the large online services, so "complete" has a checkable meaning; an independent open-source scorer exists to test against / Cons: the most rules to implement (riichi, furiten, dora, han/fu, some forty yaku).
2. **Hong Kong / Cantonese** — Pros: simpler scoring / Cons: faan tables and minimums vary by table; no single reference.
3. **Mahjong solitaire (tile matching)** — Pros: small / Cons: a different game that shares only the tiles; not what "mahjong" means to a player.

The owner was asked and chose riichi: four players, one person against three computer players.

**Decision:** Riichi, with the rule set of the common online ranked games wherever a choice exists:

| Point | Rule |
|---|---|
| Tiles | 136; one red five per suit, optional (on by default) |
| Start / finish | 25,000 each; the game ends after the last hand if anyone has 30,000, otherwise a West round is played until someone does |
| Length | East + South (default) or East only |
| Open tanyao (kuitan) | Allowed |
| Swap-calling (kuikae) | Forbidden, both the same tile and the other end of the run |
| Multiple ron | Allowed; riichi sticks to the winner nearest the discarder in turn order, honba paid to each winner |
| Limits | Mangan at 5 han (or 2,000 base); no rounding-up of 4 han 30 fu / 3 han 60 fu; counted yakuman at 13 han |
| Double yakuman | Big four winds, four concealed triplets on a pair wait, thirteen orphans on a 13-sided wait, pure nine gates |
| Pao | Big three dragons and big four winds |
| Kan dora | Concealed kan: turned at once. Open or added kan: after the next discard |
| Robbing a kan | Added kans by anyone; concealed kans by thirteen orphans only |
| Kan in riichi | Concealed only, and only if it leaves the waits and the hand's structure unchanged |
| Abortive draws | Nine terminals (by choice), four winds, four riichi, four kans by more than one player |
| Nagashi mangan | Yes; paid as a mangan self-draw, no honba bonus |
| Dealer repeat | On a dealer win, or dealer tenpai at an exhaustive draw |
| Ending early | A leading dealer who wins or is tenpai on the last hand ends the game; anyone below zero ends it at once |
| Left-over riichi sticks | To first place |
| Ties | By seat order from the first dealer |
| Not used | Renhou, local yaku, three-player rules, uma/oka |

**Consequences:** The rule set is fixed in code apart from two menu options (game length, red fives); `createMahjongGame` takes `rules` and `targetPoints`, so more options are a UI question, not an engine one. Uma/oka are left out because there is nothing to carry a rating between games — the record counts finishing places only. Anyone used to a different club's rules will find differences; the How to Play sheet lists the house rules.
