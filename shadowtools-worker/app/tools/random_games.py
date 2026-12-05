"""Games, draws, teams and decisions (7 tools). Randomness is cryptographically secure unless the optional `seed` is given (seeded = repeatable, for testing and demos only)."""
from __future__ import annotations

import math
import re

from . import random_common as rc
from .random_common import engine, err, ival, fval, choice, flag, text, lines_in, report, make_rng

MAX_DICE = 100
MAX_SIDES = 1000
_TERM = r"(?:\d*d\d+(?:k[hl]\d+)?|\d+)"
_FULL = re.compile(rf"[+-]?{_TERM}(?:[+-]{_TERM})*")
_TOK = re.compile(rf"([+-]?)({_TERM})")
_DIE = re.compile(r"(\d*)d(\d+)(?:k([hl])(\d+))?")


def parse_dice(notation: str):
    """Parse `NdM[khK|klK]` terms joined by + and -. Returns list of ('dice', sign, n, sides, keep_kind, keep_n) / ('const', sign, value)."""
    s = (notation or "").lower().replace(" ", "")
    if not s:
        raise err("INVALID_DICE", "Please enter dice notation, for example 2d6 or 2d20kh1+5.")
    if len(s) > 120 or not _FULL.fullmatch(s):
        raise err("INVALID_DICE", f"'{notation[:40]}' is not valid dice notation. Use forms like d20, 3d6+2, 4d6kl1 or 2d20kh1+5.")
    terms, total_dice = [], 0
    for sign_s, body in _TOK.findall(s):
        sign = -1 if sign_s == "-" else 1
        m = _DIE.fullmatch(body)
        if not m:
            val = int(body)
            if val > 100_000:
                raise err("INVALID_DICE", "Modifiers can be at most 100,000.")
            terms.append(("const", sign, val))
            continue
        n = int(m.group(1) or 1)
        sides = int(m.group(2))
        if n < 1 or n > MAX_DICE:
            raise err("INVALID_DICE", f"You can roll 1 to {MAX_DICE} dice at once.")
        if sides < 2 or sides > MAX_SIDES:
            raise err("INVALID_DICE", f"A die needs 2 to {MAX_SIDES:,} sides.")
        kind, keep = m.group(3), (int(m.group(4)) if m.group(4) else 0)
        if kind and (keep < 1 or keep > n):
            raise err("INVALID_DICE", f"Cannot keep {keep} of {n} dice.")
        total_dice += n
        terms.append(("dice", sign, n, sides, kind, keep))
    if total_dice > MAX_DICE:
        raise err("INVALID_DICE", f"At most {MAX_DICE} dice in one roll.")
    if total_dice == 0:
        raise err("INVALID_DICE", "Add at least one die, for example 1d6.")
    return terms


def roll_once(terms, rng):
    parts, total, mod = [], 0, 0
    for t in terms:
        if t[0] == "const":
            mod += t[1] * t[2]
            continue
        _, sign, n, sides, kind, keep = t
        rolls = [rng.randrange(1, sides + 1) for _ in range(n)]
        if kind:
            order = sorted(range(n), key=lambda i: rolls[i], reverse=(kind == "h"))
            kept_idx = set(order[:keep])
        else:
            kept_idx = set(range(n))
        kept = sum(rolls[i] for i in kept_idx)
        total += sign * kept
        shown = " ".join(str(r) if i in kept_idx else f"({r})" for i, r in enumerate(rolls))
        parts.append(("-" if sign < 0 else "") + f"{n}d{sides}{('k' + kind + str(keep)) if kind else ''}: {shown}")
    return total + mod, " | ".join(parts), mod


def dice_range(terms):
    lo = hi = 0
    for t in terms:
        if t[0] == "const":
            lo += t[1] * t[2]
            hi += t[1] * t[2]
        else:
            _, sign, n, sides, kind, keep = t
            cnt = keep if kind else n
            a, b = cnt, cnt * sides
            if sign > 0:
                lo += a
                hi += b
            else:
                lo -= b
                hi -= a
    return lo, hi


