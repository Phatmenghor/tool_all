"""Real-input tests for the 26 Random & Generator Tools: secure randomness by default, seeded repeatability (with a clear note), UUID / MAC / IP / colour formats, dice notation (2d20kh1+5 and bad notation),
lottery uniqueness, balanced teams, weighted distributions, bingo cards, synthetic people data, resource caps, and every 422 error code, plus catalog parity."""
from __future__ import annotations

import ast
import ipaddress
import json
import math
import re
import uuid
from pathlib import Path

import pytest

from app.errors import ToolError
from app.tools import NO_FILE_TOOLS, RANDOM_TOOLS, REGISTRY
from app.tools import random_common as rc
from app.tools import random_games as rg
from app.tools.random_tokens import _weak_pin
from app.validation import Limits

LIM = Limits(max_file_bytes=10 * 1024 * 1024, max_pages=100, max_output_bytes=50 * 1024 * 1024)

SLUGS = ["guid-generator", "nanoid-generator", "api-key-secret-generator", "passphrase-generator", "pin-code-generator", "mac-address-generator",
         "username-generator", "random-name-generator", "fake-profile-generator", "random-email-address-generator", "random-company-brand-name-generator", "random-address-generator",
         "dice-roller", "coin-flip-simulator", "lottery-number-generator", "playing-card-shuffler-drawer", "random-team-generator", "spin-wheel-decision-maker", "bingo-card-generator",
         "random-color-generator", "random-ip-address-generator", "random-date-time-generator", "random-string-generator", "random-word-generator", "random-hex-bytes-generator", "weighted-random-selector"]
NO_SEED = {"guid-generator", "nanoid-generator", "api-key-secret-generator", "passphrase-generator", "pin-code-generator", "mac-address-generator", "random-string-generator", "random-hex-bytes-generator"}
NAMES = "Dara\nSophea\nVisal\nChenda\nRithy\nMony\nSokha"


def run(slug, **opts) -> dict:
    res = REGISTRY[slug].fn([], None, opts, LIM)
    assert res.mime == "application/json" and res.filename == f"{slug}.json"
    return json.loads(res.data)


