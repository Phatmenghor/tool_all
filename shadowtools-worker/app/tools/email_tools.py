"""Category 35: Email & Communication Tools (cat_email). 18 tools on the standard library (email, html, re, json), cryptography (public keys only) and beautifulsoup4.
No network access at all: nothing here looks up DNS, sends a message or opens a link. Every tool reads pasted text or an uploaded .eml and writes text."""
from __future__ import annotations

import base64
import csv
import hashlib
import html
import io
import json
import math
import re
from collections import Counter
from datetime import datetime, timedelta
from email import policy
from email.parser import BytesParser, Parser
from email.utils import getaddresses, parsedate_to_datetime
from urllib.parse import parse_qsl, quote, urlsplit

from . import xkit
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "email"
xkit.group_limits(CAT, {
    "dns": "Paste up to 200,000 characters. The tool only formats and checks text you give it. It never looks up DNS or contacts a mail server, so publish the record and test it with your DNS host afterwards.",
    "compose": "Fill in the fields. The result is plain text or HTML for you to copy. Nothing is sent and no link is opened.",
    "analyze": "Paste up to 200,000 characters, or upload an .eml file up to the size limit. The message is read in memory and never stored.",
})
_EMAIL = re.compile(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+")
_DOMAIN = re.compile(r"(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}")
_SPFDOM = re.compile(r"[A-Za-z0-9_](?:[A-Za-z0-9_.-]{0,250})\.[A-Za-z]{2,63}")
_HEX = re.compile(r"#[0-9A-Fa-f]{6}")
EML_FILE = xkit.files_spec("Email file (or paste the text below)", [".eml", ".txt"], 0, 1, None)
EML_REQ = xkit.files_spec("Email file", [".eml"], 1, 1, None)


def _emails(raw, label="addresses", cap=200):
    out = []
    for x in re.split(r"[,;\n]+", raw):
        x = x.strip()
        if not x:
            continue
        if not _EMAIL.fullmatch(x) or ".." in x:
            raise err("INVALID_EMAIL", f"'{x[:40]}' is not a valid email address in {label}.")
        out.append(x)
    if len(out) > cap:
        raise err("TOO_MANY_LINES", f"Use at most {cap} addresses in {label}.")
    return out


def _url(v, label, schemes=("http", "https")):
    v = v.strip()
    sp = urlsplit(v)
    if sp.scheme not in schemes or (sp.scheme in ("http", "https") and not sp.netloc) or re.search(r"[\s<>\"']", v):
        raise err("INVALID_URL", f"{label} must be a link starting with {' or '.join(s + '://' for s in schemes)} and have no spaces.")
    return v


def _color(v, label="The color"):
    v = v.strip()
    if not _HEX.fullmatch(v):
        raise err("INVALID_COLOR", f"{label} must look like #1A73E8.")
    return v


def _e(s):
    return html.escape(str(s), quote=True)


# ------------------------------------------------------------------ 1
_AUTH = re.compile(r"\b(spf|dkim|dmarc|arc)=(\w+)", re.I)


def _parse_headers(raw_bytes: bytes):
    msg = BytesParser(policy=policy.default).parsebytes(raw_bytes, headersonly=True)
    if not msg.keys():
        raise err("INVALID_EML", "No email headers were found. Paste lines like 'From: name@example.com' and 'Subject: ...'.")
    return msg


def _dom(addr):
    m = re.search(r"@([\w.-]+)", addr or "")
    return m.group(1).lower() if m else ""


@tool(CAT, "eml-raw-email-header-inspector", "analyze", "Raw Email Header Inspector", "ឧបករណ៍ត្រួតពិនិត្យ Header អ៊ីមែលដើម",
      "Read pasted raw email headers or an .eml file: sender, subject, every Received hop with delays, and the SPF, DKIM and DMARC results already written in the headers, with alignment checks.",
      "អាន header អ៊ីមែលដើមដែលបានបិទភ្ជាប់ ឬឯកសារ .eml៖ អ្នកផ្ញើ ប្រធានបទ Received hop នីមួយៗជាមួយការពន្យារ និងលទ្ធផល SPF DKIM DMARC ដែលមានរួចក្នុង header ជាមួយការពិនិត្យការតម្រឹម។",
      [area("headers", "Raw headers (or leave empty and upload an .eml)", "Received: from mail-a.example.net (mail-a.example.net [203.0.113.7])\n\tby mx.example.org with ESMTPS id abc123\n\tfor <bob@example.org>; Sat, 05 Dec 2026 10:00:05 +0000\nReceived: from [10.0.0.5] (host.example.net [198.51.100.9])\n\tby mail-a.example.net with ESMTPSA id xyz789; Sat, 05 Dec 2026 10:00:01 +0000\nAuthentication-Results: mx.example.org;\n\tspf=pass smtp.mailfrom=example.net;\n\tdkim=pass header.d=example.net;\n\tdmarc=pass header.from=example.net\nFrom: Alice <alice@example.net>\nTo: bob@example.org\nSubject: Quarterly report\nDate: Sat, 05 Dec 2026 10:00:00 +0000\nMessage-ID: <1234@example.net>\nReturn-Path: <alice@example.net>\nDKIM-Signature: v=1; a=rsa-sha256; d=example.net; s=mail; h=from:to:subject; bh=abc=; b=def=\n", required=False)], EML_FILE)
def eml_raw_email_header_inspector(p, files_in, limits):
    raw = files_in[0][1] if files_in else p["headers"].encode("utf-8", "replace")
    if not raw.strip():
        raise err("EMPTY_INPUT", "Paste the raw headers or upload an .eml file.")
    msg = _parse_headers(raw)
    g = lambda h: str(msg.get(h, "") or "")
    hops, prev = [], None
    for i, r in enumerate(reversed(msg.get_all("Received") or []), 1):
        r1 = re.sub(r"\s+", " ", str(r))
        fm, by, wi = re.search(r"\bfrom\s+(\S+)", r1), re.search(r"\bby\s+(\S+)", r1), re.search(r"\bwith\s+(\S+)", r1)
        ts, delay = "", ""
        if ";" in r1:
            try:
                dt = parsedate_to_datetime(r1.rsplit(";", 1)[1].strip())
                ts = dt.strftime("%Y-%m-%d %H:%M:%S %z")
                if prev is not None:
                    delay = int((dt - prev).total_seconds())
                prev = dt
            except (TypeError, ValueError):
                pass
        hops.append({"hop": i, "from": fm.group(1) if fm else "-", "by": by.group(1) if by else "-", "protocol": wi.group(1) if wi else "-", "time": ts or "-", "delaySeconds": delay if delay != "" else "-"})
    res = {}
    for h in msg.get_all("Authentication-Results") or []:
        for k, v in _AUTH.findall(str(h)):
            res.setdefault(k.lower(), v.lower())
    rs = g("Received-SPF")
    if "spf" not in res and rs:
        res["spf"] = rs.split()[0].lower()
    dk = [str(x) for x in msg.get_all("DKIM-Signature") or []]
    dkd = [m.group(1).lower() for x in dk for m in [re.search(r"\bd=([\w.-]+)", x)] if m]
    dks = [m.group(1) for x in dk for m in [re.search(r"\bs=([\w.-]+)", x)] if m]
    fdom, rp, rt = _dom(g("From")), _dom(g("Return-Path")), _dom(g("Reply-To"))
    notes = []
    if not res:
        notes.append("No Authentication-Results header. The receiving server did not record SPF, DKIM or DMARC.")
    for k in ("spf", "dkim", "dmarc"):
        if res.get(k) and res[k] != "pass":
            notes.append(f"{k.upper()} result is '{res[k]}', not pass.")
    if dkd and fdom and not any(fdom == d or fdom.endswith("." + d) for d in dkd):
        notes.append(f"DKIM signing domain ({', '.join(dkd)}) does not align with the From domain ({fdom}).")
    if rp and fdom and rp != fdom and not rp.endswith("." + fdom) and not fdom.endswith("." + rp):
        notes.append(f"Return-Path domain ({rp}) differs from the From domain ({fdom}). That is normal for mailing services but important for SPF alignment.")
    if rt and fdom and rt != fdom:
        notes.append(f"Reply-To domain ({rt}) differs from the From domain ({fdom}).")
    slow = [h for h in hops if isinstance(h["delaySeconds"], int) and h["delaySeconds"] > 300]
    if slow:
        notes.append(f"{len(slow)} hop(s) took over 5 minutes.")
    total = ""
    times = [h["time"] for h in hops if h["time"] != "-"]
    if len(times) >= 2:
        a, b = datetime.strptime(times[0], "%Y-%m-%d %H:%M:%S %z"), datetime.strptime(times[-1], "%Y-%m-%d %H:%M:%S %z")
        total = int((b - a).total_seconds())
    d = {"answer": f"{len(hops)} hop(s); SPF {res.get('spf', 'n/a')}, DKIM {res.get('dkim', 'n/a')}, DMARC {res.get('dmarc', 'n/a')}", "from": g("From"), "to": g("To"), "subject": g("Subject"), "date": g("Date"), "messageId": g("Message-ID"), "returnPath": g("Return-Path") or "-", "replyTo": g("Reply-To") or "-",
         "spf": res.get("spf", "not recorded"), "dkim": res.get("dkim", "not recorded"), "dmarc": res.get("dmarc", "not recorded"), "dkimSigningDomain": ", ".join(dkd) or "-", "dkimSelector": ", ".join(dks) or "-", "totalTransitSeconds": total if total != "" else "-", "hops": hops}
    d["notes"] = "\n".join(notes) or "(no problems found in the headers)"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 2
def _spf_clean(rec):
    return re.sub(r'"\s*"', "", rec.strip()).strip('"').strip()


def _spf_analyze(rec):
    terms = rec.split()
    if not terms or terms[0].lower() != "v=spf1":
        raise err("INVALID_SPF", "An SPF record must start with v=spf1.")
    look, notes, parts, seen_all = 0, [], [], False
    for t in terms[1:]:
        q = t[0] if t[0] in "+-~?" else ""
        body = t[len(q):]
        name = re.split(r"[:=/]", body, 1)[0].lower()
        if seen_all:
            notes.append(f"'{t}' comes after 'all' and is ignored.")
        if name in ("include", "a", "mx", "ptr", "exists", "redirect"):
            look += 1
            parts.append({"term": t, "type": name, "lookups": 1})
            if name == "ptr":
                notes.append("ptr is discouraged (RFC 7208) because it is slow and unreliable.")
            if name in ("include", "redirect", "exists") and ":" not in t and "=" not in t:
                notes.append(f"'{t}' needs a domain.")
        elif name in ("ip4", "ip6"):
            parts.append({"term": t, "type": name, "lookups": 0})
            val = body.split(":", 1)[1] if ":" in body else ""
            import ipaddress
            try:
                ipaddress.ip_network(val, strict=False)
            except ValueError:
                notes.append(f"'{t}' does not contain a valid {name.upper()} address or range.")
        elif name == "all":
            seen_all = True
            parts.append({"term": t, "type": "all", "lookups": 0})
            if q in ("", "+"):
                notes.append("'+all' (or plain 'all') allows anyone to send as your domain. Use ~all or -all.")
        elif name in ("exp", "v"):
            parts.append({"term": t, "type": name, "lookups": 0})
        else:
            notes.append(f"'{t}' is not a known SPF term.")
    if not seen_all and not any(x["type"] == "redirect" for x in parts):
        notes.append("There is no 'all' at the end, so unlisted senders get a neutral result. Add ~all or -all.")
    if look > 10:
        notes.append(f"{look} DNS lookups are visible, which is over the limit of 10 (RFC 7208). Receivers will return PermError.")
    elif look >= 8:
        notes.append(f"{look} of 10 lookups used. The include: targets can add more that cannot be counted here.")
    if len(rec) > 450:
        notes.append("The record is longer than 450 characters. Keep it under about 450 so it fits one UDP DNS response.")
    return look, parts, notes


@tool(CAT, "spf-dns-record-builder-checker", "dns", "SPF Record Builder & Checker", "ឧបករណ៍បង្កើត និងពិនិត្យ SPF Record",
      "Build a v=spf1 TXT record from IPs, includes and a final policy, or check an existing one. Counts the DNS lookup mechanisms and flags the 10-lookup limit, ptr, +all and bad terms.",
      "បង្កើតកំណត់ត្រា TXT v=spf1 ពី IP include និងគោលការណ៍ចុងក្រោយ ឬពិនិត្យកំណត់ត្រាដែលមាន។ រាប់យន្តការ DNS lookup ហើយបង្ហាញដែនកំណត់ 10 ptr +all និងពាក្យមិនត្រឹមត្រូវ។",
      [sel("mode", "Do", "build", [("build", "Build a record"), ("check", "Check an existing record")]), area("ip4", "IPv4 addresses or ranges (build, one per line)", "203.0.113.0/24\n198.51.100.7", required=False), area("ip6", "IPv6 addresses or ranges (build)", "2001:db8::/32", required=False),
       area("include", "Include domains (build)", "_spf.google.com\nspf.protection.outlook.com", required=False), boolean("use_a", "Allow the domain's A record (a)", False), boolean("use_mx", "Allow the domain's MX servers (mx)", True), sel("all", "Ending policy", "~all", [("-all", "-all (reject others)"), ("~all", "~all (soft fail others)"), ("?all", "?all (neutral)")]),
       text("redirect", "redirect= domain (replaces the ending policy)", "", "_spf.example.com", ""), text("record", "Record to check", "v=spf1 ip4:203.0.113.0/24 include:_spf.google.com include:spf.protection.outlook.com mx ~all", "v=spf1 include:_spf.google.com ~all", "v=spf1 ip4:203.0.113.0/24 include:_spf.google.com include:spf.protection.outlook.com mx ~all")])
def spf_dns_record_builder_checker(p, files_in, limits):
    if p["mode"] == "check":
        rec = _spf_clean(p["record"])
        if not rec:
            raise err("EMPTY_INPUT", "Please paste the SPF record.")
        if rec.lower().count("v=spf1") > 1:
            raise err("MULTIPLE_SPF", "More than one v=spf1 was found. A domain may have only one SPF record.")
    else:
        t = ["v=spf1"]
        for x in lines_of(p["ip4"], cap=200):
            t.append("ip4:" + x)
        for x in lines_of(p["ip6"], cap=200):
            t.append("ip6:" + x)
        for x in lines_of(p["include"], cap=50):
            if not _SPFDOM.fullmatch(x):
                raise err("INVALID_DOMAIN", f"'{x[:40]}' is not a valid domain for include.")
            t.append("include:" + x)
        if p["use_a"]:
            t.append("a")
        if p["use_mx"]:
            t.append("mx")
        rd = p["redirect"].strip()
        if rd:
            if not _SPFDOM.fullmatch(rd):
                raise err("INVALID_DOMAIN", "The redirect domain is not valid.")
            t.append("redirect=" + rd)
        else:
            t.append(p["all"])
        rec = " ".join(t)
    look, parts, notes = _spf_analyze(rec)
    chunks = [rec[i:i + 255] for i in range(0, len(rec), 255)]
    return rep(p, {"answer": f"{look} of 10 DNS lookups used" + (" - OVER THE LIMIT" if look > 10 else ""), "record": rec, "length": len(rec), "dnsLookups": look, "overLimit": "yes" if look > 10 else "no", "txtValue": " ".join(f'"{c}"' for c in chunks) if len(chunks) > 1 else rec,
                   "hostName": "@ (your domain)", "recordType": "TXT", "terms": parts, "notes": "\n".join(notes) or "(no problems found)"}, limits)


# ------------------------------------------------------------------ 3
_DM_TAGS = ("v", "p", "sp", "pct", "rua", "ruf", "adkim", "aspf", "fo", "ri", "rf", "np")


def _dmarc_check(tags):
    notes = []
    if tags.get("v") != "DMARC1":
        notes.append("The first tag must be v=DMARC1.")
    if tags.get("p") not in ("none", "quarantine", "reject"):
        notes.append("p= is required and must be none, quarantine or reject.")
    if tags.get("sp") and tags["sp"] not in ("none", "quarantine", "reject"):
        notes.append("sp= must be none, quarantine or reject.")
    if "pct" in tags and not (tags["pct"].isdigit() and 0 <= int(tags["pct"]) <= 100):
        notes.append("pct= must be a number from 0 to 100.")
    for k in ("adkim", "aspf"):
        if k in tags and tags[k] not in ("r", "s"):
            notes.append(f"{k}= must be r (relaxed) or s (strict).")
    for k in ("rua", "ruf"):
        for u in [x.strip() for x in tags.get(k, "").split(",") if x.strip()]:
            if not re.fullmatch(r"mailto:[^\s,;!]+@[^\s,;!]+(![0-9]+[kmgt]?)?", u, re.I):
                notes.append(f"{k}= value '{u[:40]}' must be a mailto: address.")
    if "fo" in tags and not re.fullmatch(r"[01ds](:[01ds])*", tags["fo"]):
        notes.append("fo= must be 0, 1, d or s (joined by :).")
    for k in tags:
        if k not in _DM_TAGS:
            notes.append(f"Unknown tag '{k}'.")
    if tags.get("p") == "none":
        notes.append("p=none only monitors. Move to quarantine and then reject once your reports look clean.")
    if tags.get("pct", "100") != "100" and tags.get("p") != "none":
        notes.append(f"pct={tags['pct']} applies the policy to only part of your mail.")
    if "rua" not in tags:
        notes.append("No rua= address, so you will not receive aggregate reports.")
    return notes


@tool(CAT, "dmarc-dns-record-builder-parser", "dns", "DMARC Record Builder & Parser", "ឧបករណ៍បង្កើត និងវិភាគ DMARC Record",
      "Build a v=DMARC1 TXT record from simple choices or parse an existing record, with checks for p, sp, pct, rua, ruf, adkim, aspf and fo.",
      "បង្កើតកំណត់ត្រា TXT v=DMARC1 ពីជម្រើសសាមញ្ញ ឬវិភាគកំណត់ត្រាដែលមាន ជាមួយការពិនិត្យ p sp pct rua ruf adkim aspf និង fo។",
      [sel("mode", "Do", "build", [("build", "Build a record"), ("parse", "Parse an existing record")]), text("domain", "Your domain", "example.com", "example.com", "example.com"), sel("policy", "Policy (p)", "quarantine", [("none", "none (monitor)"), ("quarantine", "quarantine"), ("reject", "reject")]), sel("sp", "Subdomain policy (sp)", "", [("", "Same as p"), ("none", "none"), ("quarantine", "quarantine"), ("reject", "reject")]),
       num("pct", "Percent of mail the policy applies to (pct)", 100, 0, 100), text("rua", "Aggregate report addresses (rua, comma separated)", "dmarc@example.com", "dmarc@example.com", "dmarc@example.com"), text("ruf", "Forensic report addresses (ruf, optional)", "", "forensic@example.com", "forensic@example.com"),
       sel("adkim", "DKIM alignment (adkim)", "r", [("r", "relaxed"), ("s", "strict")]), sel("aspf", "SPF alignment (aspf)", "r", [("r", "relaxed"), ("s", "strict")]), text("fo", "Failure options (fo, optional)", "", "1", "1"),
       text("record", "Record to parse", "v=DMARC1; p=reject; sp=quarantine; pct=50; rua=mailto:dmarc@example.com; adkim=s; aspf=r", "v=DMARC1; p=none; rua=mailto:...", "v=DMARC1; p=reject; sp=quarantine; pct=50; rua=mailto:dmarc@example.com; adkim=s; aspf=r")])
def dmarc_dns_record_builder_parser(p, files_in, limits):
    if p["mode"] == "parse":
        rec = _spf_clean(p["record"])
        tags = {}
        for part in rec.split(";"):
            if part.strip():
                if "=" not in part:
                    raise err("INVALID_DMARC", f"'{part.strip()[:30]}' is not a tag=value pair.")
                k, _, v = part.partition("=")
                tags[k.strip().lower()] = v.strip()
        if not tags:
            raise err("EMPTY_INPUT", "Please paste the DMARC record.")
    else:
        dom = p["domain"].strip()
        if not _DOMAIN.fullmatch(dom):
            raise err("INVALID_DOMAIN", "Enter your domain like example.com.")
        tags = {"v": "DMARC1", "p": p["policy"]}
        if p["sp"]:
            tags["sp"] = p["sp"]
        if p["pct"] != 100:
            tags["pct"] = str(p["pct"])
        for k, lab in (("rua", "rua"), ("ruf", "ruf")):
            addrs = _emails(p[k].replace(",", "\n"), lab, 10)
            if addrs:
                tags[k] = ",".join("mailto:" + a for a in addrs)
        if p["adkim"] != "r":
            tags["adkim"] = "s"
        if p["aspf"] != "r":
            tags["aspf"] = "s"
        if p["fo"].strip():
            tags["fo"] = p["fo"].strip()
    notes = _dmarc_check(tags)
    rec_out = "; ".join(f"{k}={v}" for k, v in tags.items())
    d = {"answer": ("Record built" if p["mode"] == "build" else "Record parsed") + f": policy {tags.get('p', '?')}", "record": rec_out, "recordType": "TXT", "hostName": "_dmarc." + (p["domain"].strip() if p["mode"] == "build" else "your-domain"), "valid": "yes" if not [n for n in notes if not n.startswith(("p=none", "pct=", "No rua"))] else "no",
         "tags": [{"tag": k, "value": v} for k, v in tags.items()], "notes": "\n".join(notes) or "(no problems found)"}
    return rep(p, d, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "dkim-dns-record-formatter", "dns", "DKIM DNS Record Formatter", "ឧបករណ៍រៀបចំ DKIM DNS Record",
      "Turn a DKIM public key (PEM or plain base64) into a v=DKIM1 TXT record, check the key size, and split long values into 255-character quoted chunks. A private key is refused.",
      "បំលែងកូនសោសាធារណៈ DKIM (PEM ឬ base64 ធម្មតា) ទៅជាកំណត់ត្រា TXT v=DKIM1 ពិនិត្យទំហំកូនសោ ហើយបំបែកតម្លៃវែងជាបំណែក 255 តួអក្សរ។ កូនសោឯកជនត្រូវបានបដិសេធ។",
      [text("selector", "Selector", "mail2026", "mail2026", "mail2026"), text("domain", "Domain", "example.com", "example.com", "example.com"), sel("key_type", "Key type", "rsa", [("rsa", "RSA"), ("ed25519", "Ed25519")]),
       area("public_key", "Public key (PEM or base64)", "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAl1gfi9fROj5C9Qc9i+OK+WzGIkXfNEZfSZmxmeYRfVWiu5Y8HAnAzY0ClGdqGH0FbtAgO8IQFwAWnx4B3naYXvlqhjh/7jd2Kohvmnp3+sZY0F2YFTsGurcTpffR4JW8V/qNBTnWZKX5uaGZdHmJth9E1y3ygthJazEyyDBwJGfmcCgLq1bFc/VGzqWFyJr87lg3MIJt6yUel4hV/+PnZMp9WsMejDq2ZFMxXMK9WkfrDivUzLoeeMgmsK6r9uKX/b52bQL8vL9Zp01PKChY7CVrpU7NWQQf9u2qMiWgMhBbSj14C2a8dnrLBSSnm4QZucRBQnEJH58DONpLLbK4zwIDAQAB\n-----END PUBLIC KEY-----"),
       boolean("testing", "Testing mode (t=y)", False), boolean("strict", "Do not allow subdomains (t=s)", False)])
def dkim_dns_record_formatter(p, files_in, limits):
    raw = p["public_key"]
    if re.search(r"PRIVATE KEY", raw):
        raise err("PRIVATE_KEY_PASTED", "That is a PRIVATE key. Never paste it anywhere. Use the public key only (BEGIN PUBLIC KEY).")
    sel_, dom = p["selector"].strip(), p["domain"].strip()
    if not re.fullmatch(r"[A-Za-z0-9]([A-Za-z0-9._-]{0,61}[A-Za-z0-9])?", sel_):
        raise err("INVALID_SELECTOR", "The selector may use letters, numbers, dots and dashes.")
    if not _DOMAIN.fullmatch(dom):
        raise err("INVALID_DOMAIN", "Enter your domain like example.com.")
    b64 = re.sub(r"-----(BEGIN|END)[ A-Z]*-----|\s", "", raw)
    try:
        der = base64.b64decode(b64, validate=True)
    except ValueError:
        raise err("INVALID_KEY", "The key is not valid base64.") from None
    notes, info = [], ""
    if p["key_type"] == "rsa":
        from cryptography.hazmat.primitives.asymmetric import rsa
        from cryptography.hazmat.primitives.serialization import load_der_public_key
        try:
            k = load_der_public_key(der)
        except ValueError:
            raise err("INVALID_KEY", "This is not a valid RSA public key (expected a SubjectPublicKeyInfo / BEGIN PUBLIC KEY block).") from None
        if not isinstance(k, rsa.RSAPublicKey):
            raise err("INVALID_KEY", "This is not an RSA key. Choose Ed25519 as the key type if it is one.")
        bits = k.key_size
        info = f"RSA {bits} bits"
        if bits < 1024:
            raise err("KEY_TOO_SMALL", f"A {bits}-bit RSA key is too weak. Use at least 1024, preferably 2048 bits.")
        if bits < 2048:
            notes.append("1024-bit keys are weak. Use 2048 bits if your DNS host allows long TXT records.")
        pval = b64
    else:
        raw32 = der[-32:] if len(der) in (44, 32) else None
        if len(der) == 44 and der[:12] == bytes.fromhex("302a300506032b6570032100"):
            raw32 = der[12:]
        if raw32 is None or len(raw32) != 32:
            raise err("INVALID_KEY", "An Ed25519 public key is 32 bytes (44 base64 characters, or a PEM block).")
        info, pval = "Ed25519 256 bits", base64.b64encode(raw32).decode()
    flags = [f for f, on in (("y", p["testing"]), ("s", p["strict"])) if on]
    rec = f"v=DKIM1; k={p['key_type']}; " + (f"t={':'.join(flags)}; " if flags else "") + f"p={pval}"
    chunks = [rec[i:i + 255] for i in range(0, len(rec), 255)]
    if p["testing"]:
        notes.append("t=y tells receivers you are testing. Remove it when DKIM works.")
    return rep(p, {"answer": f"{info}; {len(chunks)} TXT string(s)", "hostName": f"{sel_}._domainkey.{dom}", "recordType": "TXT", "keyInfo": info, "recordLength": len(rec), "txtValue": rec, "needsChunks": "yes" if len(chunks) > 1 else "no",
                   "quotedChunks": " ".join(f'"{c}"' for c in chunks), "bindZoneLine": f'{sel_}._domainkey IN TXT ( ' + " ".join(f'"{c}"' for c in chunks) + " )", "notes": "\n".join(notes) or "(no problems found)"}, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "mailto-link-builder", "compose", "mailto Link Builder", "ឧបករណ៍បង្កើតតំណ mailto",
      "Build a correctly encoded mailto: link and an HTML anchor from To, CC, BCC, Subject and Body, with checks for bad addresses and header injection.",
      "បង្កើតតំណ mailto: ដែលអ៊ិនកូដត្រឹមត្រូវ និង HTML anchor ពី To CC BCC Subject និង Body ជាមួយការពិនិត្យអាសយដ្ឋានមិនត្រឹមត្រូវ និង header injection។",
      [text("to", "To (comma separated)", "support@example.com", "name@example.com", "support@example.com"), text("cc", "CC", "boss@example.com", "", "boss@example.com"), text("bcc", "BCC", "", "", "archive@example.com"), text("subject", "Subject", "Order #1234 question", "Hello", "Order #1234 question"),
       area("body", "Body", "Hello,\n\nI have a question about my order & delivery.\n\nThanks!", required=False), text("label", "Link text", "Email support", "Email us", "Email support")])
def mailto_link_builder(p, files_in, limits):
    to, cc, bcc = _emails(p["to"], "To"), _emails(p["cc"], "CC"), _emails(p["bcc"], "BCC")
    if not (to or cc or bcc):
        raise err("EMPTY_INPUT", "Enter at least one recipient.")
    if re.search(r"[\r\n]", p["subject"]):
        raise err("HEADER_INJECTION", "The subject must be a single line.")
    enc = lambda s: quote(s.replace("\r\n", "\n").replace("\n", "\r\n"), safe="")
    qs = []
    for k, v in (("cc", ",".join(cc)), ("bcc", ",".join(bcc)), ("subject", p["subject"]), ("body", p["body"])):
        if v:
            qs.append(f"{k}={enc(v)}")
    url = "mailto:" + ",".join(quote(a, safe="@") for a in to) + (("?" + "&".join(qs)) if qs else "")
    notes = []
    if len(url) > 2000:
        notes.append("The link is longer than 2,000 characters. Some mail apps and browsers cut it off.")
    if bcc:
        notes.append("BCC in a link is visible to anyone who reads the page source.")
    return rep(p, {"answer": f"mailto link with {len(to) + len(cc) + len(bcc)} recipient(s), {len(url)} characters", "url": url, "html": f'<a href="{_e(url)}">{_e(p["label"] or "Email us")}</a>', "length": len(url), "notes": "\n".join(notes) or "(none)"}, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "html-email-signature-generator", "compose", "HTML Email Signature Generator", "ឧបករណ៍បង្កើតហត្ថលេខាអ៊ីមែល HTML",
      "Generate a table-based HTML email signature with inline styles that works in Gmail and Outlook, plus a plain-text version. Logo, brand color and links are optional.",
      "បង្កើតហត្ថលេខាអ៊ីមែល HTML បែបតារាងជាមួយស្ទីលក្នុងបន្ទាត់ ដែលដំណើរការក្នុង Gmail និង Outlook ព្រមទាំងកំណែអត្ថបទធម្មតា។ ឡូហ្គោ ពណ៌ម៉ាក និងតំណជាជម្រើស។",
      [text("name", "Full name", "Dara Sok", "Dara Sok", "Dara Sok"), text("title", "Job title", "Operations Manager", "Operations Manager", "Operations Manager"), text("company", "Company", "Shadow Tools Co.", "Company", "Shadow Tools Co."), text("phone", "Phone", "+855 12 345 678", "+855 12 345 678", "+855 12 345 678"),
       text("email", "Email", "dara@example.com", "name@example.com", "dara@example.com"), text("website", "Website", "https://example.com", "https://example.com", "https://example.com"), text("address", "Address", "Phnom Penh, Cambodia", "", "Phnom Penh, Cambodia"), text("logo", "Logo image URL (https)", "", "https://example.com/logo.png", "https://example.com/logo.png"),
       text("color", "Brand color", "#1A73E8", "#1A73E8", "#1A73E8"), area("links", "Social links (label | url, one per line)", "LinkedIn | https://linkedin.com/in/example\nTelegram | https://t.me/example", required=False)])
def html_email_signature_generator(p, files_in, limits):
    col = _color(p["color"])
    if not p["name"].strip():
        raise err("EMPTY_INPUT", "Please enter a name.")
    em = p["email"].strip()
    if em and not _EMAIL.fullmatch(em):
        raise err("INVALID_EMAIL", "The email address is not valid.")
    web = _url(p["website"], "The website") if p["website"].strip() else ""
    logo = _url(p["logo"], "The logo URL", ("https",)) if p["logo"].strip() else ""
    socials = []
    for ln in lines_of(p["links"], cap=10):
        lab, _, u = ln.partition("|")
        socials.append((lab.strip(), _url(u, f"The link for {lab.strip()[:20]}")))
    st = "font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;color:#333333;"
    rows = [f'<tr><td style="{st}font-size:16px;font-weight:bold;color:#111111;padding:0 0 2px 0;">{_e(p["name"].strip())}</td></tr>']
    tc = " | ".join(x.strip() for x in (p["title"], p["company"]) if x.strip())
    if tc:
        rows.append(f'<tr><td style="{st}color:{col};padding:0 0 6px 0;">{_e(tc)}</td></tr>')
    if p["phone"].strip():
        rows.append(f'<tr><td style="{st}">T: <a href="tel:{_e(re.sub(r"[^0-9+]", "", p["phone"]))}" style="color:#333333;text-decoration:none;">{_e(p["phone"].strip())}</a></td></tr>')
    if em:
        rows.append(f'<tr><td style="{st}">E: <a href="mailto:{_e(em)}" style="color:{col};text-decoration:none;">{_e(em)}</a></td></tr>')
    if web:
        rows.append(f'<tr><td style="{st}">W: <a href="{_e(web)}" style="color:{col};text-decoration:none;">{_e(re.sub(r"^https?://", "", web))}</a></td></tr>')
    if p["address"].strip():
        rows.append(f'<tr><td style="{st}">{_e(p["address"].strip())}</td></tr>')
    if socials:
        rows.append(f'<tr><td style="{st}padding-top:6px;">' + " &middot; ".join(f'<a href="{_e(u)}" style="color:{col};text-decoration:none;">{_e(l)}</a>' for l, u in socials) + "</td></tr>")
    inner = f'<table cellpadding="0" cellspacing="0" border="0" role="presentation"><tbody>{"".join(rows)}</tbody></table>'
    logo_td = f'<td valign="top" style="padding:0 16px 0 0;"><img src="{_e(logo)}" alt="{_e(p["company"].strip() or p["name"].strip())}" width="90" style="display:block;border:0;max-width:90px;height:auto;"></td>' if logo else ""
    sig = f'<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="max-width:600px;"><tbody><tr>{logo_td}<td valign="top" style="border-left:3px solid {col};padding:0 0 0 14px;">{inner}</td></tr></tbody></table>'
    plain = "\n".join(x for x in ["-- ", p["name"].strip(), tc, f"T: {p['phone'].strip()}" if p["phone"].strip() else "", f"E: {em}" if em else "", f"W: {web}" if web else "", p["address"].strip()] + [f"{l}: {u}" for l, u in socials] if x)
    return rep(p, {"answer": "HTML and plain-text signature", "html": sig, "plainText": plain, "htmlLength": len(sig), "note": "Many clients block images until the reader allows them, so the text must still work without the logo. Host the logo on https."}, limits)


# ------------------------------------------------------------------ 7
@tool(CAT, "transactional-email-inline-html-starter", "compose", "Transactional Email HTML Starter", "ឧបករណ៍ចាប់ផ្តើមអ៊ីមែល HTML ប្រតិបត្តិការ",
      "Build a responsive, table-based transactional email (receipt, reset, welcome) with inline CSS, a hidden preheader, a button and a footer, plus a plain-text twin.",
      "បង្កើតអ៊ីមែលប្រតិបត្តិការ (បង្កាន់ដៃ កំណត់ពាក្យសម្ងាត់ថ្មី ស្វាគមន៍) បែបតារាងឆ្លើយតប ជាមួយ CSS ក្នុងបន្ទាត់ preheader ដែលលាក់ ប៊ូតុង និងបាតទំព័រ ព្រមទាំងកំណែអត្ថបទធម្មតា។",
      [sel("kind", "Template", "reset", [("reset", "Password reset"), ("welcome", "Welcome"), ("receipt", "Receipt")]), text("brand", "Brand name", "Shadow Tools", "Brand", "Shadow Tools"), text("preheader", "Preheader (inbox preview text)", "Use this link within 30 minutes", "", "Use this link within 30 minutes"),
       text("heading", "Heading", "Reset your password", "", "Reset your password"), area("body", "Message (blank line = new paragraph)", "Hi Dara,\n\nWe received a request to reset your password. Click the button below to choose a new one.\n\nIf you did not ask for this, you can ignore this email."),
       text("button_text", "Button text", "Reset password", "", "Reset password"), text("button_url", "Button link", "https://example.com/reset?token=abc", "https://", "https://example.com/reset?token=abc"), text("color", "Button color", "#1A73E8", "#1A73E8", "#1A73E8"), text("footer", "Footer text", "Shadow Tools Co., Phnom Penh, Cambodia", "", "Shadow Tools Co., Phnom Penh, Cambodia")])
def transactional_email_inline_html_starter(p, files_in, limits):
    col, url = _color(p["color"]), _url(p["button_url"], "The button link")
    paras = [x.strip() for x in re.split(r"\n\s*\n", p["body"]) if x.strip()]
    if not paras:
        raise err("EMPTY_INPUT", "Please write the message.")
    st = "font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#333333;"
    ps = "".join(f'<p style="margin:0 0 16px 0;{st}">{_e(x).replace(chr(10), "<br>")}</p>' for x in paras)
    pre = f'<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#ffffff;">{_e(p["preheader"])}</div>'
    btn = f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px 0;"><tr><td bgcolor="{col}" style="border-radius:6px;"><a href="{_e(url)}" style="display:inline-block;padding:12px 24px;{st}font-weight:bold;color:#ffffff;text-decoration:none;">{_e(p["button_text"])}</a></td></tr></table>'
    doc = (f'<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting"><title>{_e(p["heading"] or p["brand"])}</title></head>\n'
           f'<body style="margin:0;padding:0;background:#f4f4f5;">{pre}\n<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f4f5"><tr><td align="center" style="padding:24px 12px;">\n'
           f'<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;"><tr><td style="padding:32px;">\n'
           f'<p style="margin:0 0 24px 0;{st}font-size:14px;font-weight:bold;color:{col};">{_e(p["brand"])}</p>\n<h1 style="margin:0 0 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:30px;color:#111111;">{_e(p["heading"])}</h1>\n{ps}\n{btn}\n'
           f'<p style="margin:0;{st}font-size:12px;line-height:18px;color:#888888;">{_e(p["footer"])}</p>\n</td></tr></table>\n</td></tr></table>\n</body></html>')
    plain = f"{p['brand']}\n\n{p['heading']}\n\n" + "\n\n".join(paras) + f"\n\n{p['button_text']}: {url}\n\n{p['footer']}"
    return rep(p, {"answer": f"HTML ({len(doc)} characters) and plain text", "html": doc, "plainText": plain, "note": "Always send the plain-text part as well (multipart/alternative). Test in Gmail, Outlook and a phone before sending."}, limits)


# ------------------------------------------------------------------ 8
_SPAMW = ["free", "winner", "congratulations", "act now", "limited time", "urgent", "100%", "guarantee", "risk-free", "no obligation", "click here", "buy now", "order now", "cash", "earn money", "make money", "credit card", "bonus", "prize", "cheap", "discount", "viagra", "lottery", "no cost", "double your", "once in a lifetime", "apply now", "dear friend", "this isn't spam", "million dollars"]


@tool(CAT, "email-subject-preheader-spam-checker", "analyze", "Email Subject & Preheader Checker", "ឧបករណ៍ពិនិត្យប្រធានបទ និង Preheader អ៊ីមែល",
      "Score an email subject and preheader for length, ALL CAPS, exclamation marks, spammy words and mobile cut-off, and suggest fixes. A rule-based checker, not a guarantee of inbox placement.",
      "ដាក់ពិន្ទុប្រធានបទ និង preheader អ៊ីមែលតាមប្រវែង អក្សរធំ សញ្ញាឧទាន ពាក្យសង្ស័យ និងការកាត់នៅលើទូរស័ព្ទ ព្រមទាំងផ្តល់ការកែប្រែ។ ជាអ្នកពិនិត្យតាមច្បាប់ មិនធានាថាចូល inbox ទេ។",
      [text("subject", "Subject line", "FREE gift!!! Act now - limited time offer", "Your subject", "FREE gift!!! Act now - limited time offer"), text("preheader", "Preheader (optional)", "Click here to claim your prize today", "", "Click here to claim your prize today")])
def email_subject_preheader_spam_checker(p, files_in, limits):
    s, ph = p["subject"].strip(), p["preheader"].strip()
    if not s:
        raise err("EMPTY_INPUT", "Please enter a subject line.")
    score, issues = 100, []
    low = (s + " " + ph).lower()
    hits = sorted({w for w in _SPAMW if w in low})
    if hits:
        score -= min(40, 8 * len(hits))
        issues.append(f"Spammy words: {', '.join(hits)}.")
    letters = [c for c in s if c.isalpha()]
    caps = sum(c.isupper() for c in letters)
    if letters and caps / len(letters) > 0.5 and len(letters) > 4:
        score -= 15
        issues.append("More than half of the subject is in capital letters.")
    words_caps = [w for w in re.findall(r"\b[A-Z]{4,}\b", s)]
    if words_caps and not (letters and caps / len(letters) > 0.5):
        score -= 5
        issues.append(f"All-caps word(s): {', '.join(words_caps)}.")
    ex = s.count("!") + ph.count("!")
    if ex >= 2:
        score -= 10
        issues.append(f"{ex} exclamation marks. Use at most one.")
    if re.search(r"[$€£]\s?\d|\d\s?%\s?off", s, re.I):
        score -= 5
        issues.append("Money or percent-off figures in the subject can trigger filters.")
    if len(s) > 60:
        score -= 10
        issues.append(f"The subject is {len(s)} characters. Keep it under about 60.")
    elif len(s) < 10:
        score -= 5
        issues.append("The subject is very short. Aim for 20 to 50 characters.")
    if re.match(r"^(re|fwd?):", s, re.I):
        score -= 15
        issues.append("Starting with Re: or Fwd: on a new message looks deceptive.")
    if re.search(r"[^\w\s]{3,}", s):
        score -= 5
        issues.append("A run of symbols looks like spam.")
    if ph and not 40 <= len(ph) <= 130:
        score -= 3
        issues.append(f"The preheader is {len(ph)} characters. 40 to 130 usually fills the preview well.")
    score = max(0, score)
    grade = "Good" if score >= 80 else "Risky" if score >= 55 else "Likely to be flagged"
    return rep(p, {"answer": f"Score {score}/100 - {grade}", "score": score, "grade": grade, "subjectLength": len(s), "preheaderLength": len(ph), "mobilePreview": s[:35] + ("..." if len(s) > 35 else ""), "desktopPreview": s[:60] + ("..." if len(s) > 60 else ""), "spamWordsFound": ", ".join(hits) or "-", "issues": "\n".join(issues) or "(no problems found)"}, limits)


# ------------------------------------------------------------------ 9
_ROLES = {"admin", "administrator", "info", "support", "sales", "contact", "help", "noreply", "no-reply", "postmaster", "webmaster", "abuse", "billing", "office", "hello", "team", "mail", "marketing", "hr", "jobs", "careers", "root", "hostmaster"}
_DISPOSABLE = {"mailinator.com", "10minutemail.com", "guerrillamail.com", "tempmail.com", "yopmail.com", "trashmail.com", "throwawaymail.com", "getnada.com", "sharklasers.com", "dispostable.com", "maildrop.cc"}
_TYPOS = {"gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmail.co": "gmail.com", "gmil.com": "gmail.com", "gnail.com": "gmail.com", "gamil.com": "gmail.com", "gmail.con": "gmail.com", "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.co": "yahoo.com", "yhoo.com": "yahoo.com", "hotmial.com": "hotmail.com", "hotmai.com": "hotmail.com", "hotmail.co": "hotmail.com", "outlok.com": "outlook.com", "outloo.com": "outlook.com", "outlook.co": "outlook.com", "iclod.com": "icloud.com", "icloud.co": "icloud.com"}


def _check_addr(a):
    a = a.strip()
    if not a:
        return None
    m = re.fullmatch(r"(.+)@([^@]+)", a)
    if not m or not _EMAIL.fullmatch(a) or ".." in a or a.startswith(".") or m.group(1).endswith("."):
        return "invalid", "Not a valid address format"
    if len(m.group(1)) > 64 or len(a) > 254:
        return "invalid", "Too long"
    dom, loc = m.group(2).lower(), m.group(1).lower()
    if dom in _TYPOS:
        return "suspect", f"Possible typo. Did you mean @{_TYPOS[dom]}?"
    if dom in _DISPOSABLE:
        return "suspect", "Disposable email domain"
    if loc.split("+")[0] in _ROLES:
        return "role", "Role address (shared inbox, not a person)"
    return "valid", ""


@tool(CAT, "batch-email-syntax-role-validator", "analyze", "Batch Email Syntax & Role Validator", "ឧបករណ៍ផ្ទៀងផ្ទាត់អ៊ីមែលជាបាច់",
      "Check a list of email addresses for syntax, duplicates, role accounts (info@, admin@), common domain typos and disposable domains. Offline: it cannot tell whether a mailbox really exists.",
      "ពិនិត្យបញ្ជីអាសយដ្ឋានអ៊ីមែលរកវាក្យសម្ព័ន្ធ ស្ទួន គណនីតួនាទី (info@, admin@) ឈ្មោះដែនវាយខុស និងដែនបណ្តោះអាសន្ន។ ពេលគ្មានអ៊ីនធឺណិត៖ មិនអាចដឹងថាប្រអប់សំបុត្រពិតមានឬអត់ទេ។",
      [area("emails", "Addresses (one per line, or separated by commas)", "alice@example.com\nbob@gmial.com\ninfo@example.com\nnot-an-email\nalice@example.com\nzed@mailinator.com"), boolean("show_all", "List every address, not only problems", True)])
def batch_email_syntax_role_validator(p, files_in, limits):
    items = [x.strip() for x in re.split(r"[,;\n\s]+", p["emails"]) if x.strip()]
    if not items:
        raise err("EMPTY_INPUT", "Paste at least one email address.")
    if len(items) > 5000:
        raise err("TOO_MANY_LINES", "Use at most 5,000 addresses.")
    seen, rows, c = set(), [], Counter()
    for a in items:
        st, why = _check_addr(a)
        key = a.lower()
        if st != "invalid" and key in seen:
            st, why = "duplicate", "Appears more than once"
        seen.add(key)
        c[st] += 1
        rows.append({"address": a, "status": st, "reason": why or "-"})
    shown = rows if p["show_all"] else [r for r in rows if r["status"] != "valid"]
    return rep(p, {"answer": f"{c['valid']} valid of {len(items)}", "total": len(items), "valid": c["valid"], "invalid": c["invalid"], "duplicate": c["duplicate"], "role": c["role"], "suspect": c["suspect"], "results": shown}, limits)


# ------------------------------------------------------------------ 10
def _fold(line):
    b, out = line.encode("utf-8"), []
    while len(b) > 75:
        cut = 75 if not out else 74
        while cut > 0 and (b[cut] & 0xC0) == 0x80:
            cut -= 1
        out.append(b[:cut].decode("utf-8"))
        b = b[cut:]
    out.append(b.decode("utf-8"))
    return "\r\n ".join(out)


def _ics_esc(s):
    return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n")


def _ics_unesc(s):
    return re.sub(r"\\([nN,;\\])", lambda m: "\n" if m.group(1) in "nN" else m.group(1), s)


@tool(CAT, "ics-calendar-invite-generator-parser", "compose", "ICS Calendar Invite Generator & Parser", "ឧបករណ៍បង្កើត និងវិភាគ ICS Calendar",
      "Create a standards-compliant .ics event (title, time, place, attendees, reminder, repeat) with proper escaping and line folding, or read an existing .ics and list its events.",
      "បង្កើតព្រឹត្តិការណ៍ .ics តាមស្តង់ដារ (ចំណងជើង ពេលវេលា ទីកន្លែង អ្នកចូលរួម ការរំលឹក ការកើតឡើងម្តងទៀត) ឬអាន .ics ដែលមាន ហើយរាយព្រឹត្តិការណ៍។",
      [sel("mode", "Do", "build", [("build", "Create an event"), ("parse", "Read an .ics")]), text("title", "Title", "Team meeting", "Meeting", "Team meeting"), text("start", "Start (YYYY-MM-DD HH:MM)", "2026-12-10 09:00", "2026-12-10 09:00", "2026-12-10 09:00"), num("duration", "Duration (minutes)", 60, 5, 1440), boolean("all_day", "All-day event", False),
       sel("tz", "Time zone", "Asia/Phnom_Penh", [("Asia/Phnom_Penh", "Asia/Phnom_Penh (UTC+7)"), ("UTC", "UTC"), ("America/New_York", "America/New_York"), ("Europe/London", "Europe/London"), ("Asia/Bangkok", "Asia/Bangkok"), ("Asia/Singapore", "Asia/Singapore")]),
       text("location", "Location", "Room 3, Phnom Penh", "", "Room 3, Phnom Penh"), area("description", "Description", "Agenda: roadmap; hiring, budget.", required=False), text("organizer", "Organizer email", "boss@example.com", "", "boss@example.com"), area("attendees", "Attendee emails (one per line)", "alice@example.com\nbob@example.com", required=False),
       sel("repeat", "Repeat", "none", [("none", "Does not repeat"), ("DAILY", "Daily"), ("WEEKLY", "Weekly"), ("MONTHLY", "Monthly"), ("YEARLY", "Yearly")]), num("repeat_count", "Number of repeats (0 = forever)", 0, 0, 999), num("reminder", "Reminder minutes before (0 = none)", 15, 0, 10080),
       text("uid_seed", "Fixed ID seed (keeps the file the same each run)", "demo", "", "demo"), text("stamp", "Created stamp (YYYY-MM-DD HH:MM, UTC)", "2026-12-05 00:00", "2026-12-05 00:00", "2026-12-05 00:00"),
       area("ics", "ICS text to read", "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:a@b\nDTSTART:20261210T020000Z\nDTEND:20261210T030000Z\nSUMMARY:Team meeting\nLOCATION:Room 3\\, Phnom Penh\nEND:VEVENT\nEND:VCALENDAR", required=False)])
def ics_calendar_invite_generator_parser(p, files_in, limits):
    if p["mode"] == "parse":
        txt = re.sub(r"\r?\n[ \t]", "", p["ics"])
        if "BEGIN:VCALENDAR" not in txt:
            raise err("INVALID_ICS", "This does not look like an .ics file (missing BEGIN:VCALENDAR).")
        events = []
        for blk in re.findall(r"BEGIN:VEVENT(.*?)END:VEVENT", txt, re.S):
            ev = {}
            for ln in blk.strip().splitlines():
                k, _, v = ln.partition(":")
                ev.setdefault(k.split(";")[0].upper(), _ics_unesc(v.strip()))
            events.append({"summary": ev.get("SUMMARY", "-"), "start": ev.get("DTSTART", "-"), "end": ev.get("DTEND", "-"), "location": ev.get("LOCATION", "-"), "repeat": ev.get("RRULE", "-"), "organizer": ev.get("ORGANIZER", "-"), "uid": ev.get("UID", "-")})
        if not events:
            raise err("INVALID_ICS", "No VEVENT blocks were found.")
        return rep(p, {"answer": f"{len(events)} event(s)", "events": events}, limits)
    title = p["title"].strip()
    if not title:
        raise err("EMPTY_INPUT", "Please enter a title.")
    try:
        st = datetime.strptime(p["start"].strip(), "%Y-%m-%d" if p["all_day"] else "%Y-%m-%d %H:%M")
        stamp = datetime.strptime(p["stamp"].strip(), "%Y-%m-%d %H:%M")
    except ValueError:
        raise err("INVALID_DATE", "Use the format 2026-12-10 09:00 (date only for all-day).") from None
    L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ShadowTools//ICS Builder//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT"]
    uid = hashlib.sha1((p["uid_seed"] + title + p["start"]).encode()).hexdigest()[:20] + "@shadowtools.local"
    L += [f"UID:{uid}", "DTSTAMP:" + stamp.strftime("%Y%m%dT%H%M%SZ")]
    if p["all_day"]:
        L += ["DTSTART;VALUE=DATE:" + st.strftime("%Y%m%d"), "DTEND;VALUE=DATE:" + (st + timedelta(days=max(1, math.ceil(p["duration"] / 1440)))).strftime("%Y%m%d")]
    else:
        L += [f"DTSTART;TZID={p['tz']}:" + st.strftime("%Y%m%dT%H%M%S"), f"DTEND;TZID={p['tz']}:" + (st + timedelta(minutes=p["duration"])).strftime("%Y%m%dT%H%M%S")]
    L.append("SUMMARY:" + _ics_esc(title))
    for k, v in (("LOCATION", p["location"].strip()), ("DESCRIPTION", p["description"].strip())):
        if v:
            L.append(f"{k}:{_ics_esc(v)}")
    org = p["organizer"].strip()
    if org:
        if not _EMAIL.fullmatch(org):
            raise err("INVALID_EMAIL", "The organizer email is not valid.")
        L.append(f"ORGANIZER:mailto:{org}")
    for a in _emails(p["attendees"], "attendees", 100):
        L.append(f"ATTENDEE;CN={a};RSVP=TRUE:mailto:{a}")
    if p["repeat"] != "none":
        L.append("RRULE:FREQ=" + p["repeat"] + (f";COUNT={p['repeat_count']}" if p["repeat_count"] else ""))
    if p["reminder"]:
        L += ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + _ics_esc(title), f"TRIGGER:-PT{p['reminder']}M", "END:VALARM"]
    L += ["END:VEVENT", "END:VCALENDAR"]
    out = "\r\n".join(_fold(x) for x in L) + "\r\n"
    return binary(p, out.encode("utf-8"), "event.ics", "text/calendar", limits, {"answer": f"Event '{title}' created ({len(L)} lines)", "uid": uid, "preview": "\n".join(L)})


