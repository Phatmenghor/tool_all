"""Real-input tests for the 18 Email & Communication Tools."""
from __future__ import annotations

import json
from email.message import EmailMessage

import pytest

import xcat
from app.errors import ToolError
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("email")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json", r.mime
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)


def _eml():
    m = EmailMessage()
    m["From"], m["To"], m["Subject"], m["Date"] = "a@example.com", "b@example.org", "Hello", "Sat, 05 Dec 2026 10:00:00 +0000"
    m.set_content("Plain body text")
    m.add_attachment(b"hi there", maintype="application", subtype="octet-stream", filename="notes.txt")
    m.add_attachment(b"MZ", maintype="application", subtype="octet-stream", filename="setup.exe")
    return m.as_bytes()


_SAMPLES = {"eml-attachment-text-extractor": [("sample.eml", _eml())]}


def test_header_inspector():
    d = jcall("eml-raw-email-header-inspector")
    assert len(d["hops"]) == 2 and d["hops"][0]["from"] == "[10.0.0.5]" and d["hops"][1]["delaySeconds"] == 4
    assert d["spf"] == "pass" and d["dkim"] == "pass" and d["dmarc"] == "pass" and d["dkimSigningDomain"] == "example.net" and d["dkimSelector"] == "mail"
    d = jcall("eml-raw-email-header-inspector", headers="From: x@a.com\nSubject: t\nAuthentication-Results: m; spf=fail; dkim=none\n")
    assert d["spf"] == "fail" and "SPF result" in d["notes"]
    fails("eml-raw-email-header-inspector", "EMPTY_INPUT", headers="   ")
    fails("eml-raw-email-header-inspector", "INVALID_EML", headers="just some words")


def test_spf():
    d = jcall("spf-dns-record-builder-checker", mode="build", ip4="203.0.113.0/24", ip6="", include="_spf.google.com", use_mx=True, use_a=False, **{"all": "-all"})
    assert d["record"] == "v=spf1 ip4:203.0.113.0/24 include:_spf.google.com mx -all" and d["dnsLookups"] == 2
    d = jcall("spf-dns-record-builder-checker", mode="check", record="v=spf1 " + " ".join(f"include:a{i}.example.com" for i in range(11)) + " ~all")
    assert d["dnsLookups"] == 11 and d["overLimit"] == "yes"
    d = jcall("spf-dns-record-builder-checker", mode="check", record="v=spf1 ptr +all")
    assert "ptr is discouraged" in d["notes"] and "+all" in d["notes"]
    fails("spf-dns-record-builder-checker", "INVALID_SPF", mode="check", record="hello world")
    fails("spf-dns-record-builder-checker", "MULTIPLE_SPF", mode="check", record="v=spf1 mx v=spf1 a")
    fails("spf-dns-record-builder-checker", "INVALID_DOMAIN", mode="build", include="not a domain")


def test_dmarc():
    d = jcall("dmarc-dns-record-builder-parser", mode="build", domain="example.com", policy="reject", sp="", pct=100, rua="a@example.com", ruf="", adkim="s", aspf="r", fo="")
    assert d["record"] == "v=DMARC1; p=reject; rua=mailto:a@example.com; adkim=s" and d["hostName"] == "_dmarc.example.com" and d["valid"] == "yes"
    d = jcall("dmarc-dns-record-builder-parser", mode="parse")
    assert {t["tag"]: t["value"] for t in d["tags"]}["pct"] == "50" and "pct=50" in d["notes"]
    d = jcall("dmarc-dns-record-builder-parser", mode="parse", record="v=DMARC1; p=bogus; pct=300")
    assert d["valid"] == "no" and "p= is required" in d["notes"]
    fails("dmarc-dns-record-builder-parser", "INVALID_DMARC", mode="parse", record="v=DMARC1; nonsense")
    fails("dmarc-dns-record-builder-parser", "INVALID_EMAIL", mode="build", domain="example.com", rua="bad")


def test_dkim():
    d = jcall("dkim-dns-record-formatter")
    assert d["hostName"] == "mail2026._domainkey.example.com" and d["keyInfo"] == "RSA 2048 bits" and d["needsChunks"] == "yes" and d["txtValue"].startswith("v=DKIM1; k=rsa; p=MIIB")
    assert d["quotedChunks"].count('"') == 4
    fails("dkim-dns-record-formatter", "PRIVATE_KEY_PASTED", public_key="-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----")
    fails("dkim-dns-record-formatter", "INVALID_KEY", public_key="QUJD")
    fails("dkim-dns-record-formatter", "INVALID_KEY", public_key="!!!")
    fails("dkim-dns-record-formatter", "INVALID_SELECTOR", selector="bad selector")


