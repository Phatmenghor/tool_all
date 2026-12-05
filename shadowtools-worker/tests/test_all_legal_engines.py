"""Real-input tests for the 14 Legal & Compliance Templates."""
from __future__ import annotations

import json

import pytest

import xcat
from app.errors import ToolError
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("legal")}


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


def test_privacy_policy():
    d = jcall("privacy-policy-generator")
    t = d["document"]
    assert t.startswith("# Privacy Policy for Shadow Tools") and "## Legal bases (GDPR)" in t and "CPRA" in t and "within 30 days (45 days under CCPA)" in t and "within 90 days" in t and "Effective date: 2026-12-05" in t and "Cookies and analytics" in t
    g = jcall("privacy-policy-generator", law="general", cookies=False, analytics=False, children=True)["document"]
    assert "Legal bases" not in g and "CPRA" not in g and "may be used by children" in g
    h = jcall("privacy-policy-generator", fmt="html")["document"]
    assert h.startswith("<h1>Privacy Policy for Shadow Tools</h1>") and "<ul>" in h
    fails("privacy-policy-generator", "INVALID_EMAIL", email="nope")
    fails("privacy-policy-generator", "INVALID_DATE", date="yesterday")
    fails("privacy-policy-generator", "EMPTY_INPUT", name=" ")


def test_terms():
    d = jcall("terms-of-service-generator")["document"]
    assert "Shadow Tools is free to use" in d and "governed by the laws of Cambodia" in d and "at least 16 years old" in d and "- Do not break the law" in d
    s = jcall("terms-of-service-generator", billing="subscription", refund_days=7)["document"]
    assert "renew automatically" in s and "within 7 days of payment" in s
    assert "non-refundable" in jcall("terms-of-service-generator", billing="one_time", refund_days=0)["document"]
    assert "limited licence" not in jcall("terms-of-service-generator", user_content=False)["document"]
    fails("terms-of-service-generator", "EMPTY_INPUT", jurisdiction=" ")


def test_cookie_policy():
    d = jcall("cookie-policy-consent-config-generator")
    cfg = json.loads(d["consentConfig"])
    assert d["cookieCount"] == 4 and d["categories"] == "necessary, functional, analytics, marketing" and cfg["categories"]["necessary"]["required"] is True and cfg["categories"]["analytics"]["defaultEnabled"] is False and cfg["categories"]["analytics"]["cookies"] == ["_ga"]
    assert "| _ga | Counts visits | 2 years | Google Analytics |" in d["cookiePolicy"]
    out = json.loads(jcall("cookie-policy-consent-config-generator", mode="opt_out")["consentConfig"])
    assert out["categories"]["marketing"]["defaultEnabled"] is True
    fails("cookie-policy-consent-config-generator", "INVALID_COOKIE", cookies="x | spam | y | z")


def test_nda():
    r = call("nda-agreement-pdf-generator")
    assert r.data[:5] == b"%PDF-" and r.mime == "application/pdf"
    d = jcall("nda-agreement-pdf-generator", output="text")
    assert d["endDate"] == "2028-12-05" and "Party A: Alpha Co., Ltd., Phnom Penh" in d["text"] and "3 more year(s)" in d["text"]
    one = jcall("nda-agreement-pdf-generator", output="text", kind="one_way")["text"]
    assert "Disclosing Party" in one and "Party A" not in one
    fails("nda-agreement-pdf-generator", "EMPTY_INPUT", purpose=" ")
    fails("nda-agreement-pdf-generator", "INVALID_DATE", date="soon")


def test_freelance_contract():
    assert call("freelance-service-contract-pdf").data[:5] == b"%PDF-"
    d = jcall("freelance-service-contract-pdf", output="text")
    assert d["total"] == 2000.0 and len(d["milestones"]) == 3 and d["milestones"][1]["amount"] == "1,000.00" and "Late payments add a fee of 1.5% per month" in d["text"] and "property of the Client once the Client has paid in full" in d["text"]
    assert "licence to use them" in jcall("freelance-service-contract-pdf", output="text", ip="contractor")["text"]
    fails("freelance-service-contract-pdf", "INVALID_NUMBER", milestones="A | abc | 2026-12-01")
    fails("freelance-service-contract-pdf", "INVALID_LINE", milestones="A | 5")
    fails("freelance-service-contract-pdf", "INVALID_DATE", milestones="A | 5 | tomorrow")