# ------------------------------------------------------------------ 11
def _vesc(s):
    return s.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")


@tool(CAT, "vcard-vcf-contact-generator-parser", "compose", "vCard (.vcf) Contact Generator & Parser", "ឧបករណ៍បង្កើត និងវិភាគ vCard (.vcf)",
      "Create a vCard 3.0 or 4.0 contact with name, phones, emails, address and organization, or read an existing .vcf and list its contacts.",
      "បង្កើតទំនាក់ទំនង vCard 3.0 ឬ 4.0 ជាមួយឈ្មោះ ទូរស័ព្ទ អ៊ីមែល អាសយដ្ឋាន និងអង្គភាព ឬអាន .vcf ដែលមាន ហើយរាយទំនាក់ទំនង។",
      [sel("mode", "Do", "build", [("build", "Create a contact"), ("parse", "Read a .vcf")]), sel("version", "vCard version", "3.0", [("3.0", "3.0 (widest support)"), ("4.0", "4.0")]), text("first", "First name", "Dara", "", "Dara"), text("last", "Last name", "Sok", "", "Sok"), text("org", "Organization", "Shadow Tools Co.", "", "Shadow Tools Co."), text("title", "Job title", "Manager", "", "Manager"),
       area("phones", "Phones (type | number, one per line)", "CELL | +855 12 345 678\nWORK | +855 23 456 789", required=False), area("emails", "Emails (one per line)", "dara@example.com", required=False), text("url", "Website", "https://example.com", "https://", "https://example.com"), text("street", "Street", "12 Street 51", "", "12 Street 51"), text("city", "City", "Phnom Penh", "", "Phnom Penh"), text("country", "Country", "Cambodia", "", "Cambodia"), text("note", "Note", "", "", "Met at conference"),
       area("vcf", "vCard text to read", "BEGIN:VCARD\nVERSION:3.0\nFN:Dara Sok\nN:Sok;Dara;;;\nTEL;TYPE=CELL:+855 12 345 678\nEMAIL:dara@example.com\nEND:VCARD", required=False)])