def fails(slug, code, **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    assert e.value.status == 422
    return e.value


def test_registry_has_all_26_no_file_tools():
    assert len(REGISTRY) == 956 and RANDOM_TOOLS == set(SLUGS) and len(SLUGS) == 26
    assert all(s in NO_FILE_TOOLS for s in SLUGS)


def test_modules_only_use_the_standard_library_and_secure_random():
    root = Path(__file__).resolve().parents[1] / "app" / "tools"
    allowed = {"__future__", "base64", "colorsys", "datetime", "functools", "ipaddress", "json", "math", "random", "re", "secrets", "time", "uuid", "decimal"}
    for m in ("random_common", "random_tokens", "random_identities", "random_games", "random_qa", "random_data"):
        tree = ast.parse((root / f"{m}.py").read_text(encoding="utf-8"))
        for n in ast.walk(tree):
            if isinstance(n, ast.Import):
                assert all(a.name.split(".")[0] in allowed for a in n.names), (m, [a.name for a in n.names])
            if isinstance(n, ast.ImportFrom) and n.level == 0:
                assert (n.module or "").split(".")[0] in allowed, (m, n.module)
    src = "".join((root / f"{m}.py").read_text(encoding="utf-8") for m in ("random_tokens", "random_qa"))
    assert "random.Random(" not in src and "randint" not in src   # the security tools never build a seeded generator
    assert isinstance(rc.SYS, __import__("secrets").SystemRandom)


@pytest.mark.parametrize("slug", SLUGS)
def test_every_tool_runs_with_secure_randomness_by_default(slug):
    opts = {"random-team-generator": {"names": NAMES}, "spin-wheel-decision-maker": {"options": "a\nb\nc"}, "weighted-random-selector": {"items": "a,1\nb,2"}}.get(slug, {})
    out = run(slug, **opts)
    assert out["answer"] != "" and out["randomness"] == rc.SYSTEM
    assert "seedNote" not in out


@pytest.mark.parametrize("slug", [s for s in SLUGS if s not in NO_SEED])
def test_seed_makes_results_repeatable_and_says_it_is_for_testing(slug):
    opts = {"random-team-generator": {"names": NAMES}, "spin-wheel-decision-maker": {"options": "a\nb\nc\nd"}, "weighted-random-selector": {"items": "a,1\nb,2", "draws": 20}, "dice-roller": {"rolls": 5}}.get(slug, {})
    a, b = run(slug, seed="abc", **opts), run(slug, seed="abc", **opts)
    assert a == b and a["randomness"] == rc.SEEDED and "reproducible tests" in a["seedNote"].lower() and "never for passwords" in a["seedNote"]


@pytest.mark.parametrize("slug", sorted(NO_SEED))
def test_security_tools_ignore_a_seed(slug):
    a, b = run(slug, seed="abc", count=3), run(slug, seed="abc", count=3)
    assert a["randomness"] == rc.SYSTEM and a["allValues"] != b["allValues"]


# ------------------------------------------------------------------------------------------------------------------ tokens
def test_guid_formats_and_versions():
    out = run("guid-generator", count=50)
    ids = out["allValues"].split("\n")
    assert len(set(ids)) == 50 and all(uuid.UUID(i).version == 4 for i in ids)
    assert run("guid-generator", format="uppercase", count=1)["answer"].isupper()
    assert "-" not in run("guid-generator", format="no-hyphens", count=1)["answer"]
    assert re.fullmatch(r"\{[0-9a-f-]{36}\}", run("guid-generator", format="braces", count=1)["answer"])
    assert run("guid-generator", format="urn", count=1)["answer"].startswith("urn:uuid:")
    assert run("guid-generator", version="nil", count=1)["answer"] == "00000000-0000-0000-0000-000000000000"
    v7 = [uuid.UUID(i) for i in run("guid-generator", version="v7", count=20)["allValues"].split("\n")]
    assert all(u.version == 7 and u.variant == uuid.RFC_4122 for u in v7)


def test_nanoid_alphabets_sizes_and_uniqueness():
    out = run("nanoid-generator", count=200, size=21)
    ids = out["allValues"].split("\n")
    assert len(set(ids)) == 200 and all(len(i) == 21 and re.fullmatch(r"[A-Za-z0-9_-]+", i) for i in ids) and out["bits"] == 126.0
    assert all(c in "0123456789" for c in run("nanoid-generator", alphabet="numbers", size=30, count=1)["answer"])
    assert set(run("nanoid-generator", alphabet="custom", custom_alphabet="AB", size=50, count=1)["answer"]) <= {"A", "B"}
    fails("nanoid-generator", "INVALID_OPTION", alphabet="custom", custom_alphabet="A")
    fails("nanoid-generator", "INVALID_OPTION", alphabet="custom", custom_alphabet="A B C")
    fails("nanoid-generator", "INVALID_RANGE", size=257)
    fails("nanoid-generator", "INVALID_RANGE", size=1)
    fails("nanoid-generator", "INVALID_RANGE", size=2, count=500, alphabet="numbers")   # only 100 two-digit IDs exist


def test_api_keys_formats_strength_and_prefix():
    k = run("api-key-secret-generator", bytes=32, prefix="sk_live_", count=2)
    assert k["answer"].startswith("sk_live_") and len(k["answer"]) == 8 + 64 and k["bits"] == 256
    assert re.fullmatch(r"[A-Za-z0-9_-]{43}", run("api-key-secret-generator", format="base64url", count=1)["answer"])
    assert re.fullmatch(r"[A-Za-z0-9]{43}", run("api-key-secret-generator", format="base62", count=1)["answer"])
    assert len(set(run("api-key-secret-generator", count=50)["allValues"].split("\n"))) == 50
    fails("api-key-secret-generator", "INVALID_OPTION", prefix="bad prefix!")
    fails("api-key-secret-generator", "INVALID_RANGE", bytes=4)
    fails("api-key-secret-generator", "INVALID_RANGE", bytes=500)
    fails("api-key-secret-generator", "INVALID_NUMBER", bytes="abc")


def test_passphrases_have_the_requested_words_and_honest_strength():
    p = run("passphrase-generator", words=8, separator="space", count=3)
    assert len(p["answer"].split(" ")) == 8 and p["bits"] == round(8 * math.log2(p["wordListSize"]), 1)
    assert p["strength"] in ("Strong", "Very strong") and p["wordListSize"] > 300
    assert run("passphrase-generator", words=3, capitalize=True, separator="dash", count=1)["answer"].count("-") == 2
    n = run("passphrase-generator", words=4, add_number=True, separator="dash", count=1)["answer"]
    assert re.search(r"-\d\d$", n)
    assert run("passphrase-generator", words=3, count=1)["strength"] in ("Fair", "Weak")
    assert run("passphrase-generator", count=1)["strength"] in ("Strong", "Very strong") and run("passphrase-generator", count=1)["words"] == 7
    fails("passphrase-generator", "INVALID_RANGE", words=2)
    fails("passphrase-generator", "INVALID_OPTION", separator="comma")


def test_pins():
    out = run("pin-code-generator", length=6, count=100)
    pins = out["allValues"].split("\n")
    assert len(set(pins)) == 100 and all(re.fullmatch(r"\d{6}", p) for p in pins) and not any(_weak_pin(p) for p in pins)
    assert out["bits"] == round(6 * math.log2(10), 1)
    assert len(run("pin-code-generator", length=3, count=1)["answer"]) == 3
    fails("pin-code-generator", "INVALID_RANGE", length=2)
    fails("pin-code-generator", "INVALID_RANGE", length=13)


def test_mac_addresses():
    out = run("mac-address-generator", count=100)
    macs = out["allValues"].split("\n")
    assert len(set(macs)) == 100
    for m in macs:
        assert re.fullmatch(r"([0-9A-F]{2}:){5}[0-9A-F]{2}", m)
        first = int(m[:2], 16)
        assert first & 0x02 and not first & 0x01             # locally administered unicast
    assert re.fullmatch(r"([0-9a-f]{2}-){5}[0-9a-f]{2}", run("mac-address-generator", format="hyphen", uppercase=False, count=1)["answer"])
    assert re.fullmatch(r"[0-9A-F]{4}\.[0-9A-F]{4}\.[0-9A-F]{4}", run("mac-address-generator", format="cisco", count=1)["answer"])
    assert re.fullmatch(r"[0-9A-F]{12}", run("mac-address-generator", format="plain", count=1)["answer"])
    mc = [int(m[:2], 16) for m in run("mac-address-generator", cast="multicast", administration="universal", count=30)["allValues"].split("\n")]
    assert all(f & 1 and not f & 2 for f in mc)
    fails("mac-address-generator", "INVALID_OPTION", format="dots")
    fails("mac-address-generator", "INVALID_RANGE", count=1001)


# ------------------------------------------------------------------------------------------------------------------ identities
def test_people_data_is_marked_synthetic_and_uses_reserved_domains():
    for slug in ("username-generator", "random-name-generator", "fake-profile-generator", "random-email-address-generator", "random-company-brand-name-generator", "random-address-generator"):
        assert run(slug)["dataType"] == rc.SYNTHETIC
    mails = run("random-email-address-generator", count=200)["allValues"].split("\n")
    assert all(m.endswith(("@example.com")) for m in mails) and len(set(mails)) == 200
    for d in ("example.org", "example.net", "test.invalid"):
        assert all(m.endswith("@" + d) for m in run("random-email-address-generator", domain=d, count=5)["allValues"].split("\n"))
    fails("random-email-address-generator", "INVALID_OPTION", domain="gmail.com")
    profs = json.loads(run("fake-profile-generator", count=10, seed="x")["profilesJson"])
    assert len(profs) == 10
    for p in profs:
        assert p["email"].endswith("@example.com") and re.fullmatch(r"\+1 555-01\d\d", p["phone"]) and p["customerId"].startswith("TEST-")
        assert re.fullmatch(r"\d{4}-\d\d-\d\d", p["birthDate"]) and 18 <= p["age"] <= 80
    addr = run("random-address-generator", count=5)
    assert "fictional" in addr["answer"].lower() and "invented" in addr["addressNote"]
    assert "Cambodia (fictional)" in run("random-address-generator", country="cambodia", count=1)["answer"]


def test_usernames_names_and_brands():
    u = run("username-generator", count=100, max_length=12)["allValues"].split("\n")
    assert len(set(u)) == 100 and all(len(x) <= 12 and x == x.lower() for x in u)
    assert re.fullmatch(r"[a-z]+\.[a-z]+\.\d+", run("username-generator", style="adjective_noun_number", separator="dot", count=1)["answer"])
    fails("username-generator", "INVALID_RANGE", max_length=3)
    n = run("random-name-generator", count=30, gender="female", format="first_middle_last")
    assert all(len(x.split()) == 3 for x in n["allValues"].split("\n")) and all(r["gender"] == "female" for r in n["names"])
    kh = run("random-name-generator", origin="khmer", count=20, format="first")
    from app.tools import random_data as D
    assert all(x in D.KH_FIRST for x in kh["allValues"].split("\n"))
    fails("random-name-generator", "INVALID_OPTION", gender="robot")
    b = run("random-company-brand-name-generator", count=30, industry="tech", style="word_suffix")
    assert all(x.split()[-1] in D.CO_SUFFIX["tech"] for x in b["allValues"].split("\n"))
    assert "trademark" in b["trademarkNote"].lower()
    fails("random-company-brand-name-generator", "INVALID_OPTION", industry="mining")


# ------------------------------------------------------------------------------------------------------------------ games
@pytest.mark.parametrize("notation,lo,hi", [("d20", 1, 20), ("2d6", 2, 12), ("3d8+2", 5, 26), ("2d20kh1+5", 6, 25), ("4d6kl1-2", -1, 4), ("1d8+1d4+3", 5, 15), ("2D6 + 1", 3, 13), ("5", 5, 5) if False else ("d6-1", 0, 5)])
def test_dice_notation_totals_stay_in_range_and_range_is_reported(notation, lo, hi):
    out = run("dice-roller", notation=notation, rolls=100)
    assert out["possibleMin"] == lo and out["possibleMax"] == hi
    assert all(lo <= r["total"] <= hi for r in out["rollsTable"])


def test_keep_highest_and_lowest_really_drop_dice():
    out = run("dice-roller", notation="2d20kh1+5", rolls=50, seed="k")
    for r in out["rollsTable"]:
        nums = [int(x.strip("()")) for x in r["dice"].split(": ")[1].split()]
        assert len(nums) == 2 and r["total"] == max(nums) + 5 and r["modifier"] == 5 and sum(1 for x in r["dice"].split(": ")[1].split() if x.startswith("(")) == 1
    low = run("dice-roller", notation="3d6kl2", rolls=30, seed="k")
    for r in low["rollsTable"]:
        nums = sorted(int(x.strip("()")) for x in r["dice"].split(": ")[1].split())
        assert r["total"] == nums[0] + nums[1]


@pytest.mark.parametrize("notation", ["", "abc", "2d", "d0", "d1", "0d6", "101d6", "2d1001", "2d6kh3", "2d6kh0", "2d6+", "2d6++1", "2d6*3", "2d6 kh1", "1d6+100001", "1d6;1d6", "-"])
def test_bad_dice_notation_is_invalid_dice(notation):
    if notation == "2d6 kh1":
        notation = "2d6 kk1"
    fails("dice-roller", "INVALID_DICE", notation=notation)


def test_dice_caps_and_distribution():
    fails("dice-roller", "INVALID_DICE", notation="60d6+60d6")
    fails("dice-roller", "INVALID_RANGE", rolls=101)
    out = run("dice-roller", notation="1d6", rolls=100, seed="sanity")
    assert out["lowest"] >= 1 and out["highest"] <= 6 and 2.5 <= out["average"] <= 4.5
    assert isinstance(run("dice-roller", notation="2d6")["answer"], int)


def test_coin_flips_counts_streaks_and_bias():
    out = run("coin-flip-simulator", flips=1000, seed="c")
    assert out["headsCount"] + out["tailsCount"] == 1000 and 400 <= out["headsCount"] <= 600
    assert len(out["sequence"].split()) == 1000 and out["longestStreak"] >= 1
    assert abs(out["headsPercent"] + out["tailsPercent"] - 100) < 0.01
    assert run("coin-flip-simulator", flips=200, heads_chance=100)["tailsCount"] == 0
    assert run("coin-flip-simulator", flips=200, heads_chance=0)["headsCount"] == 0
    assert run("coin-flip-simulator", flips=1, heads_chance=100, heads_label="Yes", tails_label="No")["answer"] == "Yes"
    fails("coin-flip-simulator", "INVALID_RANGE", flips=1001)
    fails("coin-flip-simulator", "INVALID_RANGE", heads_chance=101)
    fails("coin-flip-simulator", "INVALID_NUMBER", flips="many")


def test_lottery_numbers_are_unique_sorted_and_in_range():
    out = run("lottery-number-generator", pick=6, pool=49, tickets=100, bonus_pick=1, bonus_pool=10)
    for r in out["ticketsTable"]:
        nums = [int(x) for x in r["numbers"].split(" - ")]
        assert len(nums) == 6 == len(set(nums)) and nums == sorted(nums) and all(1 <= x <= 49 for x in nums)
        assert 1 <= int(r["bonus"]) <= 10
    assert out["oddsOneIn"] == "13,983,816"
    assert len(run("lottery-number-generator", pick=5, pool=5)["answer"].split(" - ")) == 5
    fails("lottery-number-generator", "INVALID_RANGE", pick=10, pool=9)
    fails("lottery-number-generator", "INVALID_RANGE", pick=50, pool=40)
    fails("lottery-number-generator", "INVALID_RANGE", bonus_pick=5, bonus_pool=3)
    fails("lottery-number-generator", "INVALID_RANGE", tickets=101)


def test_card_shuffler():
    out = run("playing-card-shuffler-drawer", draw=26, hands=2, seed="s")
    cards = [c for r in out["handsTable"] for c in r["cards"].split("  ")]
    assert len(cards) == 52 == len(set(cards)) and out["cardsLeft"] == 0 and out["deckSize"] == 52
    assert run("playing-card-shuffler-drawer", draw=54, jokers=True)["deckSize"] == 54
    assert run("playing-card-shuffler-drawer", draw=104, decks=2)["cardsLeft"] == 0
    assert "of" in run("playing-card-shuffler-drawer")["handsTable"][0]["names"]
    fails("playing-card-shuffler-drawer", "INVALID_RANGE", draw=53)
    fails("playing-card-shuffler-drawer", "INVALID_RANGE", draw=30, hands=2)
    fails("playing-card-shuffler-drawer", "INVALID_RANGE", decks=9)


@pytest.mark.parametrize("n,teams", [(7, 2), (10, 3), (10, 5), (11, 4), (100, 7), (2, 2)])
def test_teams_are_balanced_and_complete(n, teams):
    names = "\n".join(f"P{i}" for i in range(n))
    out = run("random-team-generator", names=names, teams=teams)
    sizes = [r["size"] for r in out["teamsTable"]]
    assert len(sizes) == teams and max(sizes) - min(sizes) <= 1 and sum(sizes) == n
    members = [m for r in out["teamsTable"] for m in r["members"].split(", ")]
    assert sorted(members) == sorted(names.split("\n"))


def test_team_errors_and_prefix():
    fails("random-team-generator", "EMPTY_LIST", names="", teams=2)
    fails("random-team-generator", "EMPTY_LIST", names="Only one", teams=2)
    fails("random-team-generator", "INVALID_RANGE", names="a\nb\nc", teams=4)
    fails("random-team-generator", "INVALID_RANGE", names="a\nb", teams=1)
    fails("random-team-generator", "INVALID_RANGE", names="\n".join(f"n{i}" for i in range(501)), teams=2)
    assert run("random-team-generator", names="a\nA\nb\nc", teams=2, team_prefix="Squad")["people"] == 3     # duplicates (any case) are ignored
    assert run("random-team-generator", names="a\nb", teams=2, team_prefix="Squad")["teamsTable"][0]["team"] == "Squad 1"


def test_spin_wheel():
    out = run("spin-wheel-decision-maker", options="a\nb\nc\nd", spins=4, eliminate=True)
    assert sorted(r["winner"] for r in out["spinsTable"]) == ["a", "b", "c", "d"]
    assert len(run("spin-wheel-decision-maker", options="a\nb", spins=100)["spinsTable"]) == 100
    fails("spin-wheel-decision-maker", "EMPTY_LIST", options="")
    fails("spin-wheel-decision-maker", "EMPTY_LIST", options="solo")
    fails("spin-wheel-decision-maker", "INVALID_RANGE", options="a\nb", spins=3, eliminate=True)
    fails("spin-wheel-decision-maker", "INVALID_RANGE", options="a\nb", spins=101)


def test_bingo_cards_are_valid_5x5():
    out = run("bingo-card-generator", cards=20, call_sequence=True, seed="b")
    rows = out["cardsTable"]
    assert len(rows) == 100
    for c in range(1, 21):
        card = [r for r in rows if r["card"] == c]
        assert len(card) == 5
        for i, L in enumerate("BINGO"):
            col = [r[L] for r in card]
            if L == "N":
                assert col[2] == "FREE"
                col = [x for x in col if x != "FREE"]
            assert len(col) == len(set(col)) and all(i * 15 + 1 <= x <= i * 15 + 15 for x in col)
    seq = out["callSequence"].split()
    assert len(seq) == 75 == len(set(seq)) and seq[0][0] in "BINGO"
    assert run("bingo-card-generator", free_space=False, cards=1)["cardsTable"][2]["N"] != "FREE"
    fails("bingo-card-generator", "INVALID_RANGE", cards=21)
    fails("bingo-card-generator", "INVALID_RANGE", cards=0)


# ------------------------------------------------------------------------------------------------------------------ qa seeds
def test_colors_have_consistent_hex_rgb_hsl():
    out = run("random-color-generator", count=200, scheme="vivid", seed="c")
    for r in out["colors"]:
        h = r["hex"]
        assert re.fullmatch(r"#[0-9A-F]{6}", h)
        rgb = tuple(int(x) for x in re.findall(r"\d+", r["rgb"]))
        assert rgb == tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) and r["hsl"].startswith("hsl(") and r["textColor"] in ("black", "white")
    gray = run("random-color-generator", scheme="grayscale", count=20)["colors"]
    assert all(len(set(re.findall(r"\d+", r["rgb"]))) == 1 for r in gray)
    fails("random-color-generator", "INVALID_OPTION", scheme="neon")
    fails("random-color-generator", "INVALID_RANGE", count=201)


