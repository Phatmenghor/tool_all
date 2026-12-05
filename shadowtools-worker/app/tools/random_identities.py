"""Names, people, handles and identities (6 tools). Everything here is synthetic test data. An optional `seed` makes the output repeatable (testing only)."""
from __future__ import annotations

import datetime as dt
import json
import re

from . import random_common as rc
from .random_common import engine, err, ival, choice, flag, text, report, make_rng
from . import random_data as D

DOMAINS = ("example.com", "example.org", "example.net", "mail.example.com", "test.invalid")
GENDERS = ("any", "male", "female", "neutral")
ORIGINS = ("international", "khmer")


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def _meta(info: dict, extra: dict | None = None) -> dict:
    d = dict(info)
    d["dataType"] = rc.SYNTHETIC
    if extra:
        d.update(extra)
    return d


def _person(rng, gender: str, origin: str) -> dict:
    g = gender if gender != "any" else rng.choice(("male", "female", "neutral"))
    if origin == "khmer":
        first = rng.choice(D.KH_FIRST)
        last = rng.choice(D.KH_LAST)
        return {"first": first, "last": last, "middle": rng.choice(D.KH_MIDDLE), "gender": g}
    pool = D.FIRST_M if g == "male" else D.FIRST_F if g == "female" else D.FIRST_N
    return {"first": rng.choice(pool), "last": rng.choice(D.LAST), "middle": rng.choice(D.FIRST_N), "gender": g}


@engine
def username_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 10, 1, rc.MAX_ITEMS)
    style = choice(o, "style", ("adjective_noun", "noun_verb", "adjective_noun_number", "single_word"), "adjective_noun")
    sep = {"none": "", "dot": ".", "dash": "-", "underscore": "_"}[choice(o, "separator", ("none", "dot", "dash", "underscore"), "underscore")]
    maxlen = ival(o, "max_length", "max length", 20, 6, 32)
    lower = flag(o, "lowercase", True)

    def one():
        for _ in range(100):
            a, b = rng.choice(D.ADJ), rng.choice(D.NOUN)
            if style == "noun_verb":
                u = b + sep + rng.choice(D.VERB)
            elif style == "single_word":
                u = b + (str(rng.randrange(10, 1000)))
            elif style == "adjective_noun_number":
                u = a + sep + b + sep + str(rng.randrange(10, 1000))
            else:
                u = a + sep + b
            u = u.lower() if lower else u.title().replace(" ", "")
            if len(u) <= maxlen:
                return u
        raise err("INVALID_RANGE", "Could not make a username that short. Raise the max length.")
    names = rc.unique_fill(one, n, True, "usernames")
    rows = [{"no": i + 1, "username": u, "length": len(u)} for i, u in enumerate(names)]
    return report("username-generator", {"answer": names[0], "count": n, "style": style, **_meta(info), "allValues": "\n".join(names), "usernames": rows}, limits)


@engine
def random_name_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 10, 1, rc.MAX_ITEMS)
    gender = choice(o, "gender", GENDERS, "any")
    origin = choice(o, "origin", ORIGINS, "international")
    fmt = choice(o, "format", ("full", "first", "last", "first_middle_last", "last_first"), "full")
    names, rows = [], []
    for i in range(n):
        p = _person(rng, gender, origin)
        s = {"full": f"{p['first']} {p['last']}", "first": p["first"], "last": p["last"], "first_middle_last": f"{p['first']} {p['middle']} {p['last']}", "last_first": f"{p['last']} {p['first']}"}[fmt]
        names.append(s)
        rows.append({"no": i + 1, "name": s, "first": p["first"], "last": p["last"], "gender": p["gender"]})
    return report("random-name-generator", {"answer": names[0], "count": n, "gender": gender, "origin": origin, **_meta(info), "allValues": "\n".join(names), "names": rows}, limits)


def _profile(rng, gender, origin, domain, today):
    p = _person(rng, gender, origin)
    handle = f"{_slug(p['first'])}.{_slug(p['last'])}{rng.randrange(10, 100)}"
    age = rng.randrange(18, 80)
    born = today - dt.timedelta(days=age * 365 + rng.randrange(0, 365))
    return {
        "name": f"{p['first']} {p['last']}", "gender": p["gender"], "username": handle, "email": f"{handle}@{domain}",
        "phone": f"+1 555-01{rng.randrange(0, 100):02d}", "birthDate": born.isoformat(), "age": (today - born).days // 365,
        "job": rng.choice(D.JOBS), "address": f"{rng.randrange(1, 9999)} {rng.choice(D.STREET)} {rng.choice(D.STREET_TYPE)}, {rng.choice(D.CITY)}",
        "customerId": f"TEST-{rng.randrange(0, 10**8):08d}",
    }