def vcard_vcf_contact_generator_parser(p, files_in, limits):
    if p["mode"] == "parse":
        txt = re.sub(r"\r?\n[ \t]", "", p["vcf"])
        cards = re.findall(r"BEGIN:VCARD(.*?)END:VCARD", txt, re.S | re.I)
        if not cards:
            raise err("INVALID_VCARD", "No BEGIN:VCARD ... END:VCARD block was found.")
        out = []
        for c in cards:
            d = {"tel": [], "email": []}
            for ln in c.strip().splitlines():
                k, _, v = ln.partition(":")
                base = k.split(";")[0].upper()
                if base in ("TEL", "EMAIL"):
                    d[base.lower()].append(v.strip())
                else:
                    d.setdefault(base, v.strip())
            out.append({"name": d.get("FN", "-"), "org": d.get("ORG", "-").replace(";", " "), "title": d.get("TITLE", "-"), "phones": ", ".join(d["tel"]) or "-", "emails": ", ".join(d["email"]) or "-", "version": d.get("VERSION", "-")})
        return rep(p, {"answer": f"{len(out)} contact(s)", "contacts": out}, limits)
    f, l = p["first"].strip(), p["last"].strip()
    if not (f or l):
        raise err("EMPTY_INPUT", "Enter a first or last name.")
    L = ["BEGIN:VCARD", "VERSION:" + p["version"], f"N:{_vesc(l)};{_vesc(f)};;;", f"FN:{_vesc((f + ' ' + l).strip())}"]
    if p["org"].strip():
        L.append("ORG:" + _vesc(p["org"].strip()))
    if p["title"].strip():
        L.append("TITLE:" + _vesc(p["title"].strip()))
    for ln in lines_of(p["phones"], cap=20):
        t, _, n = ln.partition("|")
        if not n.strip():
            t, n = "CELL", t
        t = re.sub(r"[^A-Za-z]", "", t).upper() or "CELL"
        if not re.fullmatch(r"[+\d\s()\-.]{5,25}", n.strip()):
            raise err("INVALID_PHONE", f"'{n.strip()[:25]}' is not a valid phone number.")
        L.append(f"TEL;TYPE={t}:{n.strip()}")
    for a in _emails(p["emails"], "emails", 20):
        L.append("EMAIL;TYPE=INTERNET:" + a)
    if p["url"].strip():
        L.append("URL:" + _url(p["url"], "The website"))
    if any(p[k].strip() for k in ("street", "city", "country")):
        L.append(f"ADR;TYPE=WORK:;;{_vesc(p['street'].strip())};{_vesc(p['city'].strip())};;;{_vesc(p['country'].strip())}")
    if p["note"].strip():
        L.append("NOTE:" + _vesc(p["note"].strip()))
    L.append("END:VCARD")
    out = "\r\n".join(_fold(x) for x in L) + "\r\n"
    return binary(p, out.encode("utf-8"), "contact.vcf", "text/vcard", limits, {"answer": f"Contact '{(f + ' ' + l).strip()}' (vCard {p['version']})", "preview": "\n".join(L)})