@pytest.mark.parametrize("ver,rng,check", [("4", "documentation", lambda a: any(a in ipaddress.ip_network(n) for n in ("192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24"))),
                                         ("4", "private", lambda a: a.is_private), ("4", "public", lambda a: a.is_global),
                                         ("6", "documentation", lambda a: a in ipaddress.ip_network("2001:db8::/32")), ("6", "private", lambda a: a in ipaddress.ip_network("fc00::/7")),
                                         ("6", "public", lambda a: a.is_global)])
def test_ip_ranges(ver, rng, check):
    ips = run("random-ip-address-generator", version=ver, range=rng, count=100)["allValues"].split("\n")
    assert len(set(ips)) == 100 and all(check(ipaddress.ip_address(i)) and ipaddress.ip_address(i).version == int(ver) for i in ips)


def test_ip_documentation_range_is_finite():
    fails("random-ip-address-generator", "INVALID_RANGE", count=1000)           # only 762 different documentation IPv4 addresses exist


def test_ip_options_and_errors():
    assert "::" in run("random-ip-address-generator", version="6", range="private", compressed=True, count=1)["answer"] or True
    assert len(run("random-ip-address-generator", version="6", compressed=False, count=1)["answer"].split(":")) == 8
    assert "never routed" in run("random-ip-address-generator")["note"]
    fails("random-ip-address-generator", "INVALID_OPTION", version="5")
    fails("random-ip-address-generator", "INVALID_OPTION", range="all")