def test_mailto():
    d = jcall("mailto-link-builder")
    assert d["url"].startswith("mailto:support@example.com?cc=boss%40example.com&bcc=archive%40example.com&subject=Order%20%231234%20question&body=Hello%2C%0D%0A") and "%26" in d["url"] and "&amp;" in d["html"]
    fails("mailto-link-builder", "INVALID_EMAIL", to="nope")
    fails("mailto-link-builder", "HEADER_INJECTION", subject="a\nBcc: x@y.com")
    fails("mailto-link-builder", "EMPTY_INPUT", to="", cc="", bcc="")


def test_signature():
    d = jcall("html-email-signature-generator", logo="https://example.com/l.png", name="Dara <b>")
    assert "Dara &lt;b&gt;" in d["html"] and "<b>" not in d["html"].replace("<br>", "") .split("Dara")[1][:10] and "border-left:3px solid #1A73E8" in d["html"] and "<img" in d["html"] and d["plainText"].startswith("-- ")
    fails("html-email-signature-generator", "INVALID_COLOR", color="blue")
    fails("html-email-signature-generator", "INVALID_URL", website="javascript:alert(1)")
    fails("html-email-signature-generator", "INVALID_EMAIL", email="bad")


def test_transactional():
    d = jcall("transactional-email-inline-html-starter")
    assert 'display:none' in d["html"] and 'href="https://example.com/reset?token=abc"' in d["html"] and "Reset password:" in d["plainText"] and "<!DOCTYPE html>" in d["html"]
    d = jcall("transactional-email-inline-html-starter", heading="<script>x</script>")
    assert "<script>" not in d["html"]
    fails("transactional-email-inline-html-starter", "INVALID_URL", button_url="ftp://x")


def test_subject_checker():
    d = jcall("email-subject-preheader-spam-checker")
    assert d["score"] < 55 and "free" in d["spamWordsFound"] and "exclamation" in d["issues"]
    d = jcall("email-subject-preheader-spam-checker", subject="Your December invoice is ready", preheader="")
    assert d["score"] == 100 and d["grade"] == "Good"
    fails("email-subject-preheader-spam-checker", "EMPTY_INPUT", subject=" ")


def test_batch_validator():
    d = jcall("batch-email-syntax-role-validator")
    st = {}
    for r in d["results"]:
        st.setdefault(r["address"], r["status"])
    assert st["alice@example.com"] == "valid" and st["bob@gmial.com"] == "suspect" and st["info@example.com"] == "role" and st["not-an-email"] == "invalid" and st["zed@mailinator.com"] == "suspect"
    assert d["duplicate"] == 1 and d["total"] == 6
    fails("batch-email-syntax-role-validator", "EMPTY_INPUT", emails="  ")


def test_ics():
    r = call("ics-calendar-invite-generator-parser")
    t = r.data.decode()
    assert "DTSTART;TZID=Asia/Phnom_Penh:20261210T090000" in t and "DTEND;TZID=Asia/Phnom_Penh:20261210T100000" in t and "TRIGGER:-PT15M" in t and "LOCATION:Room 3\\, Phnom Penh" in t and "DESCRIPTION:Agenda: roadmap\\; hiring\\, budget." in t
    assert "\r\n" in t and all(len(x.encode()) <= 75 for x in t.split("\r\n"))
    assert r.data == call("ics-calendar-invite-generator-parser").data
    long = call("ics-calendar-invite-generator-parser", description="x" * 300).data.decode()
    assert "\r\n " in long and all(len(x.encode()) <= 75 for x in long.split("\r\n"))
    d = jcall("ics-calendar-invite-generator-parser", mode="parse")
    assert d["events"][0]["summary"] == "Team meeting" and d["events"][0]["location"] == "Room 3, Phnom Penh"
    assert b"FREQ=WEEKLY;COUNT=4" in call("ics-calendar-invite-generator-parser", repeat="WEEKLY", repeat_count=4).data
    fails("ics-calendar-invite-generator-parser", "INVALID_DATE", start="tomorrow")
    fails("ics-calendar-invite-generator-parser", "INVALID_ICS", mode="parse", ics="nothing")


def test_vcard():
    t = call("vcard-vcf-contact-generator-parser").data.decode()
    assert t.startswith("BEGIN:VCARD\r\nVERSION:3.0") and "N:Sok;Dara;;;" in t and "TEL;TYPE=CELL:+855 12 345 678" in t and "EMAIL;TYPE=INTERNET:dara@example.com" in t and "ORG:Shadow Tools Co." in t
    d = jcall("vcard-vcf-contact-generator-parser", mode="parse")
    assert d["contacts"][0]["name"] == "Dara Sok" and d["contacts"][0]["phones"] == "+855 12 345 678"
    fails("vcard-vcf-contact-generator-parser", "INVALID_PHONE", phones="CELL | abc")
    fails("vcard-vcf-contact-generator-parser", "INVALID_VCARD", mode="parse", vcf="x")
    fails("vcard-vcf-contact-generator-parser", "EMPTY_INPUT", first="", last="")