# ------------------------------------------------------------------ 12
@tool(CAT, "slack-discord-embed-block-builder", "compose", "Slack & Discord Message Builder", "ឧបករណ៍បង្កើតសារ Slack និង Discord",
      "Build a Slack Block Kit message or a Discord embed payload as JSON and check it against the platform limits (text lengths, field counts, colors).",
      "បង្កើតសារ Slack Block Kit ឬ Discord embed ជា JSON ហើយពិនិត្យតាមដែនកំណត់វេទិកា (ប្រវែងអត្ថបទ ចំនួនវាល ពណ៌)។",
      [sel("platform", "Platform", "discord", [("discord", "Discord embed"), ("slack", "Slack Block Kit")]), text("title", "Title", "Deploy finished", "", "Deploy finished"), area("message", "Message", "Version 2.4.1 is live on production.\nAll health checks passed."), text("color", "Color", "#2ECC71", "#2ECC71", "#2ECC71"),
       area("fields", "Fields (name | value, one per line)", "Environment | production\nDuration | 3m 12s\nCommit | a1b2c3d", required=False), text("url", "Title link (optional)", "https://example.com/deploys/241", "https://", "https://example.com/deploys/241"), text("footer", "Footer", "CI bot", "", "CI bot"), text("button_text", "Slack button text (optional)", "View deploy", "", "View deploy")])