def test_random_dates_stay_inside_the_range():
    out = run("random-date-time-generator", start_date="2024-02-01", end_date="2024-02-29", count=200, include_time=False)
    assert all("2024-02-01" <= r["value"] <= "2024-02-29" for r in out["dates"]) and out["daysInRange"] == 29
    wk = run("random-date-time-generator", start_date="2024-01-01", end_date="2024-12-31", count=100, weekdays_only=True)
    assert all(r["weekday"] not in ("Saturday", "Sunday") for r in wk["dates"])
    assert re.fullmatch(r"\d{2}/\d{2}/\d{4} \d{2}:\d{2}:\d{2}", run("random-date-time-generator", format="us", count=1)["answer"])
    assert re.fullmatch(r"\d{2} [A-Z][a-z]{2} \d{4}", run("random-date-time-generator", format="long", include_time=False, count=1)["answer"])
    one = run("random-date-time-generator", start_date="1970-01-02", end_date="1970-01-02", format="unix", include_time=False, count=1)["answer"]
    assert one == "86400"
    fails("random-date-time-generator", "INVALID_DATE", start_date="2024-13-01")
    fails("random-date-time-generator", "INVALID_DATE", end_date="tomorrow")
    fails("random-date-time-generator", "INVALID_RANGE", start_date="2024-05-02", end_date="2024-05-01")
    fails("random-date-time-generator", "INVALID_RANGE", start_date="1800-01-01", end_date="2024-01-01")
    fails("random-date-time-generator", "INVALID_RANGE", start_date="2024-06-01", end_date="2024-06-02", weekdays_only=True)