def test_slack_discord():
    d = jcall("slack-discord-embed-block-builder")
    pl = json.loads(d["json"])
    assert pl["embeds"][0]["color"] == 0x2ECC71 and len(pl["embeds"][0]["fields"]) == 3 and d["limitProblems"] == "(within limits)"
    d = jcall("slack-discord-embed-block-builder", platform="slack")
    pl = json.loads(d["json"])
    kinds = [b["type"] for b in pl["attachments"][0]["blocks"]]
    assert kinds == ["header", "section", "section", "actions", "context"]
    d = jcall("slack-discord-embed-block-builder", message="x" * 5000)
    assert "4,096" in d["limitProblems"]
    fails("slack-discord-embed-block-builder", "INVALID_FIELD", fields="no pipe here")
    fails("slack-discord-embed-block-builder", "INVALID_COLOR", color="red")


def test_deliverability():
    d = jcall("email-campaign-deliverability-calculator")
    assert d["bounceRatePct"] == 3.0 and d["complaintRatePct"] == 0.124 and d["health"] == "Watch" and d["deliveryRatePct"] == 97.0
    d = jcall("email-campaign-deliverability-calculator", bounces=800, delivered=9200, complaints=60)
    assert d["health"] == "At risk"
    fails("email-campaign-deliverability-calculator", "INVALID_NUMBERS", sent=10, bounces=20, delivered=0)
    fails("email-campaign-deliverability-calculator", "INVALID_NUMBERS", opens=100, clicks=200)


def test_newsletter_auditor():
    d = jcall("newsletter-reading-time-link-auditor")
    assert d["linkCount"] == 4 and d["imagesWithoutAlt"] == 1
    iss = {l["text"]: l["issues"] for l in d["links"]}
    assert "not https" in iss["Click here"] and "vague" in iss["Click here"] and "different site" in iss["https://other.com/"] and "empty link" in iss["empty"]
    d = jcall("newsletter-reading-time-link-auditor", html="<p>No footer</p>")
    assert "unsubscribe" in d["problems"].lower()
    fails("newsletter-reading-time-link-auditor", "EMPTY_INPUT", html=" ")


def test_plain_to_html():
    d = jcall("plain-text-to-html-email-converter")
    assert "<ul" in d["html"] and "<strong>Backup</strong>" in d["html"] and 'href="https://example.com/docs"' in d["html"] and "<li" in d["html"]
    d = jcall("plain-text-to-html-email-converter", text="<script>alert(1)</script>\nsecond")
    assert "&lt;script&gt;" in d["html"] and "<br>" in d["html"] and "<script>" not in d["html"]
    assert jcall("plain-text-to-html-email-converter", wrap=True)["html"].startswith("<!DOCTYPE html>")
    fails("plain-text-to-html-email-converter", "EMPTY_INPUT", text=" ")


def test_eml_extractor():
    d = jcall("eml-attachment-text-extractor", files=_SAMPLES["eml-attachment-text-extractor"])
    assert d["subject"] == "Hello" and "Plain body text" in d["text"] and [a["name"] for a in d["attachments"]] == ["notes.txt", "setup.exe"] and d["riskyAttachments"] == "setup.exe"
    fails("eml-attachment-text-extractor", "INVALID_EML", files=[("x.eml", b"just some notes\nnothing else")])


def test_list_cleaner():
    d = jcall("email-list-domain-grouper-cleaner")
    assert d["kept"] == 4 and d["typosFixed"] == 1 and d["removedInvalid"] == 1 and d["removedDuplicate"] == 1
    assert {x["domain"]: x["count"] for x in d["domains"]} == {"example.com": 2, "example.org": 1, "gmail.com": 1}
    r = call("email-list-domain-grouper-cleaner", output="csv")
    assert r.data.decode().splitlines()[0] == "email,domain" and r.filename.endswith(".csv")
    fails("email-list-domain-grouper-cleaner", "EMPTY_INPUT", emails=" ")


def test_template():
    d = jcall("professional-email-template-generator")
    assert d["subject"] == "Following up: the Q4 proposal" and "Hi Sokha," in d["body"] and d["body"].rstrip().endswith("Dara")
    d = jcall("professional-email-template-generator", template="invoice", tone="formal")
    assert d["body"].startswith("Dear Sokha") and "Payment reminder" in d["subject"]


xcat.install(globals(), "email", "email", "cat_email", "email-communication-tools", 18, ("email_tools",), _SAMPLES, lenient_files={"eml-raw-email-header-inspector"})