def slack_discord_embed_block_builder(p, files_in, limits):
    title, msg = p["title"].strip(), p["message"].strip()
    if not (title or msg):
        raise err("EMPTY_INPUT", "Enter a title or a message.")
    col = _color(p["color"])
    url = _url(p["url"], "The link") if p["url"].strip() else ""
    flds = []
    for ln in lines_of(p["fields"], cap=60):
        n, _, v = ln.partition("|")
        if not v.strip():
            raise err("INVALID_FIELD", f"Field '{ln[:30]}' needs 'name | value'.")
        flds.append((n.strip(), v.strip()))
    issues = []
    if p["platform"] == "discord":
        lim = [(len(title) > 256, "Embed title is over 256 characters."), (len(msg) > 4096, "Description is over 4,096 characters."), (len(flds) > 25, "More than 25 fields."), (any(len(n) > 256 for n, v in flds), "A field name is over 256 characters."), (any(len(v) > 1024 for n, v in flds), "A field value is over 1,024 characters."), (len(p["footer"]) > 2048, "Footer is over 2,048 characters.")]
        issues = [m for bad, m in lim if bad]
        emb = {"title": title, "description": msg, "color": int(col[1:], 16), "fields": [{"name": n, "value": v, "inline": True} for n, v in flds]}
        if url:
            emb["url"] = url
        if p["footer"].strip():
            emb["footer"] = {"text": p["footer"].strip()}
        payload = {"embeds": [emb]}
    else:
        blocks = []
        if title:
            blocks.append({"type": "header", "text": {"type": "plain_text", "text": title[:150], "emoji": True}})
        if msg:
            blocks.append({"type": "section", "text": {"type": "mrkdwn", "text": msg}})
        if flds:
            blocks.append({"type": "section", "fields": [{"type": "mrkdwn", "text": f"*{n}*\n{v}"} for n, v in flds[:10]]})
        if p["button_text"].strip() and url:
            blocks.append({"type": "actions", "elements": [{"type": "button", "text": {"type": "plain_text", "text": p["button_text"].strip()[:75]}, "url": url}]})
        if p["footer"].strip():
            blocks.append({"type": "context", "elements": [{"type": "mrkdwn", "text": p["footer"].strip()}]})
        lim = [(len(title) > 150, "Header text is over 150 characters and was cut."), (len(msg) > 3000, "Section text is over 3,000 characters."), (len(flds) > 10, "Slack sections allow 10 fields. The extra ones were dropped."), (any(len(f"*{n}*\n{v}") > 2000 for n, v in flds), "A field is over 2,000 characters."), (len(blocks) > 50, "More than 50 blocks.")]
        issues = [m for bad, m in lim if bad]
        payload = {"attachments": [{"color": col, "blocks": blocks}]}
    out = json.dumps(payload, ensure_ascii=False, indent=2)
    return rep(p, {"answer": f"{p['platform'].title()} payload, {len(out)} characters" + (f", {len(issues)} limit problem(s)" if issues else ""), "json": out, "limitProblems": "\n".join(issues) or "(within limits)", "note": "Send it with a POST from your own code or tool to your webhook URL. This tool never sends anything."}, limits)