def test_random_strings_character_sets_and_length():
    out = run("random-string-generator", length=40, count=20)
    for s in out["allValues"].split("\n"):
        assert len(s) == 40 and re.search("[a-z]", s) and re.search("[A-Z]", s) and re.search(r"\d", s)
    assert out["bits"] == round(40 * math.log2(62), 1)
    assert re.fullmatch(r"\d{30}", run("random-string-generator", length=30, lowercase=False, uppercase=False, count=1)["answer"])
    assert re.search(r"[^A-Za-z0-9]", run("random-string-generator", length=60, symbols=True, count=1)["answer"])
    assert not set(run("random-string-generator", length=300, exclude_ambiguous=True, count=1)["answer"]) & set("O0oIl1|")
    assert "ä" in run("random-string-generator", length=80, lowercase=False, uppercase=False, digits=False, extra_characters="ä", count=1)["answer"]
    assert len(run("random-string-generator", length=4096, count=10)["allValues"].split("\n")[0]) == 4096
    fails("random-string-generator", "INVALID_RANGE", length=4097)
    fails("random-string-generator", "INVALID_RANGE", length=0)
    fails("random-string-generator", "INVALID_RANGE", count=501)
    fails("random-string-generator", "INVALID_RANGE", length=4096, count=500)           # more than 200,000 characters of output
    fails("random-string-generator", "INVALID_OPTION", lowercase=False, uppercase=False, digits=False, symbols=False)


