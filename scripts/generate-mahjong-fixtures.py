#!/usr/bin/env python3
"""Regenerates src/game/__fixtures__/mahjongReference.json.

Random winning hands and random partial hands, scored by an independent
calculator — the `mahjong` package (https://github.com/MahjongRepository/mahjong,
MIT) — so src/game/mahjongReference.test.js can check this project's yaku,
fu, payment and shanten code against it.

Usage (needs `pip install mahjong`):
    python3 scripts/generate-mahjong-fixtures.py [hand count] [shanten count] [seed]

Tile ids match the game's: kind * 4 + copy, kinds 0-33 in man/pin/sou/honor
order, and copy 0 of each five is the red one.
"""
import json
import random
import sys
from pathlib import Path

from mahjong.hand_calculating.hand import HandCalculator
from mahjong.hand_calculating.hand_config import HandConfig, HandConstants, OptionalRules
from mahjong.meld import Meld
from mahjong.shanten import Shanten

OUT = Path(__file__).resolve().parent.parent / "src" / "game" / "__fixtures__" / "mahjongReference.json"

EAST, WHITE = 27, 31
TERMINALS_HONORS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33]
GREENS = [19, 20, 21, 23, 25, 32]
# The house rules this project plays by.
RULES = OptionalRules(
    has_open_tanyao=True,
    has_aka_dora=True,
    has_double_yakuman=True,
    kazoe_limit=HandConstants.KAZOE_LIMITED,
    kiriage=False,
    fu_for_open_pinfu=True,
    fu_for_pinfu_tsumo=False,
)

# Reference yaku name -> this project's yaku key.
YAKU_KEYS = {
    "Menzen Tsumo": "menzenTsumo", "Riichi": "riichi", "Ippatsu": "ippatsu",
    "Chankan": "chankan", "Rinshan Kaihou": "rinshan", "Haitei Raoyue": "haitei",
    "Houtei Raoyui": "houtei", "Double Riichi": "doubleRiichi", "Pinfu": "pinfu",
    "Tanyao": "tanyao", "Iipeiko": "iipeikou", "Yakuhai (haku)": "yakuhaiWhite",
    "Yakuhai (hatsu)": "yakuhaiGreen", "Yakuhai (chun)": "yakuhaiRed",
    "Sanshoku Doujun": "sanshokuDoujun", "Ittsu": "ittsu", "Chantai": "chanta",
    "Honroutou": "honroutou", "Toitoi": "toitoi", "San Ankou": "sanankou",
    "San Kantsu": "sankantsu", "Sanshoku Doukou": "sanshokuDoukou",
    "Chiitoitsu": "chiitoitsu", "Shou Sangen": "shousangen", "Honitsu": "honitsu",
    "Junchan": "junchan", "Ryanpeikou": "ryanpeikou", "Chinitsu": "chinitsu",
    "Kokushi Musou": "kokushi", "Chuuren Poutou": "chuuren", "Suu Ankou": "suuankou",
    "Daisangen": "daisangen", "Shousuushii": "shousuushii", "Ryuuiisou": "ryuuiisou",
    "Suu Kantsu": "suukantsu", "Tsuu Iisou": "tsuuiisou", "Chinroutou": "chinroutou",
    "Dai Suushii": "daisuushii", "Kokushi Musou Juusanmen Matchi": "kokushi13",
    "Suu Ankou Tanki": "suuankouTanki", "Daburu Chuuren Poutou": "chuuren9",
    "Tenhou": "tenhou", "Chiihou": "chiihou",
}
BONUS_NAMES = {"Dora": "dora", "Aka Dora": "aka", "Ura Dora": "ura"}


def yaku_key(name):
    if name.startswith("Yakuhai (seat wind"):
        return "seatWind"
    if name.startswith("Yakuhai (round wind"):
        return "roundWind"
    return YAKU_KEYS[name]


def suit_kinds(suit):
    return list(range(suit * 9, suit * 9 + 9))


def kind_pool(style, rng):
    """Which kinds a hand of this style may use."""
    if style == "flush":
        return suit_kinds(rng.randrange(3)) + (list(range(27, 34)) if rng.random() < 0.6 else [])
    if style == "ends":
        return [k for k in range(34) if k >= 27 or k % 9 in (0, 1, 2, 6, 7, 8)]
    if style == "suited-ends":
        return [k for k in range(27) if k % 9 in (0, 1, 2, 6, 7, 8)]
    if style == "terminals":
        return [0, 8, 9, 17, 18, 26]
    if style == "simples":
        return [k for k in range(27) if k % 9 not in (0, 8)]
    if style == "honors":
        return TERMINALS_HONORS if rng.random() < 0.5 else list(range(27, 34))
    if style == "green":
        return GREENS
    if style == "nine":
        return suit_kinds(rng.randrange(3))
    return list(range(34))