# ------------------------------------------------------------------ 13
@tool(CAT, "email-campaign-deliverability-calculator", "analyze", "Email Campaign Deliverability Calculator", "ឧបករណ៍គណនា Deliverability យុទ្ធនាការអ៊ីមែល",
      "Turn sent, delivered, opened, clicked, bounced, complaint and unsubscribe counts into rates, and flag bounce or complaint rates that risk your sender reputation.",
      "បំលែងចំនួនបានផ្ញើ បានដល់ បានបើក បានចុច ត្រូវត្រឡប់ ត្អូញត្អែរ និងឈប់ជាវ ទៅជាអត្រា ហើយបង្ហាញអត្រាត្រឡប់ ឬត្អូញត្អែរដែលប៉ះពាល់កេរ្តិ៍ឈ្មោះអ្នកផ្ញើ។",
      [num("sent", "Emails sent", 10000, 1, 100000000), num("delivered", "Delivered (0 = sent minus bounced)", 9700, 0, 100000000), num("opens", "Unique opens", 2300, 0, 100000000), num("clicks", "Unique clicks", 410, 0, 100000000), num("bounces", "Bounces (hard + soft)", 300, 0, 100000000), num("complaints", "Spam complaints", 12, 0, 100000000), num("unsubs", "Unsubscribes", 25, 0, 100000000)])