@engine
def fake_profile_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 5, 1, 100)
    gender = choice(o, "gender", GENDERS, "any")
    origin = choice(o, "origin", ORIGINS, "international")
    domain = choice(o, "domain", DOMAINS, "example.com")
    today = dt.date(2026, 1, 1) if info.get("seedNote") else dt.date.today()
    profs = [_profile(rng, gender, origin, domain, today) for _ in range(n)]
    rows = [{"no": i + 1, **p} for i, p in enumerate(profs)]
    js = json.dumps(profs, indent=2, ensure_ascii=False)
    rc.check_output(len(js))
    return report("fake-profile-generator", {"answer": f"{profs[0]['name']} <{profs[0]['email']}>", "count": n, **_meta(info), "phoneNote": "Phone numbers use the reserved 555-01xx fictional range.",
                  "profilesJson": js, "profiles": rows}, limits)


@engine
def random_email_address_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 10, 1, rc.MAX_ITEMS)
    domain = choice(o, "domain", DOMAINS, "example.com")
    style = choice(o, "style", ("name", "username", "random_id", "plus_tag"), "name")

    def one():
        p = _person(rng, "any", "international")
        if style == "username":
            local = f"{rng.choice(D.ADJ)}{rng.choice(D.NOUN)}{rng.randrange(10, 100)}"
        elif style == "random_id":
            local = "user" + "".join(rng.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(8))
        elif style == "plus_tag":
            local = f"{_slug(p['first'])}.{_slug(p['last'])}+{rng.choice(D.NOUN)}"
        else:
            local = f"{_slug(p['first'])}.{_slug(p['last'])}{rng.randrange(1, 100)}"
        return f"{local}@{domain}"
    mails = rc.unique_fill(one, n, True, "e-mail addresses")
    rows = [{"no": i + 1, "email": m} for i, m in enumerate(mails)]
    return report("random-email-address-generator", {"answer": mails[0], "count": n, "domain": domain, **_meta(info),
                  "domainNote": "These domains are reserved for documentation and tests, so no mail can reach a real person.",
                  "allValues": "\n".join(mails), "emails": rows}, limits)


@engine
def random_company_brand_name_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 10, 1, rc.MAX_ITEMS)
    industry = choice(o, "industry", tuple(D.CO_SUFFIX), "any")
    style = choice(o, "style", ("compound", "word_suffix", "invented", "mixed"), "mixed")
    sfx = D.CO_SUFFIX[industry]

    def one():
        s = style if style != "mixed" else rng.choice(("compound", "word_suffix", "invented"))
        if s == "compound":
            return rng.choice(D.CO_WORD) + rng.choice(D.CO_WORD).lower()
        if s == "invented":
            return rng.choice(D.CO_PRE) + rng.choice(D.CO_PRE).lower()
        return f"{rng.choice(D.CO_WORD)} {rng.choice(sfx)}"
    names = rc.unique_fill(one, n, True, "names")
    rows = [{"no": i + 1, "name": s} for i, s in enumerate(names)]
    return report("random-company-brand-name-generator", {"answer": names[0], "count": n, "industry": industry, **_meta(info),
                  "trademarkNote": "Names are random ideas. Check trademarks and domain names before you use one.", "allValues": "\n".join(names), "names": rows}, limits)


@engine
def random_address_generator(o, limits):
    rng, info = make_rng(o)
    n = ival(o, "count", "count", 10, 1, rc.MAX_ITEMS)
    country = choice(o, "country", ("generic", "cambodia"), "generic")
    rows, lines = [], []
    for i in range(n):
        if country == "cambodia":
            street = f"St. {rng.randrange(1, 600)}"
            a = {"street": f"No. {rng.randrange(1, 300)}, {street}", "district": f"Example Khan {rng.randrange(1, 9)}", "city": "Sample City", "postalCode": f"12{rng.randrange(0, 1000):03d}", "country": "Cambodia (fictional)"}
        else:
            a = {"street": f"{rng.randrange(1, 9999)} {rng.choice(D.STREET)} {rng.choice(D.STREET_TYPE)}", "district": f"Unit {rng.randrange(1, 60)}", "city": rng.choice(D.CITY), "postalCode": f"{rng.randrange(10000, 99999)}", "country": "Exampleland (fictional)"}
        full = f"{a['street']}, {a['district']}, {a['city']} {a['postalCode']}, {a['country']}"
        rows.append({"no": i + 1, **a, "fullAddress": full})
        lines.append(full)
    return report("random-address-generator", {"answer": lines[0], "count": n, "country": country, **_meta(info),
                  "addressNote": "Streets, cities and postal codes are invented and may not exist. Do not use them to ship or register anything.", "allValues": "\n".join(lines), "addresses": rows}, limits)