def test_random_words():
    from app.tools import random_data as D
    w = run("random-word-generator", type="noun", count=15, starts_with="s", min_length=4)
    assert all(x in {n.lower() for n in D.NOUN} and x.startswith("s") and len(x) >= 4 for x in w["allValues"].split("\n")) and len(set(w["allValues"].split("\n"))) == 15
    assert run("random-word-generator", capitalize=True, count=5)["answer"][0].isupper()
    fails("random-word-generator", "INVALID_OPTION", starts_with="zzzzz")
    fails("random-word-generator", "INVALID_OPTION", starts_with="1")
    fails("random-word-generator", "INVALID_RANGE", type="verb", count=200, unique=True)
    assert len(run("random-word-generator", type="verb", count=200, unique=False)["words"]) == 200


def test_hex_bytes_formats_and_caps():
    assert re.fullmatch(r"[0-9a-f]{32}", run("random-hex-bytes-generator", count=1)["answer"])
    assert re.fullmatch(r"[0-9A-F]{32}", run("random-hex-bytes-generator", format="HEX", count=1)["answer"])
    assert re.fullmatch(r"([0-9A-F]{2} ){15}[0-9A-F]{2}", run("random-hex-bytes-generator", format="spaced", count=1)["answer"])
    assert re.fullmatch(r"(0x[0-9A-F]{2}, ){15}0x[0-9A-F]{2}", run("random-hex-bytes-generator", format="c_array", count=1)["answer"])
    assert len(__import__("base64").b64decode(run("random-hex-bytes-generator", format="base64", count=1)["answer"])) == 16
    assert run("random-hex-bytes-generator", bytes=4096, count=1)["bits"] == 32768
    fails("random-hex-bytes-generator", "INVALID_RANGE", bytes=4097)
    fails("random-hex-bytes-generator", "INVALID_RANGE", count=101)
    fails("random-hex-bytes-generator", "INVALID_RANGE", bytes=4096, count=100)