def test_dmca():
    d = jcall("dmca-takedown-notice-generator")
    assert d["urlCount"] == 2 and "17 U.S.C. 512(c)(3)" in d["notice"] and "/Dara Sok/" in d["notice"] and "under penalty of perjury" in d["notice"] and "- https://copycat.example.net/gallery/sunrise.jpg" in d["notice"]
    fails("dmca-takedown-notice-generator", "INVALID_URL", urls="not a url")
    fails("dmca-takedown-notice-generator", "EMPTY_INPUT", urls=" ")
    fails("dmca-takedown-notice-generator", "INVALID_EMAIL", email="x")


def test_sla():
    d = jcall("sla-uptime-downtime-calculator")
    assert d["downtimePerMonth"] == "43m 12s" and d["downtimePerDay"] == "1m 26s" and d["downtimePerYear"] == "8h 45m 36s" and d["secondsPerMonth"] == 2592.0
    assert d["actualDowntime"] == "3h 36m" and d["slaMet"] == "no" and d["overBudgetBy"] == "2h 52m 48s" and d["creditPercent"] == 10.0 and d["creditValue"] == 100.0
    lv = {x["uptime"]: x for x in d["commonLevels"]}
    assert lv["99%"]["perYear"] == "3d 15h 36m" and lv["99.999%"]["perYear"] == "5m 15s"
    ok = jcall("sla-uptime-downtime-calculator", actual=99.95)
    assert ok["slaMet"] == "yes" and ok["creditPercent"] == 0.0
    fails("sla-uptime-downtime-calculator", "INVALID_LINE", tiers="bad")


def test_license():
    d = jcall("open-source-license-file-generator", holder="Dara Sok")
    assert "Copyright (c) 2026 Dara Sok" in d["license"] and d["license"].startswith("MIT License") and "SPDX-License-Identifier: MIT" in d["sourceFileHeader"]
    g = jcall("open-source-license-file-generator", license="GPL-3.0")["license"]
    assert "GNU GENERAL PUBLIC LICENSE" in g and "Version 3, 29 June 2007" in g and len(g) > 34000
    a = jcall("open-source-license-file-generator", license="Apache-2.0")["license"]
    assert "Apache License" in a and "Version 2.0, January 2004" in a and len(a) > 11000
    assert "Copyright (c) 2026, Dara Sok" in jcall("open-source-license-file-generator", license="BSD-3-Clause", holder="Dara Sok")["license"]
    assert "THE SOFTWARE IS PROVIDED \"AS IS\" AND THE AUTHOR DISCLAIMS" in jcall("open-source-license-file-generator", license="ISC")["license"]
    assert "unlicense.org" in jcall("open-source-license-file-generator", license="Unlicense")["license"]
    f = call("open-source-license-file-generator", output="file")
    assert f.filename == "LICENSE" and f.mime == "text/plain"
    fails("open-source-license-file-generator", "INVALID_YEAR", year="26")


def test_gdpr_dsr():
    d = jcall("gdpr-dsr-response-template-generator")
    assert d["respondBy30Days"] == "2026-12-31" and d["oneCalendarMonth"] == "2027-01-01" and d["maxExtendedDeadline"] == "2027-03-01" and "Article 15" in d["requestRight"] and "by 2026-12-31" in d["letter"] and "Dear Alex Smith" in d["letter"]
    n = jcall("gdpr-dsr-response-template-generator", outcome="need_id", kind="erasure", complex=True)
    assert "confirm your identity" in n["letter"] and "extend this by up to two further months" in n["letter"] and "Article 17" in n["requestRight"]
    assert "right to complain" in jcall("gdpr-dsr-response-template-generator", outcome="refuse")["letter"]
    feb = jcall("gdpr-dsr-response-template-generator", received="2026-01-31")
    assert feb["oneCalendarMonth"] == "2026-02-28" and feb["respondBy30Days"] == "2026-03-02"
    fails("gdpr-dsr-response-template-generator", "INVALID_DATE", received="31/01/2026")