@engine
def dice_roller(o, limits):
    rng, info = make_rng(o)
    notation = text(o, "notation", "2d6", 120)
    times = ival(o, "rolls", "number of rolls", 1, 1, MAX_DICE)
    terms = parse_dice(notation)
    rows, totals = [], []
    for i in range(times):
        total, detail, mod = roll_once(terms, rng)
        totals.append(total)
        rows.append({"roll": i + 1, "dice": detail, "modifier": mod, "total": total})
    lo, hi = dice_range(terms)
    data = {"answer": totals[0] if times == 1 else ", ".join(map(str, totals[:20])) + (" ..." if times > 20 else ""), "notation": notation.replace(" ", ""),
            "rolls": times, "possibleMin": lo, "possibleMax": hi, **info, "rollsTable": rows}
    if times > 1:
        data.update({"lowest": min(totals), "highest": max(totals), "average": round(sum(totals) / times, 2), "sum": sum(totals)})
    return report("dice-roller", data, limits)


@engine
def coin_flip_simulator(o, limits):
    rng, info = make_rng(o)
    flips = ival(o, "flips", "number of flips", 1, 1, 1000)
    pheads = fval(o, "heads_chance", "heads chance (%)", 50.0, 0, 100)
    hl = text(o, "heads_label", "Heads", 30) or "Heads"
    tl = text(o, "tails_label", "Tails", 30) or "Tails"
    seq = [rng.random() * 100 < pheads for _ in range(flips)]
    h = sum(seq)
    t = flips - h
    best = cur = 0
    prev = None
    for s in seq:
        cur = cur + 1 if s == prev else 1
        prev = s
        best = max(best, cur)
    answer = (hl if seq[0] else tl) if flips == 1 else f"{hl} {h} : {tl} {t}"
    data = {"answer": answer, "flips": flips, "headsCount": h, "tailsCount": t, "headsPercent": float(rc.pct(h, flips)), "tailsPercent": float(rc.pct(t, flips)),
            "longestStreak": best, "headsChance": pheads, **info, "sequence": " ".join("H" if s else "T" for s in seq)}
    if flips == 1:
        data.pop("longestStreak")
    return report("coin-flip-simulator", data, limits)


@engine
def lottery_number_generator(o, limits):
    rng, info = make_rng(o)
    pick = ival(o, "pick", "numbers to pick", 6, 1, 50)
    pool = ival(o, "pool", "highest number", 49, 2, 1000)
    tickets = ival(o, "tickets", "number of tickets", 5, 1, 100)
    bpick = ival(o, "bonus_pick", "bonus numbers", 0, 0, 10)
    bpool = ival(o, "bonus_pool", "highest bonus number", 10, 1, 1000)
    if pick > pool:
        raise err("INVALID_RANGE", f"You cannot pick {pick} different numbers from 1 to {pool}. Lower 'numbers to pick' or raise the highest number.")
    if bpick > bpool:
        raise err("INVALID_RANGE", f"You cannot pick {bpick} different bonus numbers from 1 to {bpool}.")
    rows = []
    for i in range(tickets):
        nums = sorted(rng.sample(range(1, pool + 1), pick))
        r = {"ticket": i + 1, "numbers": " - ".join(f"{x:02d}" if pool < 100 else str(x) for x in nums)}
        if bpick:
            b = sorted(rng.sample(range(1, bpool + 1), bpick))
            r["bonus"] = " - ".join(f"{x:02d}" if bpool < 100 else str(x) for x in b)
        rows.append(r)
    odds = math.comb(pool, pick)
    return report("lottery-number-generator", {"answer": rows[0]["numbers"] + (f"  +  {rows[0]['bonus']}" if bpick else ""), "tickets": tickets, "pick": pick, "pool": pool,
                  "oddsOneIn": f"{odds:,}", **info, "note": "Every combination is equally likely. Random numbers do not improve your odds, and nothing here predicts a draw.", "ticketsTable": rows}, limits)


SUITS = [("S", "♠", "Spades"), ("H", "♥", "Hearts"), ("D", "♦", "Diamonds"), ("C", "♣", "Clubs")]
RANKS = [("A", "Ace"), *[(str(i), str(i)) for i in range(2, 11)], ("J", "Jack"), ("Q", "Queen"), ("K", "King")]


def _deck(jokers: bool, decks: int):
    cards = []
    for _ in range(decks):
        for _s, sym, sname in SUITS:
            for r, rname in RANKS:
                cards.append((f"{r}{sym}", f"{rname} of {sname}"))
        if jokers:
            cards += [("Joker", "Joker"), ("Joker", "Joker")]
    return cards