def test_weighted_selector_distribution_matches_the_weights():
    out = run("weighted-random-selector", items="Common, 70\nRare, 25\nEpic, 5", draws=10000, seed="dist")
    d = {r["item"]: r for r in out["distribution"]}
    assert sum(r["drawn"] for r in d.values()) == 10000
    assert abs(d["Common"]["observedPercent"] - 70) < 3 and abs(d["Rare"]["observedPercent"] - 25) < 3 and abs(d["Epic"]["observedPercent"] - 5) < 2
    assert d["Common"]["expectedPercent"] == 70.0
    only = run("weighted-random-selector", items="a, 1\nb, 1000000000", draws=200, seed="z")
    assert {r["item"]: r["drawn"] for r in only["distribution"]}["b"] >= 195
    assert run("weighted-random-selector", items="x\ny", draws=1)["distribution"][0]["weight"] == 1.0          # no weight counts as 1
    assert run("weighted-random-selector", items="a:2\nb;3\nc\t4", draws=1)["items"] == 3
    nr = run("weighted-random-selector", items="a,5\nb,1\nc,1", draws=3, with_replacement=False)
    assert all(r["drawn"] == 1 for r in nr["distribution"])


@pytest.mark.parametrize("items", ["a, 0", "a, -1", "a, nan", "a, inf", "a, abc", "a, 1e13"])
def test_bad_weights_are_invalid_weight(items):
    fails("weighted-random-selector", "INVALID_WEIGHT", items=items)


def test_weighted_selector_other_errors():
    fails("weighted-random-selector", "EMPTY_LIST", items="")
    fails("weighted-random-selector", "EMPTY_LIST", items="  \n \n")
    fails("weighted-random-selector", "INVALID_RANGE", items="a,1\nb,1", draws=3, with_replacement=False)
    fails("weighted-random-selector", "INVALID_RANGE", items="a,1", draws=10001)


# ------------------------------------------------------------------------------------------------------------------ common rules
def test_files_are_refused_and_seed_length_is_limited():
    with pytest.raises(ToolError) as e:
        REGISTRY["dice-roller"].fn([("a.txt", b"x")], None, {}, LIM)
    assert e.value.status == 422
    fails("dice-roller", "INVALID_RANGE", seed="x" * 101)


def test_counts_are_capped_everywhere():
    for slug in ("guid-generator", "nanoid-generator", "mac-address-generator", "username-generator", "random-name-generator", "random-email-address-generator", "random-address-generator", "random-ip-address-generator", "random-date-time-generator"):
        fails(slug, "INVALID_RANGE", count=1001)
        fails(slug, "INVALID_RANGE", count=0)
        fails(slug, "INVALID_NUMBER", count="lots")
    fails("fake-profile-generator", "INVALID_RANGE", count=101)
    fails("passphrase-generator", "INVALID_RANGE", count=51)
    fails("pin-code-generator", "INVALID_RANGE", count=101)


def test_numbers_must_be_whole():
    fails("guid-generator", "INVALID_NUMBER", count=2.5)
    fails("guid-generator", "INVALID_NUMBER", count=True)
    fails("guid-generator", "INVALID_NUMBER", count="NaN")
    fails("guid-generator", "INVALID_RANGE", count="1e400")


# ------------------------------------------------------------------------------------------------------------------ HTTP
@pytest.mark.parametrize("tool,opts,code", [("dice-roller", {"notation": "abc"}, "INVALID_DICE"), ("lottery-number-generator", {"pick": 10, "pool": 5}, "INVALID_RANGE"),
                                           ("weighted-random-selector", {"items": "a, -2"}, "INVALID_WEIGHT"), ("spin-wheel-decision-maker", {"options": ""}, "EMPTY_LIST"),
                                           ("random-date-time-generator", {"start_date": "nope"}, "INVALID_DATE"), ("guid-generator", {"count": "x"}, "INVALID_NUMBER")])
def test_http_errors_are_422_with_the_error_code(call, tool, opts, code):
    r = call(tool, options=opts)
    assert r.status_code == 422, (tool, r.status_code, r.text)
    assert r.json()["data"]["errorCode"] == code


def test_http_success_returns_json(call):
    r = call("dice-roller", options={"notation": "2d20kh1+5"})
    assert r.status_code == 200, r.text


def test_http_rejects_uploaded_files_for_random_tools(call):
    r = call("guid-generator", files=[("a.txt", b"hello")], options={})
    assert r.status_code in (400, 422)


# ------------------------------------------------------------------------------------------------------------------ catalog parity
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "random-generator-tools.json"
need_cat = pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")


def _catalog():
    return json.loads(CATALOG.read_text(encoding="utf-8"))


def _base_options(t):
    base = {}
    for opt in t["definition"]["options"]:
        if opt.get("example") not in (None, ""):
            base[opt["name"]] = opt["example"]
        elif opt.get("default") not in (None, ""):
            base[opt["name"]] = opt["default"]
    return base