def preset_sets(style, rng):
    """Sets a style insists on, so the rarer yaku turn up often enough."""
    if style == "three-suits":
        n = rng.randrange(7)
        return [("run", n), ("run", 9 + n), ("run", 18 + n)]
    if style == "three-suit-triplets":
        n = rng.randrange(9)
        return [("triplet", n), ("triplet", 9 + n), ("triplet", 18 + n)]
    if style == "straight":
        start = rng.randrange(3) * 9
        return [("run", start), ("run", start + 3), ("run", start + 6)]
    if style == "twin-runs":
        first = rng.randrange(3) * 9 + rng.randrange(7)
        second = rng.randrange(3) * 9 + rng.randrange(7)
        return [("run", first), ("run", first)] + ([("run", second), ("run", second)] if rng.random() < 0.5 else [])
    if style == "dragons":
        return [("triplet", k) for k in rng.sample([31, 32, 33], rng.choice([2, 3]))]
    if style == "winds":
        return [("triplet", k) for k in rng.sample([27, 28, 29, 30], rng.choice([3, 4]))]
    return []


TRIPLET_BIAS = {"triplets": 0.9, "honors": 1.0, "terminals": 1.0, "ends": 0.4, "suited-ends": 0.3,
                "green": 0.6, "kans": 0.9, "runs": 0.0, "three-suits": 0.1, "straight": 0.1}
KAN_CHANCE = {"kans": 0.85}


def pick_sets(style, rng):
    """Four sets and a pair as (type, kind) within the four-copy limit, or None."""
    pool = kind_pool(style, rng)
    counts = [0] * 34
    sets = []
    for set_type, kind in preset_sets(style, rng):
        for k in ([kind, kind + 1, kind + 2] if set_type == "run" else [kind] * 3):
            counts[k] += 1
        sets.append((set_type, kind))
    if any(c > 4 for c in counts):
        return None
    triplet_bias = TRIPLET_BIAS.get(style, 0.3)
    kan_chance = KAN_CHANCE.get(style, 0.18)
    while len(sets) < 4:
        for _attempt in range(30):
            kind = rng.choice(pool)
            if kind < 27 and kind % 9 <= 6 and rng.random() >= triplet_bias:
                run = [kind, kind + 1, kind + 2]
                if all(k in pool and counts[k] < 4 for k in run):
                    for k in run:
                        counts[k] += 1
                    sets.append(("run", kind))
                    break
            elif rng.random() < kan_chance and counts[kind] == 0:
                counts[kind] += 4
                sets.append(("kan", kind))
                break
            elif counts[kind] <= 1 and triplet_bias > 0:
                counts[kind] += 3
                sets.append(("triplet", kind))
                break
        else:
            return None
    pairs = [k for k in pool if counts[k] <= 2]
    if style == "dragons" and rng.random() < 0.5:
        pairs = [k for k in (31, 32, 33) if counts[k] <= 2] or pairs
    if style == "winds":
        pairs = [k for k in (27, 28, 29, 30) if counts[k] <= 2] or pairs
    if not pairs:
        return None
    head = rng.choice(pairs)
    counts[head] += 2
    return sets, head


class Allocator:
    """Hands out distinct physical tiles (ids) of a kind."""

    def __init__(self, rng):
        self.free = {k: rng.sample(range(4), 4) for k in range(34)}

    def take(self, kind):
        return kind * 4 + self.free[kind].pop()


def build_standard(style, rng):
    picked = None
    while picked is None:
        picked = pick_sets(style, rng)
    sets, head = picked
    alloc = Allocator(rng)
    open_chance = rng.choice([0, 0, 0.3, 0.6, 1])
    closed, melds = [], []
    for set_type, kind in sets:
        if set_type == "run":
            tiles = [alloc.take(kind), alloc.take(kind + 1), alloc.take(kind + 2)]
            if rng.random() < open_chance:
                melds.append({"type": "chi", "tiles": tiles})
            else:
                closed += tiles
        elif set_type == "triplet":
            tiles = [alloc.take(kind) for _ in range(3)]
            if rng.random() < open_chance:
                melds.append({"type": "pon", "tiles": tiles})
            else:
                closed += tiles
        else:
            tiles = [alloc.take(kind) for _ in range(4)]
            kan_type = rng.choice(["ankan", "minkan", "kakan"]) if open_chance > 0 else "ankan"
            melds.append({"type": kan_type, "tiles": tiles})
    closed += [alloc.take(head), alloc.take(head)]
    return closed, melds