@engine
def playing_card_shuffler_drawer(o, limits):
    rng, info = make_rng(o)
    decks = ival(o, "decks", "number of decks", 1, 1, 8)
    jokers = flag(o, "jokers", False)
    draw = ival(o, "draw", "cards per hand", 5, 1, 432)
    hands = ival(o, "hands", "number of hands", 1, 1, 10)
    deck = _deck(jokers, decks)
    if draw * hands > len(deck):
        raise err("INVALID_RANGE", f"You asked for {draw * hands} cards but the deck has only {len(deck)}.")
    rng.shuffle(deck)
    rows, k = [], 0
    for h in range(hands):
        hand = deck[k:k + draw]
        k += draw
        rows.append({"hand": h + 1, "cards": "  ".join(c[0] for c in hand), "names": ", ".join(c[1] for c in hand)})
    return report("playing-card-shuffler-drawer", {"answer": rows[0]["cards"], "deckSize": len(deck), "cardsDrawn": draw * hands, "cardsLeft": len(deck) - draw * hands,
                  "hands": hands, **info, "handsTable": rows}, limits)


@engine
def random_team_generator(o, limits):
    rng, info = make_rng(o)
    names = lines_in(o, "names", "name", min_n=2, max_n=rc.MAX_LINES, dedupe=True)
    nteams = ival(o, "teams", "number of teams", 2, 2, 100)
    prefix = text(o, "team_prefix", "Team", 30) or "Team"
    if nteams > len(names):
        raise err("INVALID_RANGE", f"You asked for {nteams} teams but only entered {len(names)} different names.")
    rng.shuffle(names)
    teams = [[] for _ in range(nteams)]
    for i, nm in enumerate(names):
        teams[i % nteams].append(nm)
    rows = [{"team": f"{prefix} {i + 1}", "size": len(t), "members": ", ".join(t)} for i, t in enumerate(teams)]
    sizes = [len(t) for t in teams]
    return report("random-team-generator", {"answer": f"{nteams} teams of {min(sizes)}" + (f"-{max(sizes)}" if max(sizes) != min(sizes) else ""), "people": len(names), "teams": nteams,
                  "smallestTeam": min(sizes), "largestTeam": max(sizes), **info, "teamsTable": rows}, limits)


@engine
def spin_wheel_decision_maker(o, limits):
    rng, info = make_rng(o)
    opts = lines_in(o, "options", "option", min_n=2, max_n=rc.MAX_LINES, dedupe=True)
    spins = ival(o, "spins", "number of spins", 1, 1, 100)
    eliminate = flag(o, "eliminate", False)
    if eliminate and spins > len(opts):
        raise err("INVALID_RANGE", f"With 'remove winners' you can spin at most {len(opts)} times (one per option).")
    pool = list(opts)
    rows = []
    for i in range(spins):
        w = rng.choice(pool)
        rows.append({"spin": i + 1, "winner": w})
        if eliminate:
            pool.remove(w)
    return report("spin-wheel-decision-maker", {"answer": rows[0]["winner"], "options": len(opts), "spins": spins, "removeWinners": eliminate, **info, "spinsTable": rows}, limits)


@engine
def bingo_card_generator(o, limits):
    rng, info = make_rng(o)
    cards = ival(o, "cards", "number of cards", 4, 1, 20)
    free = flag(o, "free_space", True)
    call = flag(o, "call_sequence", False)
    seen, rows = set(), []
    for c in range(cards):
        for _ in range(200):
            cols = [sorted(rng.sample(range(i * 15 + 1, i * 15 + 16), 5)) for i in range(5)]
            key = tuple(map(tuple, cols))
            if key not in seen:
                seen.add(key)
                break
        for r in range(5):
            row = {"card": c + 1, "row": r + 1}
            for i, L in enumerate("BINGO"):
                v = cols[i][r]
                row[L] = "FREE" if (free and i == 2 and r == 2) else v
            rows.append(row)
    data = {"answer": f"{cards} bingo card{'s' if cards != 1 else ''} (5x5, numbers 1-75)", "cards": cards, "freeSpace": free, **info}
    if call:
        balls = list(range(1, 76))
        rng.shuffle(balls)
        data["callSequence"] = " ".join("BINGO"[(b - 1) // 15] + str(b) for b in balls)
    data["cardsTable"] = rows
    return report("bingo-card-generator", data, limits)