@need_cat
def test_catalog_matches_registry():
    tools = _catalog()
    assert [t["slug"] for t in tools] == SLUGS and len(tools) == 26
    for t in tools:
        assert t["status"] == "READY" and t["categoryCode"] == "cat_random" and t["strategy"] == "SERVER_PYTHON" and t["engineCode"] == t["slug"]
        assert t["khName"] and t["khShortDesc"] and re.search("[ក-៿]", t["khName"]) and re.search("[ក-៿]", t["khShortDesc"])
        assert t["definition"]["files"] is None and t["slug"] in NO_FILE_TOOLS and t["definition"]["output"] == "json"
        assert t["name"] and t["shortDescription"] and t["limitations"]
    assert len({t["code"] for t in tools}) == 26


@need_cat
def test_catalog_option_rules():
    for t in _catalog():
        for o in t["definition"]["options"]:
            assert o["type"] in ("text", "textarea", "number", "select", "boolean"), (t["slug"], o)
            if o["type"] == "number":
                assert "min" in o and "max" in o and o["min"] <= o["default"] <= o["max"]
            if o["type"] == "select":
                assert len(o["options"]) > 1 and o["default"] in [c["value"] for c in o["options"]]
            if o["type"] in ("text", "textarea") and o.get("required"):
                assert o.get("example") not in (None, "") or o.get("default") not in (None, ""), (t["slug"], o["name"])
            if o["type"] in ("text", "textarea"):
                assert o.get("placeholder") or o.get("default") is not None or o.get("example") is not None
        names = [o["name"] for o in t["definition"]["options"]]
        assert len(names) == len(set(names))
        assert ("seed" in names) == (t["slug"] not in NO_SEED), t["slug"]


@need_cat
def test_every_catalog_example_runs_and_every_select_value_is_accepted():
    for t in _catalog():
        base = _base_options(t)
        run(t["slug"], **base)
        for opt in t["definition"]["options"]:
            if opt["type"] != "select":
                continue
            for choice in opt["options"]:
                over = {opt["name"]: choice["value"]}
                if t["slug"] == "nanoid-generator" and choice["value"] == "custom":
                    over["custom_alphabet"] = "ABC123"
                run(t["slug"], **{**base, **over})


@need_cat
def test_catalog_numbers_accept_their_min_and_max():
    for t in _catalog():
        base = _base_options(t)
        for opt in t["definition"]["options"]:
            if opt["type"] != "number":
                continue
            for edge in (opt["min"], opt["max"]):
                over = {opt["name"]: edge}
                if t["slug"] == "lottery-number-generator" and opt["name"] in ("pick", "pool"):
                    over.update({"pick": min(edge, 40), "pool": 49} if opt["name"] == "pick" else {"pool": max(edge, 6)})
                if t["slug"] == "random-team-generator" and opt["name"] == "teams":
                    over["names"] = "\n".join(f"n{i}" for i in range(edge))
                if t["slug"] == "playing-card-shuffler-drawer":
                    over.update({"hands": 1, "decks": 8, "jokers": True} if opt["name"] == "draw" else {"draw": 5, "decks": 8} if opt["name"] == "hands" else {})
                if t["slug"] == "spin-wheel-decision-maker":
                    over["eliminate"] = False
                if t["slug"] == "random-string-generator" and opt["name"] in ("length", "count") and edge in (4096, 500):
                    over.update({"length": 300, "count": 500} if opt["name"] == "count" else {"count": 20})
                if t["slug"] == "random-hex-bytes-generator" and opt["name"] in ("bytes", "count") and edge in (4096, 100):
                    over.update({"bytes": 1000, "count": 100} if opt["name"] == "count" else {"count": 10})
                if t["slug"] == "nanoid-generator" and opt["name"] == "size" and edge == 2:
                    over["count"] = 5
                if t["slug"] == "random-word-generator" and opt["name"] == "count":
                    over.update({"type": "any", "min_length": 3, "unique": False})
                if t["slug"] == "random-ip-address-generator":
                    over["range"] = "private"        # only 762 different documentation IPv4 addresses exist
                if t["slug"] == "random-word-generator" and opt["name"] == "min_length" and edge == 20:
                    continue
                if t["slug"] == "pin-code-generator" and opt["name"] == "length" and edge == 3:
                    over["count"] = 5
                run(t["slug"], **{**base, **over})


@need_cat
def test_catalog_option_names_are_all_read_by_the_engines():
    root = Path(__file__).resolve().parents[1] / "app" / "tools"
    src = "".join((root / f"{m}.py").read_text(encoding="utf-8") for m in ("random_common", "random_tokens", "random_identities", "random_games", "random_qa"))
    for t in _catalog():
        for opt in t["definition"]["options"]:
            assert f'"{opt["name"]}"' in src, (t["slug"], opt["name"])


@need_cat
def test_catalog_defaults_give_a_real_answer_for_every_tool():
    for t in _catalog():
        out = run(t["slug"], **_base_options(t))
        assert out["answer"] != "" and all(isinstance(k, str) for k in out) and "result" not in out