def build_seven_pairs(rng):
    pool = kind_pool(rng.choice(["any", "any", "simples", "honors", "flush"]), rng)
    if len(pool) < 7:
        pool = list(range(34))
    alloc = Allocator(rng)
    closed = []
    for kind in rng.sample(pool, 7):
        closed += [alloc.take(kind), alloc.take(kind)]
    return closed, []


def build_thirteen_orphans(rng):
    alloc = Allocator(rng)
    closed = [alloc.take(k) for k in TERMINALS_HONORS]
    closed.append(alloc.take(rng.choice(TERMINALS_HONORS)))
    return closed, []


def build_nine_gates(rng):
    start = rng.randrange(3) * 9
    alloc = Allocator(rng)
    kinds = [start] * 3 + [start + i for i in range(1, 8)] + [start + 8] * 3 + [start + rng.randrange(9)]
    return [alloc.take(k) for k in kinds], []


def to_meld(meld):
    if meld["type"] == "chi":
        return Meld(Meld.CHI, meld["tiles"], opened=True)
    if meld["type"] == "pon":
        return Meld(Meld.PON, meld["tiles"], opened=True)
    if meld["type"] == "kakan":
        return Meld(Meld.SHOUMINKAN, meld["tiles"], opened=True)
    return Meld(Meld.KAN, meld["tiles"], opened=meld["type"] != "ankan")


def random_flags(closed, melds, rng):
    is_closed = all(m["type"] == "ankan" for m in melds)
    has_kan = any(m["type"] in ("ankan", "minkan", "kakan") for m in melds)
    tsumo = rng.random() < 0.45
    flags = {"tsumo": tsumo}
    if is_closed and rng.random() < 0.5:
        flags["doubleRiichi" if rng.random() < 0.12 else "riichi"] = True
        if rng.random() < 0.25:
            flags["ippatsu"] = True
    if tsumo and has_kan and rng.random() < 0.3:
        flags["rinshan"] = True
        flags.pop("ippatsu", None)  # a kan always breaks ippatsu
    elif tsumo and rng.random() < 0.08:
        flags["haitei"] = True
    if not tsumo and rng.random() < 0.08:
        flags["chankan" if rng.random() < 0.5 else "houtei"] = True
    if tsumo and not melds and len(flags) == 1 and rng.random() < 0.12:
        flags["tenhou" if rng.random() < 0.5 else "chiihou"] = True
    return flags


def score_hand(case):
    flags = case["flags"]
    config = HandConfig(
        is_tsumo=flags["tsumo"],
        is_riichi=flags.get("riichi", False) or flags.get("doubleRiichi", False),
        is_daburu_riichi=flags.get("doubleRiichi", False),
        is_ippatsu=flags.get("ippatsu", False),
        is_rinshan=flags.get("rinshan", False),
        is_chankan=flags.get("chankan", False),
        is_haitei=flags.get("haitei", False),
        is_houtei=flags.get("houtei", False),
        is_tenhou=flags.get("tenhou", False),
        is_chiihou=flags.get("chiihou", False),
        player_wind=case["seatWind"],
        round_wind=case["roundWind"],
        options=RULES,
    )
    all_tiles = case["closed"] + [t for m in case["melds"] for t in m["tiles"]]
    result = HandCalculator.estimate_hand_value(
        all_tiles,
        case["win"],
        melds=[to_meld(m) for m in case["melds"]],
        dora_indicators=[k * 4 for k in case["dora"]],
        ura_dora_indicators=[k * 4 for k in case["ura"]],
        config=config,
    )
    if result.error:
        return {"error": result.error}
    yaku, bonus = [], {"dora": 0, "aka": 0, "ura": 0}
    yakuman = 0
    for item in result.yaku:
        if item.name in BONUS_NAMES:
            bonus[BONUS_NAMES[item.name]] = item.han_open if case["melds"] and not all(
                m["type"] == "ankan" for m in case["melds"]) else item.han_closed
            continue
        yaku.append(yaku_key(item.name))
        if item.is_yakuman:
            yakuman += (item.han_closed or item.han_open) // 13
    return {
        "han": result.han,
        "fu": result.fu,
        "yakuman": yakuman,
        "yaku": sorted(yaku),
        "bonus": bonus,
        "main": result.cost["main"],
        "additional": result.cost["additional"],
    }