def email_campaign_deliverability_calculator(p, files_in, limits):
    sent, bnc = p["sent"], p["bounces"]
    if bnc > sent:
        raise err("INVALID_NUMBERS", "Bounces cannot be more than emails sent.")
    deliv = p["delivered"] or sent - bnc
    if deliv > sent:
        raise err("INVALID_NUMBERS", "Delivered cannot be more than emails sent.")
    if max(p["opens"], p["clicks"], p["complaints"], p["unsubs"]) > deliv:
        raise err("INVALID_NUMBERS", "Opens, clicks, complaints and unsubscribes cannot be more than delivered.")
    if p["clicks"] > p["opens"] and p["opens"] > 0:
        raise err("INVALID_NUMBERS", "Unique clicks cannot be more than unique opens.")
    pc = lambda a, b: round(100 * a / b, 3) if b else 0.0
    br, cr = pc(bnc, sent), pc(p["complaints"], deliv)
    notes = []
    if br >= 5:
        notes.append(f"Bounce rate {br}% is critical. Clean the list now (target under 2%).")
    elif br >= 2:
        notes.append(f"Bounce rate {br}% is high. Remove invalid addresses.")
    if cr >= 0.3:
        notes.append(f"Complaint rate {cr}% is far above the 0.3% limit used by major mailbox providers.")
    elif cr >= 0.1:
        notes.append(f"Complaint rate {cr}% is above the 0.1% target. Review who you are mailing and how easy unsubscribe is.")
    if pc(p["unsubs"], deliv) > 0.5:
        notes.append("Unsubscribe rate is above 0.5%. Check frequency and relevance.")
    if p["opens"] and pc(p["opens"], deliv) > 60:
        notes.append("Open rates are inflated by privacy features such as Apple Mail Privacy Protection. Trust clicks more than opens.")
    health = "At risk" if br >= 5 or cr >= 0.3 else "Watch" if br >= 2 or cr >= 0.1 else "Healthy"
    return rep(p, {"answer": f"{health}: delivery {pc(deliv, sent)}%, bounce {br}%, complaint {cr}%", "health": health, "deliveryRatePct": pc(deliv, sent), "bounceRatePct": br, "openRatePct": pc(p["opens"], deliv), "clickRatePct": pc(p["clicks"], deliv), "clickToOpenPct": pc(p["clicks"], p["opens"]), "complaintRatePct": cr, "unsubscribeRatePct": pc(p["unsubs"], deliv), "notes": "\n".join(notes) or "(rates are within common guidelines)"}, limits)


# ------------------------------------------------------------------ 14
@tool(CAT, "newsletter-reading-time-link-auditor", "analyze", "Newsletter Reading Time & Link Auditor", "ឧបករណ៍ត្រួតពិនិត្យពេលអាន និងតំណព្រឹត្តិបត្រ",
      "Paste newsletter HTML or text to get word count, reading time, image alt-text problems, every link with its issues (http, empty, mismatched text, missing unsubscribe) and a size estimate.",
      "បិទភ្ជាប់ HTML ឬអត្ថបទព្រឹត្តិបត្រដើម្បីទទួលបានចំនួនពាក្យ ពេលអាន បញ្ហា alt រូបភាព តំណនីមួយៗជាមួយបញ្ហា (http ទទេ អត្ថបទមិនត្រូវគ្នា គ្មាន unsubscribe) និងទំហំប៉ាន់ស្មាន។",
      [area("html", "Newsletter HTML or text", '<html><body><h1>December news</h1><p>Hello! Read our guide and see the offer.</p><a href="http://example.com/guide">Click here</a> <a href="https://example.com/">https://other.com/</a> <a href="">empty</a><img src="https://example.com/a.png"><p><a href="https://example.com/unsubscribe">Unsubscribe</a></p></body></html>'), num("wpm", "Reading speed (words per minute)", 220, 100, 400)])
def newsletter_reading_time_link_auditor(p, files_in, limits):
    from bs4 import BeautifulSoup
    raw = p["html"]
    if not raw.strip():
        raise err("EMPTY_INPUT", "Paste the newsletter content.")
    soup = BeautifulSoup(raw, "html.parser")
    for t in soup(["script", "style", "head"]):
        t.decompose()
    words = len(re.findall(r"\w+", soup.get_text(" ")))
    links, issues = [], []
    for a in soup.find_all("a"):
        href, txt = (a.get("href") or "").strip(), a.get_text(" ", strip=True)
        pr = []
        if not href or href == "#":
            pr.append("empty link")
        elif href.startswith("http://"):
            pr.append("not https")
        if re.fullmatch(r"(click here|here|read more|link|this)", txt.lower()):
            pr.append("vague link text")
        if re.match(r"https?://", txt) and href.startswith("http") and urlsplit(txt).netloc.lower() != urlsplit(href).netloc.lower():
            pr.append("link text shows a different site than the link goes to")
        if href.lower().startswith("javascript:"):
            pr.append("javascript link")
        links.append({"text": txt[:50] or "-", "url": href[:80] or "-", "issues": "; ".join(pr) or "ok"})
    imgs = soup.find_all("img")
    noalt = [i for i in imgs if not (i.get("alt") or "").strip()]
    if noalt:
        issues.append(f"{len(noalt)} of {len(imgs)} image(s) have no alt text.")
    if not any("unsubscribe" in (l["url"] + l["text"]).lower() or "opt-out" in (l["url"] + l["text"]).lower() for l in links):
        issues.append("No unsubscribe link found. Bulk email normally requires one.")
    sz = len(raw.encode("utf-8"))
    if sz > 102400:
        issues.append(f"HTML is {sz // 1024} KB. Gmail clips messages over about 102 KB.")
    if words < 50:
        issues.append("Very little text. A low text-to-image ratio can trigger spam filters.")
    bad = sum(1 for l in links if l["issues"] != "ok")
    return rep(p, {"answer": f"{words} words, about {max(1, round(words / p['wpm']))} min read, {len(links)} link(s), {bad} with issues", "words": words, "readingMinutes": round(words / p["wpm"], 1), "linkCount": len(links), "imageCount": len(imgs), "imagesWithoutAlt": len(noalt), "htmlKilobytes": round(sz / 1024, 1), "problems": "\n".join(issues) or "(no problems found)", "links": links}, limits)


# ------------------------------------------------------------------ 15
_BUL = re.compile(r"^\s*[-*]\s+")


@tool(CAT, "plain-text-to-html-email-converter", "compose", "Plain Text to HTML Email Converter", "ឧបករណ៍បំលែងអត្ថបទធម្មតាទៅជាអ៊ីមែល HTML",
      "Convert plain text into safe, email-friendly HTML: paragraphs, line breaks, clickable links, simple lists and **bold**, all escaped and styled inline.",
      "បំលែងអត្ថបទធម្មតាទៅជា HTML សុវត្ថិភាពសម្រាប់អ៊ីមែល៖ កថាខណ្ឌ ការបំបែកបន្ទាត់ តំណអាចចុចបាន បញ្ជីសាមញ្ញ និង **ដិត** ដោយមាន escape និងស្ទីលក្នុងបន្ទាត់។",
      [area("text", "Plain text", "Hello team,\n\nHere are the updates:\n- Server migrated\n- **Backup** verified\n- Docs at https://example.com/docs\n\nThanks,\nDara"), text("color", "Link color", "#1A73E8", "#1A73E8", "#1A73E8"), boolean("wrap", "Wrap in a full HTML page", False)])
def plain_text_to_html_email_converter(p, files_in, limits):
    col = _color(p["color"])
    src = p["text"].replace("\r\n", "\n").strip()
    if not src:
        raise err("EMPTY_INPUT", "Please enter some text.")
    st = 'font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#333333;'

    def inline(s):
        s = _e(s)
        s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
        return re.sub(r"(https?://[^\s<]+?)([.,;:!?)]*)(?=\s|<|$)", lambda m: f'<a href="{m.group(1)}" style="color:{col};">{m.group(1)}</a>{m.group(2)}', s)
    out = []
    for blk in re.split(r"\n\s*\n", src):
        runs = []
        for x in blk.split("\n"):
            kind = bool(_BUL.match(x))
            if runs and runs[-1][0] == kind:
                runs[-1][1].append(x)
            else:
                runs.append((kind, [x]))
        for kind, ls in runs:
            if kind:
                out.append(f'<ul style="margin:0 0 16px 20px;padding:0;{st}">' + "".join('<li style="margin:0 0 4px 0;">' + inline(_BUL.sub("", x)) + "</li>" for x in ls) + "</ul>")
            else:
                out.append(f'<p style="margin:0 0 16px 0;{st}">' + "<br>".join(inline(x) for x in ls) + "</p>")
    body = "\n".join(out)
    if p["wrap"]:
        body = f'<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>\n<body style="margin:0;padding:16px;background:#ffffff;">\n{body}\n</body></html>'
    return rep(p, {"answer": f"{len(out)} block(s) converted", "html": body, "length": len(body)}, limits)