def test_subprocessors():
    d = jcall("subprocessor-list-page-generator")
    t = d["document"]
    assert d["vendorCount"] == 3 and t.index("Amazon Web Services") < t.index("Postmark") < t.index("Stripe") and d["regions"] == "EU (Frankfurt), US" and "at least 30 days" in t
    c = jcall("subprocessor-list-page-generator", vendors="name,purpose,region,data\nZed,Logs,US,IP addresses\nAbe,CDN,EU,Requests")
    assert c["vendorCount"] == 2 and c["document"].index("Abe") < c["document"].index("Zed")
    h = jcall("subprocessor-list-page-generator", fmt="html")["document"]
    assert "<table>" in h and "<th>Subprocessor</th>" in h
    fails("subprocessor-list-page-generator", "INVALID_LINE", vendors="Only one | two")


def test_wcag():
    d = jcall("wcag-accessibility-statement-generator")
    assert "(WCAG) 2.2 level AA" in d["document"] and "partially conforms" in d["document"] and "- Some older PDF" in d["document"] and "within 5 working days" in d["document"]
    assert "fully conforms" in jcall("wcag-accessibility-statement-generator", status="full")["document"]
    fails("wcag-accessibility-statement-generator", "INVALID_URL", site="example.com")
    fails("wcag-accessibility-statement-generator", "INVALID_EMAIL", email="x")


def test_affiliate():
    d = jcall("affiliate-disclosure-disclaimer-generator")
    assert d["types"] == "Affiliate links" and "may earn a commission at no extra cost to you" in d["document"] and "Short:" in d["document"] and "Long:" in d["document"] and "Where to put it" in d["document"]
    m = jcall("affiliate-disclosure-disclaimer-generator", amazon=True, medical=True, length="short")
    assert "As an Amazon Associate I earn from qualifying purchases." in m["document"] and "Long:" not in m["document"] and m["types"].count(",") == 2
    fails("affiliate-disclosure-disclaimer-generator", "EMPTY_INPUT", affiliate=False)


def test_retention():
    d = jcall("data-retention-schedule-builder")
    assert d["rowCount"] == 5 and d["warnings"] == "(none)" and "| Invoices | Legal obligation (Art. 6(1)(c)) | 10 years |" in d["document"]
    w = jcall("data-retention-schedule-builder", rows="A | consent | forever | x\nB | contract | 15 years | y\nC | consent | soon-ish | z\nD | consent | 1 year |")["warnings"]
    assert "indefinite" in w and "over 10 years" in w and "not a clear period" in w and "add a purpose" in w
    r = call("data-retention-schedule-builder", output="csv")
    assert r.data.decode().splitlines()[0] == "Data type,Legal basis,Retention,Purpose,Disposal" and r.filename.endswith(".csv")
    fails("data-retention-schedule-builder", "INVALID_BASIS", rows="A | vibes | 1 year")


def test_imprint():
    d = jcall("website-imprint-legal-notice-generator")["document"]
    assert d.startswith("# Legal Notice") and "Information according to section 5 of the Digital Services Act (DDG)" in d and "VAT ID" in d and "DE123456789" in d and "Amtsgericht Berlin-Charlottenburg, HRB 123456" in d
    de = jcall("website-imprint-legal-notice-generator", lang="de")["document"]
    assert de.startswith("# Impressum") and "Angaben gemäß § 5 DDG" in de and "Umsatzsteuer-Identifikationsnummer" in de and "Vertreten durch" in de
    at = jcall("website-imprint-legal-notice-generator", country="AT", vat="ATU12345678")["document"]
    assert "ECG" in at
    fails("website-imprint-legal-notice-generator", "INVALID_VAT", vat="ATU12345678")
    fails("website-imprint-legal-notice-generator", "INVALID_VAT", vat="12")
    fails("website-imprint-legal-notice-generator", "INVALID_EMAIL", email="x")


xcat.install(globals(), "legal", "legal", "cat_legal", "legal-compliance-tools", 14, ("legal_tools",), {})