def random_case(rng):
    style = rng.choice([
        "any", "any", "any", "any", "any", "any", "runs", "runs", "runs", "flush", "flush",
        "ends", "ends", "suited-ends", "suited-ends", "terminals", "simples", "simples",
        "triplets", "triplets", "kans", "honors", "green", "nine", "three-suits", "three-suits",
        "three-suit-triplets", "straight", "straight", "twin-runs", "twin-runs", "dragons", "winds",
        "pairs", "pairs", "orphans", "gates",
    ])
    if style == "pairs":
        closed, melds = build_seven_pairs(rng)
    elif style == "orphans":
        closed, melds = build_thirteen_orphans(rng)
    elif style == "gates":
        closed, melds = build_nine_gates(rng)
    else:
        closed, melds = build_standard(style, rng)
    flags = random_flags(closed, melds, rng)
    seat_wind = EAST + rng.randrange(4)
    if flags.get("tenhou"):
        seat_wind = EAST  # only the dealer can win on the deal
    elif flags.get("chiihou"):
        seat_wind = EAST + 1 + rng.randrange(3)
    case = {
        "closed": sorted(closed),
        "melds": melds,
        "win": rng.choice(closed),
        "flags": flags,
        "seatWind": seat_wind,
        "roundWind": EAST + rng.randrange(2),
        "dora": [rng.randrange(34) for _ in range(rng.choice([1, 1, 1, 2, 3]))],
    }
    is_riichi = case["flags"].get("riichi") or case["flags"].get("doubleRiichi")
    case["ura"] = [rng.randrange(34) for _ in case["dora"]] if is_riichi else []
    case["expected"] = score_hand(case)
    return case


def random_shanten_case(rng, shanten):
    meld_count = rng.choice([0, 0, 0, 0, 1, 1, 2, 3, 4])
    size = 13 - 3 * meld_count + rng.randrange(2)
    style = rng.choice(["any", "any", "flush", "ends", "honors", "simples", "nine"])
    pool = kind_pool(style, rng)
    counts = [0] * 34
    placed = 0
    while placed < size:
        kind = rng.choice(pool if rng.random() < 0.85 else range(34))
        if counts[kind] < 4:
            counts[kind] += 1
            placed += 1
    return {
        "counts": counts,
        "melds": meld_count,
        "shanten": shanten.calculate_shanten(counts, use_chiitoitsu=meld_count == 0, use_kokushi=meld_count == 0),
    }


MIN_EXAMPLES = 3
ALL_YAKU = sorted(set(YAKU_KEYS.values()) | {"seatWind", "roundWind"})


def top_up(hands, rng):
    """Adds hands until every yaku appears at least MIN_EXAMPLES times."""
    seen = {key: 0 for key in ALL_YAKU}
    for hand in hands:
        for key in hand["expected"].get("yaku", []):
            seen[key] += 1
    while any(count < MIN_EXAMPLES for count in seen.values()):
        case = random_case(rng)
        keys = case["expected"].get("yaku", [])
        if any(seen[key] < MIN_EXAMPLES for key in keys):
            hands.append(case)
            for key in keys:
                seen[key] += 1


def main():
    hand_count = int(sys.argv[1]) if len(sys.argv) > 1 else 300
    shanten_count = int(sys.argv[2]) if len(sys.argv) > 2 else 300
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 20261224
    out = Path(sys.argv[4]) if len(sys.argv) > 4 else OUT
    rng = random.Random(seed)
    shanten = Shanten()
    hands = [random_case(rng) for _ in range(hand_count)]
    top_up(hands, rng)
    data = {
        "source": "mahjong (MahjongRepository) python package",
        "seed": seed,
        "hands": hands,
        "shanten": [random_shanten_case(rng, shanten) for _ in range(shanten_count)],
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    scored = sum(1 for h in data["hands"] if "error" not in h["expected"])
    print(f"wrote {out}: {len(hands)} hands ({scored} with yaku), {shanten_count} shanten cases, {out.stat().st_size} bytes")


if __name__ == "__main__":
    main()