# ------------------------------------------------------------------ 16
@tool(CAT, "eml-attachment-text-extractor", "analyze", "EML Attachment & Text Extractor", "ឧបករណ៍ទាញអត្ថបទ និងឯកសារភ្ជាប់ពី EML",
      "Open an .eml file and list its headers, plain-text body and every attachment (name, type, size). Attachments are only listed, never opened or run.",
      "បើកឯកសារ .eml ហើយរាយ header អត្ថបទតួសំបុត្រ និងឯកសារភ្ជាប់នីមួយៗ (ឈ្មោះ ប្រភេទ ទំហំ)។ ឯកសារភ្ជាប់ត្រូវបានរាយបញ្ជីតែប៉ុណ្ណោះ មិនបើក ឬដំណើរការទេ។",
      [boolean("show_html", "Also return the HTML body", False), num("max_chars", "Longest body to return (characters)", 20000, 500, 200000)], EML_REQ)
def eml_attachment_text_extractor(p, files_in, limits):
    raw = files_in[0][1]
    head = raw[:4096].decode("utf-8", "replace")
    if not re.search(r"^(From|To|Subject|Date|Message-ID|MIME-Version|Received|Content-Type):", head, re.I | re.M):
        raise err("INVALID_EML", "This does not look like an .eml email file (no From, To or Subject header at the top).")
    msg = BytesParser(policy=policy.default).parsebytes(raw)
    body = msg.get_body(preferencelist=("plain",))
    html_b = msg.get_body(preferencelist=("html",))
    txt = body.get_content() if body else ""
    if not txt and html_b:
        from bs4 import BeautifulSoup
        txt = BeautifulSoup(html_b.get_content(), "html.parser").get_text("\n", strip=True)
    atts = []
    for part in msg.iter_attachments():
        data = part.get_payload(decode=True) or b""
        nm = (part.get_filename() or "(no name)")
        atts.append({"name": re.sub(r"[\x00-\x1f]", "", nm)[:100], "type": part.get_content_type(), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()[:16]})
    risky = [a["name"] for a in atts if re.search(r"\.(exe|scr|bat|cmd|js|vbs|jar|msi|com|ps1|lnk|iso|docm|xlsm)$", a["name"], re.I)]
    d = {"answer": f"{len(atts)} attachment(s), {len(txt)} characters of text", "from": str(msg["From"] or ""), "to": str(msg["To"] or ""), "subject": str(msg["Subject"] or ""), "date": str(msg["Date"] or ""), "attachments": atts, "riskyAttachments": ", ".join(risky) or "-", "text": txt[:p["max_chars"]]}
    if len(txt) > p["max_chars"]:
        d["truncated"] = f"Body cut at {p['max_chars']} of {len(txt)} characters."
    if p["show_html"] and html_b:
        d["html"] = html_b.get_content()[:p["max_chars"]]
    return rep(p, d, limits)


# ------------------------------------------------------------------ 17
@tool(CAT, "email-list-domain-grouper-cleaner", "analyze", "Email List Domain Grouper & Cleaner", "ឧបករណ៍ដាក់ក្រុមដែន និងសម្អាតបញ្ជីអ៊ីមែល",
      "Clean an email list (trim, lower-case, remove duplicates and invalid rows, optionally fix common domain typos) and group it by domain. Download the cleaned list as CSV.",
      "សម្អាតបញ្ជីអ៊ីមែល (កាត់ ធ្វើជាអក្សរតូច លុបស្ទួន និងជួរមិនត្រឹមត្រូវ កែឈ្មោះដែនវាយខុសជាជម្រើស) ហើយដាក់ក្រុមតាមដែន។ ទាញយកបញ្ជីស្អាតជា CSV។",
      [area("emails", "Addresses (one per line or comma separated)", "Alice@Example.com\nbob@gmial.com\nalice@example.com\ncarol@example.org\nbad@@x\n dan@example.com "), boolean("fix_typos", "Fix common domain typos (gmial.com -> gmail.com)", True), boolean("drop_role", "Remove role addresses (info@, admin@)", False), boolean("drop_disposable", "Remove disposable domains", True), sel("output", "Result", "report", [("report", "Report"), ("csv", "Download CSV")])])
def email_list_domain_grouper_cleaner(p, files_in, limits):
    items = [x.strip() for x in re.split(r"[,;\n]+", p["emails"]) if x.strip()]
    if not items:
        raise err("EMPTY_INPUT", "Paste at least one email address.")
    if len(items) > 20000:
        raise err("TOO_MANY_LINES", "Use at most 20,000 addresses.")
    kept, seen, dropped, fixed = [], set(), Counter(), 0
    for a in items:
        a = a.lower().strip("<>\"' ")
        if not _EMAIL.fullmatch(a) or ".." in a:
            dropped["invalid"] += 1
            continue
        loc, dom = a.rsplit("@", 1)
        if p["fix_typos"] and dom in _TYPOS:
            dom, fixed = _TYPOS[dom], fixed + 1
        a = f"{loc}@{dom}"
        if p["drop_disposable"] and dom in _DISPOSABLE:
            dropped["disposable"] += 1
        elif p["drop_role"] and loc.split("+")[0] in _ROLES:
            dropped["role"] += 1
        elif a in seen:
            dropped["duplicate"] += 1
        else:
            seen.add(a)
            kept.append(a)
    kept.sort(key=lambda x: (x.rsplit("@", 1)[1], x))
    groups = Counter(x.rsplit("@", 1)[1] for x in kept)
    if p["output"] == "csv":
        buf = io.StringIO()
        w = csv.writer(buf, lineterminator="\r\n")
        w.writerow(["email", "domain"])
        for a in kept:
            w.writerow([a, a.rsplit("@", 1)[1]])
        return binary(p, buf.getvalue().encode("utf-8"), "clean-emails.csv", "text/csv", limits, {"answer": f"{len(kept)} clean address(es) from {len(items)}"})
    return rep(p, {"answer": f"{len(kept)} kept of {len(items)}; {sum(dropped.values())} removed", "kept": len(kept), "typosFixed": fixed, "removedInvalid": dropped["invalid"], "removedDuplicate": dropped["duplicate"], "removedDisposable": dropped["disposable"], "removedRole": dropped["role"],
                   "domains": [{"domain": d, "count": n} for d, n in groups.most_common(50)], "cleanList": "\n".join(kept)}, limits)


# ------------------------------------------------------------------ 18
_TPL = {
    "follow_up": ("Following up: {topic}", "Hi {to},\n\nI wanted to follow up on {topic}. {detail}\n\nCould you let me know by {date}?\n\nThank you,\n{me}"),
    "meeting": ("Meeting request: {topic}", "Hi {to},\n\nI would like to schedule a short meeting about {topic}. {detail}\n\nWould {date} work for you? I am happy to adjust to your calendar.\n\nBest regards,\n{me}"),
    "apology": ("Apology regarding {topic}", "Dear {to},\n\nI am sorry about {topic}. {detail}\n\nWe are taking steps to make sure it does not happen again, and I will update you by {date}.\n\nSincerely,\n{me}"),
    "thanks": ("Thank you for {topic}", "Dear {to},\n\nThank you for {topic}. {detail}\n\nI truly appreciate your time and help.\n\nWarm regards,\n{me}"),
    "decline": ("Re: {topic}", "Dear {to},\n\nThank you for thinking of me regarding {topic}. {detail}\n\nUnfortunately I am unable to accept at this time, but I appreciate the offer and hope to work together in the future.\n\nKind regards,\n{me}"),
    "invoice": ("Payment reminder: {topic}", "Dear {to},\n\nThis is a friendly reminder about {topic}. {detail}\n\nPlease arrange payment by {date}. If you have already paid, kindly ignore this message.\n\nThank you,\n{me}"),
    "intro": ("Introduction: {topic}", "Hello {to},\n\nMy name is {me}. I am reaching out about {topic}. {detail}\n\nWould you be open to a quick conversation on {date}?\n\nBest regards,\n{me}"),
}


@tool(CAT, "professional-email-template-generator", "compose", "Professional Email Template Generator", "ឧបករណ៍បង្កើតគំរូអ៊ីមែលវិជ្ជាជីវៈ",
      "Fill a ready-made professional email template (follow-up, meeting, apology, thanks, decline, payment reminder, introduction) with your names, topic and date. Pure templates, no AI.",
      "បំពេញគំរូអ៊ីមែលវិជ្ជាជីវៈដែលមានស្រាប់ (តាមដាន ប្រជុំ សុំទោស អរគុណ បដិសេធ រំលឹកការទូទាត់ ណែនាំខ្លួន) ជាមួយឈ្មោះ ប្រធានបទ និងកាលបរិច្ឆេទ។ គំរូសុទ្ធ មិនប្រើ AI ទេ។",
      [sel("template", "Template", "follow_up", [("follow_up", "Follow-up"), ("meeting", "Meeting request"), ("apology", "Apology"), ("thanks", "Thank you"), ("decline", "Polite decline"), ("invoice", "Payment reminder"), ("intro", "Introduction")]), text("to", "Recipient name", "Sokha", "", "Sokha"), text("me", "Your name", "Dara", "", "Dara"), text("topic", "Topic", "the Q4 proposal", "", "the Q4 proposal"),
       text("date", "Date or deadline", "Friday 12 December", "", "Friday 12 December"), area("detail", "Extra detail (optional)", "I have attached the latest figures.", required=False), sel("tone", "Tone", "neutral", [("formal", "Formal"), ("neutral", "Neutral"), ("friendly", "Friendly")])])
def professional_email_template_generator(p, files_in, limits):
    subj, body = _TPL[p["template"]]
    vals = {"to": p["to"].strip() or "there", "me": p["me"].strip() or "[Your name]", "topic": p["topic"].strip() or "[topic]", "date": p["date"].strip() or "[date]", "detail": p["detail"].strip()}
    subj = subj.format(**vals)
    body = body.format(**vals).replace(" \n", "\n").replace("  ", " ")
    if p["tone"] == "formal":
        body = re.sub(r"^Hi |^Hello ", "Dear ", body)
    elif p["tone"] == "friendly":
        body = body.replace("Dear ", "Hi ", 1).replace("Best regards,", "Cheers,").replace("Kind regards,", "Best,").replace("Sincerely,", "Best,")
    words = len(body.split())
    return rep(p, {"answer": f"Template ready, {words} words", "subject": subj, "body": body, "words": words}, limits)
