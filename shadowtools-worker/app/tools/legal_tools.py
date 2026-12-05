"""Category 38: Legal & Compliance Templates (cat_legal). 14 template generators and calculators on the standard library and reportlab.
Fully offline. These make DRAFTS from the details you type. They are not legal advice and no lawyer has reviewed the output."""
from __future__ import annotations

import csv
import html
import io
import json
import math
import re
from datetime import date, datetime, timedelta
from pathlib import Path

from . import xkit
from .doc_common import build_pdf
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "legal"
xkit.group_limits(CAT, {
    "draft": "These tools make draft templates from the details you type. They are NOT legal advice and no lawyer has checked them. Laws differ by country and change often, so have a qualified lawyer review anything before you rely on it or publish it.",
    "calc": "Numbers are limited to sensible ranges. Results are planning aids based on the values you type. Check your own contract for the exact definitions.",
    "pdf": "Printable PDFs are made on our server from what you type and deleted shortly after. These are drafts, NOT legal advice. Have a qualified lawyer review a contract before anyone signs it.",
})
DISC = "This is a template draft for general information. It is not legal advice. Have a qualified lawyer review it before you publish or sign it."
FMT = ("fmt", "Output format", "md", [("md", "Markdown"), ("html", "HTML")])
LIC_DIR = Path(__file__).parent / "licenses"
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _email(v, label="The email"):
    if not _EMAIL.match(v.strip()):
        raise err("INVALID_EMAIL", f"{label} is not a valid email address.")
    return v.strip()


def _req(v, label):
    if not str(v).strip():
        raise err("EMPTY_INPUT", f"Please fill in {label}.")
    return str(v).strip()


def _date(v, label="The date"):
    try:
        return datetime.strptime(v.strip(), "%Y-%m-%d").date()
    except ValueError:
        raise err("INVALID_DATE", f"{label} must look like 2026-12-05.") from None


def _render(title, sections, fmt, note=DISC):
    """sections: list of (heading, text). Lines starting with '- ' become bullet lists."""
    if fmt == "html":
        out = [f"<h1>{html.escape(title)}</h1>"]
        for h, body in sections:
            out.append(f"<h2>{html.escape(h)}</h2>")
            for blk in re.split(r"\n\s*\n", body.strip()):
                ls = blk.split("\n")
                if all(x.startswith("- ") for x in ls):
                    out.append("<ul>" + "".join(f"<li>{html.escape(x[2:])}</li>" for x in ls) + "</ul>")
                elif blk.startswith("|"):
                    rows = [[c.strip() for c in r.strip("|").split("|")] for r in ls if not re.match(r"^\|\s*-", r)]
                    out.append("<table><thead><tr>" + "".join(f"<th>{html.escape(c)}</th>" for c in rows[0]) + "</tr></thead><tbody>" + "".join("<tr>" + "".join(f"<td>{html.escape(c)}</td>" for c in r) + "</tr>" for r in rows[1:]) + "</tbody></table>")
                else:
                    out.append("<p>" + "<br>".join(html.escape(x) for x in ls) + "</p>")
        out.append(f"<!-- {html.escape(note)} -->")
        return "\n".join(out)
    out = [f"# {title}", ""]
    for h, body in sections:
        out += [f"## {h}", "", body.strip(), ""]
    out.append(f"<!-- {note} -->")
    return "\n".join(out) + "\n"


def _dur(sec):
    sec = int(round(sec))
    d, r = divmod(sec, 86400)
    h, r = divmod(r, 3600)
    m, s = divmod(r, 60)
    return " ".join(x for x in (f"{d}d" if d else "", f"{h}h" if h else "", f"{m}m" if m else "", f"{s}s" if s or not (d or h or m) else "") if x)


# ------------------------------------------------------------------ 1
@tool(CAT, "privacy-policy-generator", "draft", "Privacy Policy Generator", "ឧបករណ៍បង្កើតគោលការណ៍ឯកជនភាព",
      "Answer a few questions about your website or app (data collected, cookies, analytics, ads, payments, children, jurisdiction) to get a GDPR and CCPA-friendly Privacy Policy draft in Markdown or HTML.",
      "ឆ្លើយសំណួរខ្លីអំពីគេហទំព័រ ឬកម្មវិធីរបស់អ្នក (ទិន្នន័យដែលប្រមូល cookie analytics ការផ្សាយពាណិជ្ជកម្ម ការទូទាត់ កុមារ យុត្តាធិការ) ដើម្បីទទួលបានសេចក្តីព្រាងគោលការណ៍ឯកជនភាពសមស្រប GDPR និង CCPA ជា Markdown ឬ HTML។",
      [text("name", "Website or app name", "Shadow Tools", "My App", "Shadow Tools"), text("company", "Company or owner", "Shadow Tools Co., Ltd.", "", "Shadow Tools Co., Ltd."), text("email", "Privacy contact email", "privacy@example.com", "privacy@example.com", "privacy@example.com"), text("url", "Website address", "https://example.com", "https://example.com", "https://example.com"), sel("kind", "It is a", "website", [("website", "Website"), ("app", "Mobile app"), ("both", "Website and app")]),
       sel("law", "Laws to cover", "both", [("gdpr", "GDPR (EU/UK)"), ("ccpa", "CCPA/CPRA (California)"), ("both", "GDPR and CCPA"), ("general", "General")]), boolean("accounts", "Users create accounts", True), boolean("cookies", "Uses cookies", True), boolean("analytics", "Uses analytics", True), boolean("ads", "Shows ads", False), boolean("payments", "Takes payments", False), boolean("newsletter", "Sends emails or a newsletter", True),
       boolean("children", "Open to children under 13", False), boolean("share", "Shares data with service providers", True), boolean("transfers", "Data may be processed outside your country", True), num("retention_days", "Keep account data after closing (days)", 90, 0, 3650), text("date", "Effective date (YYYY-MM-DD)", "2026-12-05", "2026-12-05", "2026-12-05"), sel(*FMT)])
def privacy_policy_generator(p, files_in, limits):
    name, co, em = _req(p["name"], "the name"), _req(p["company"], "the company"), _email(p["email"], "The privacy email")
    _date(p["date"])
    gd, cc = p["law"] in ("gdpr", "both"), p["law"] in ("ccpa", "both")
    what = ["- Information you give us, such as your name and email address when you contact us."]
    if p["accounts"]:
        what.append("- Account details such as username, email and password (stored in hashed form).")
    if p["payments"]:
        what.append("- Payment details are handled by our payment provider. We do not store full card numbers.")
    if p["analytics"] or p["cookies"]:
        what.append("- Technical data such as IP address, browser, device, pages visited and time spent.")
    secs = [("Who we are", f"{co} (\"we\", \"us\") runs {name} at {p['url'].strip()}. This policy explains what personal data we collect through our {p['kind'] if p['kind'] != 'both' else 'website and app'}, why, and what choices you have. Contact us at {em}."), ("Information we collect", "\n".join(what))]
    use = ["- To run and improve " + name + ".", "- To answer your questions and give support."]
    if p["newsletter"]:
        use.append("- To send updates and newsletters. You can unsubscribe at any time.")
    if p["payments"]:
        use.append("- To process payments and prevent fraud.")
    if p["ads"]:
        use.append("- To show ads. Ad partners may use cookies to show ads that match your interests.")
    use.append("- To keep our service secure and meet legal duties.")
    secs.append(("How we use your information", "\n".join(use)))
    if gd:
        lb = ["- Contract: to give you the service you asked for.", "- Legitimate interests: to secure and improve our service.", "- Legal obligation: where the law requires us to keep records."]
        if p["analytics"] or p["cookies"] or p["newsletter"]:
            lb.append("- Consent: for non-essential cookies and marketing emails. You can withdraw consent at any time.")
        secs.append(("Legal bases (GDPR)", "\n".join(lb)))
    if p["cookies"] or p["analytics"]:
        secs.append(("Cookies and analytics", "We use cookies" + (" and an analytics service" if p["analytics"] else "") + " to make the site work and to understand how it is used. You can control cookies in your browser settings" + (" and through our cookie banner." if gd else ".")))
    if p["share"]:
        secs.append(("Who we share data with", "We share data only with service providers that help us run " + name + " (for example hosting, email delivery" + (", payments" if p["payments"] else "") + (", analytics" if p["analytics"] else "") + ") under contracts that protect your data. We do not sell your personal data" + ("." if not cc else ", and we do not share it for cross-context behavioural advertising unless you opt in.")))
    if p["transfers"]:
        secs.append(("International transfers", "Your data may be processed in countries other than your own." + (" Where required, we use safeguards such as Standard Contractual Clauses." if gd else "")))
    secs.append(("How long we keep data", f"We keep personal data only as long as needed for the purposes above. After you close your account we delete or anonymize it within {p['retention_days']} days, unless the law requires us to keep it longer."))
    rights = []
    if gd:
        rights += ["- Access, correct or delete your personal data.", "- Restrict or object to processing.", "- Receive your data in a portable format.", "- Withdraw consent at any time.", "- Complain to your local data protection authority."]
    if cc:
        rights += ["- Know what personal information we collect, use and disclose (CCPA/CPRA).", "- Delete or correct your personal information.", "- Opt out of the sale or sharing of personal information.", "- Not be treated unfairly for using these rights."]
    if not rights:
        rights = ["- Ask what data we hold about you.", "- Ask us to correct or delete it."]
    secs.append(("Your rights", "\n".join(rights) + f"\n\nTo use a right, email {em}. We will reply within 30 days" + (" (45 days under CCPA)." if cc else ".")))
    secs.append(("Security", "We use reasonable technical and organizational measures such as encryption in transit and access controls. No system is completely secure."))
    secs.append(("Children", f"{name} is not directed to children under 13 and we do not knowingly collect their data. If you think a child gave us data, contact us and we will delete it." if not p["children"] else f"{name} may be used by children under 13. We collect only what is needed and ask for a parent's or guardian's consent where the law requires it. Parents can contact us at {em} to review or delete a child's data."))
    secs.append(("Changes to this policy", f"We may update this policy. The effective date is shown below, and we will tell you about important changes.\n\nEffective date: {p['date'].strip()}"))
    secs.append(("Contact us", f"{co}\nEmail: {em}"))
    doc = _render(f"Privacy Policy for {name}", secs, p["fmt"])
    return rep(p, {"answer": f"Privacy Policy draft, {len(secs)} sections, {len(doc.split())} words", "document": doc, "sections": len(secs), "words": len(doc.split()), "disclaimer": DISC}, limits)


# ------------------------------------------------------------------ 2
@tool(CAT, "terms-of-service-generator", "draft", "Terms of Service Generator", "ឧបករណ៍បង្កើតលក្ខខណ្ឌប្រើប្រាស់សេវា",
      "Enter your service name, governing law, billing and refund rules and acceptable-use points to get a Terms of Service draft in Markdown or HTML.",
      "បញ្ចូលឈ្មោះសេវា ច្បាប់គ្រប់គ្រង ច្បាប់វិក្កយបត្រ និងបង្វិលប្រាក់ និងចំណុចប្រើប្រាស់ត្រឹមត្រូវ ដើម្បីទទួលបានសេចក្តីព្រាងលក្ខខណ្ឌប្រើប្រាស់ជា Markdown ឬ HTML។",
      [text("name", "Service name", "Shadow Tools", "My Service", "Shadow Tools"), text("company", "Company or owner", "Shadow Tools Co., Ltd.", "", "Shadow Tools Co., Ltd."), text("email", "Contact email", "legal@example.com", "legal@example.com", "legal@example.com"), text("jurisdiction", "Governing law (country or state)", "Cambodia", "Cambodia", "Cambodia"), sel("billing", "Billing", "free", [("free", "Free"), ("subscription", "Paid subscription"), ("one_time", "One-time purchase")]), num("refund_days", "Refund window (days, 0 = no refunds)", 14, 0, 365),
       num("min_age", "Minimum age", 16, 13, 21), area("rules", "Acceptable use rules (one per line)", "Do not break the law or help others to.\nDo not try to hack, overload or reverse engineer the service.\nDo not upload malware or content you have no right to share.", required=False), num("notice_days", "Notice before closing an account (days)", 14, 0, 365), boolean("user_content", "Users can upload content", True), text("date", "Effective date (YYYY-MM-DD)", "2026-12-05", "2026-12-05", "2026-12-05"), sel(*FMT)])
def terms_of_service_generator(p, files_in, limits):
    n, co, em, jur = _req(p["name"], "the service name"), _req(p["company"], "the company"), _email(p["email"]), _req(p["jurisdiction"], "the governing law")
    _date(p["date"])
    rules = lines_of(p["rules"], cap=30) or ["Use the service lawfully and respectfully."]
    secs = [("Acceptance", f"By using {n} you agree to these terms. If you do not agree, do not use the service. {co} (\"we\") provides {n}."), ("Who can use the service", f"You must be at least {p['min_age']} years old and able to form a binding contract.")]
    if p["billing"] != "free":
        rf = f"You can ask for a refund within {p['refund_days']} days of payment by emailing {em}." if p["refund_days"] else "All payments are final and non-refundable, except where the law requires otherwise."
        bill = ("Paid plans renew automatically until you cancel. You can cancel at any time and keep access until the end of the paid period. " if p["billing"] == "subscription" else "You pay once for the product you buy. ") + rf + " Prices may change with notice."
    else:
        bill = f"{n} is free to use. We may introduce paid features later and will tell you first."
    secs += [("Accounts", "You are responsible for your account and for keeping your password safe. Tell us at once if you think someone else used it."), ("Fees and refunds", bill), ("Acceptable use", "You agree to follow these rules:\n\n" + "\n".join("- " + r for r in rules))]
    secs.append(("Our content and your content", f"We own {n} and its software, design and brand. You may use the service as allowed here." + (" You keep ownership of content you upload, and you give us a limited licence to host and show it only to run the service. You promise you have the right to share it." if p["user_content"] else "")))
    secs += [("Ending the service", f"You can stop using {n} at any time. We may suspend or end accounts that break these terms" + (f", normally with {p['notice_days']} days' notice unless the breach is serious." if p["notice_days"] else ".")), ("No warranty", f"{n} is provided \"as is\" and \"as available\". We do not promise it will be error-free or always available."),
             ("Limit of liability", "To the extent the law allows, we are not liable for indirect or consequential losses, and our total liability is limited to the amount you paid us in the 12 months before the claim (or the minimum the law requires)."), ("Governing law", f"These terms are governed by the laws of {jur}. Disputes go to the courts of {jur}, unless your local consumer law says otherwise."),
             ("Changes", f"We may update these terms. If a change is important we will tell you. Using {n} after a change means you accept it.\n\nEffective date: {p['date'].strip()}"), ("Contact", f"{co}\nEmail: {em}")]
    doc = _render(f"Terms of Service for {n}", secs, p["fmt"])
    return rep(p, {"answer": f"Terms of Service draft, {len(secs)} sections, {len(doc.split())} words", "document": doc, "sections": len(secs), "words": len(doc.split()), "disclaimer": DISC}, limits)


# ------------------------------------------------------------------ 3
@tool(CAT, "cookie-policy-consent-config-generator", "draft", "Cookie Policy & Consent Banner Config Generator", "ឧបករណ៍បង្កើតគោលការណ៍ Cookie និងការកំណត់ប៊ែនណឺយល់ព្រម",
      "List your cookies by category to get a Cookie Policy with a cookie table and a JSON consent-banner configuration (categories off by default, opt-in or opt-out mode).",
      "រាយ cookie តាមប្រភេទ ដើម្បីទទួលបានគោលការណ៍ Cookie ជាមួយតារាង cookie និងការកំណត់ប៊ែនណឺយល់ព្រមជា JSON (ប្រភេទបិទជាលំនាំដើម របៀប opt-in ឬ opt-out)។",
      [text("site", "Website name", "Shadow Tools", "Example", "Shadow Tools"), text("email", "Contact email", "privacy@example.com", "privacy@example.com", "privacy@example.com"), area("cookies", "Cookies (name | category | purpose | duration | provider). Categories: necessary, functional, analytics, marketing", "session_id | necessary | Keeps you signed in | Session | Our site\nlang | functional | Remembers your language | 1 year | Our site\n_ga | analytics | Counts visits | 2 years | Google Analytics\n_fbp | marketing | Ad measurement | 3 months | Meta"),
       sel("mode", "Consent mode", "opt_in", [("opt_in", "Opt-in (EU/UK style: nothing runs until accepted)"), ("opt_out", "Opt-out (US style: runs until refused)")]), num("consent_months", "Ask again after (months)", 12, 1, 24), text("date", "Effective date (YYYY-MM-DD)", "2026-12-05", "2026-12-05", "2026-12-05"), sel(*FMT)])
def cookie_policy_consent_config_generator(p, files_in, limits):
    site, em = _req(p["site"], "the site name"), _email(p["email"])
    _date(p["date"])
    cats = {"necessary": "Strictly necessary", "functional": "Functional", "analytics": "Analytics", "marketing": "Marketing"}
    rows = []
    for ln in lines_of(p["cookies"], cap=300):
        a = [x.strip() for x in ln.split("|")]
        if len(a) < 4 or a[1].lower() not in cats:
            raise err("INVALID_COOKIE", f"Line '{ln[:40]}' needs name | category (necessary, functional, analytics, marketing) | purpose | duration [| provider].")
        rows.append({"name": a[0], "category": a[1].lower(), "purpose": a[2], "duration": a[3], "provider": a[4] if len(a) > 4 else ""})
    if not rows:
        raise err("EMPTY_INPUT", "Add at least one cookie.")
    used = [c for c in cats if any(r["category"] == c for r in rows)]
    secs = [("What are cookies", f"Cookies are small text files that {site} stores on your device. They help the site work, remember your choices and measure how it is used."), ("Cookies we use", "\n\n".join(f"### {cats[c]}\n\n" + "| Name | Purpose | Duration | Provider |\n| --- | --- | --- | --- |\n" + "\n".join(f"| {r['name']} | {r['purpose']} | {r['duration']} | {r['provider'] or '-'} |" for r in rows if r["category"] == c) for c in used) if p["fmt"] == "md" else "\n\n".join(cats[c] + "\n\n" + "| Name | Purpose | Duration | Provider |\n| --- | --- | --- | --- |\n" + "\n".join(f"| {r['name']} | {r['purpose']} | {r['duration']} | {r['provider'] or '-'} |" for r in rows if r["category"] == c) for c in used)),
            ("Your choices", ("Non-essential cookies are only set after you accept them in our cookie banner. " if p["mode"] == "opt_in" else "You can refuse non-essential cookies in our cookie banner at any time. ") + "You can also block or delete cookies in your browser settings, but some parts of the site may stop working. We ask for your choice again after " + f"{p['consent_months']} months."), ("Contact", f"Questions about cookies: {em}\n\nEffective date: {p['date'].strip()}")]
    doc = _render(f"Cookie Policy for {site}", secs, p["fmt"])
    cfg = {"version": 1, "mode": p["mode"], "consentDurationMonths": p["consent_months"], "banner": {"title": "We use cookies", "text": f"{site} uses cookies to run the site" + (", measure usage and show relevant ads." if "marketing" in used else " and measure usage."), "acceptAll": "Accept all", "rejectAll": "Reject non-essential", "customize": "Choose", "policyLink": "/cookie-policy"},
           "categories": {c: {"label": cats[c], "required": c == "necessary", "defaultEnabled": c == "necessary" or p["mode"] == "opt_out", "cookies": [r["name"] for r in rows if r["category"] == c]} for c in used}}
    return rep(p, {"answer": f"{len(rows)} cookie(s) in {len(used)} categor{'y' if len(used) == 1 else 'ies'}", "cookiePolicy": doc, "consentConfig": json.dumps(cfg, indent=2, ensure_ascii=False), "cookieCount": len(rows), "categories": ", ".join(used), "disclaimer": DISC}, limits)


# ------------------------------------------------------------------ 4
def _sig_block(a, b):
    return f"{a}\n\nSignature: ______________________    Date: ______________\n\n{b}\n\nSignature: ______________________    Date: ______________"


@tool(CAT, "nda-agreement-pdf-generator", "pdf", "NDA (Non-Disclosure Agreement) PDF Generator", "ឧបករណ៍បង្កើតកិច្ចព្រមព្រៀងរក្សាការសម្ងាត់ (NDA) PDF",
      "Enter the parties, one-way or mutual, term and governing law to get a printable Non-Disclosure Agreement as a PDF, or read the text first.",
      "បញ្ចូលភាគី ម្ខាង ឬទាំងពីរ រយៈពេល និងច្បាប់គ្រប់គ្រង ដើម្បីទទួលបានកិច្ចព្រមព្រៀងរក្សាការសម្ងាត់សម្រាប់បោះពុម្ពជា PDF ឬមើលអត្ថបទជាមុន។",
      [sel("kind", "Type", "mutual", [("mutual", "Mutual (both share secrets)"), ("one_way", "One-way (one side shares)")]), text("disclosing", "Disclosing party (name and address)", "Alpha Co., Ltd., Phnom Penh", "Name, address", "Alpha Co., Ltd., Phnom Penh"), text("receiving", "Receiving party (name and address)", "Beta Studio, Siem Reap", "Name, address", "Beta Studio, Siem Reap"), area("purpose", "Purpose of sharing", "Evaluating a possible software development partnership."),
       num("term_years", "Agreement lasts (years)", 2, 1, 20), num("survive_years", "Secrets stay protected after the end (years)", 3, 0, 20), text("jurisdiction", "Governing law", "the Kingdom of Cambodia", "", "the Kingdom of Cambodia"), text("date", "Effective date (YYYY-MM-DD)", "2026-12-05", "2026-12-05", "2026-12-05"), sel("output", "Result", "pdf", [("pdf", "Printable PDF"), ("text", "Read the text")])])
def nda_agreement_pdf_generator(p, files_in, limits):
    d, r = _req(p["disclosing"], "the disclosing party"), _req(p["receiving"], "the receiving party")
    eff = _date(p["date"], "The effective date")
    purpose, jur = _req(p["purpose"], "the purpose"), _req(p["jurisdiction"], "the governing law")
    mutual = p["kind"] == "mutual"
    A, B = ("Party A", "Party B") if mutual else ("Disclosing Party", "Receiving Party")
    end = date(eff.year + p["term_years"], eff.month, min(eff.day, 28) if eff.month == 2 else eff.day)
    secs = [("Parties", f"This {'Mutual ' if mutual else ''}Non-Disclosure Agreement is made on {eff.isoformat()} between:\n\n{A}: {d}\n{B}: {r}"),
            ("1. Purpose", f"The parties wish to share confidential information for this purpose: {purpose} (the \"Purpose\")."),
            ("2. Confidential Information", "Confidential Information means non-public information shared " + ("by either party" if mutual else "by the Disclosing Party") + " in any form, that is marked confidential or that a reasonable person would understand to be confidential, including business plans, source code, designs, customer data and financial information."),
            ("3. Duties", f"The {'receiving party' if mutual else 'Receiving Party'} will (a) keep Confidential Information secret and protect it with at least reasonable care, (b) use it only for the Purpose, and (c) share it only with people who need to know and are bound by similar duties."),
            ("4. Exceptions", "These duties do not apply to information that is or becomes public without a breach, was already known, was received lawfully from a third party, was developed independently, or must be disclosed by law (with prompt notice where lawful)."),
            ("5. Return or destruction", "On request or when this agreement ends, each receiving party will return or destroy Confidential Information and confirm this in writing."),
            ("6. Term", f"This agreement runs for {p['term_years']} year(s) from the effective date, to {end.isoformat()}. Duties for Confidential Information continue for {p['survive_years']} more year(s) after it ends" + (", and for trade secrets as long as they stay secret." if p["survive_years"] else ".")),
            ("7. No licence", "Nothing here gives either party any right to the other's intellectual property. All information stays the property of its owner."),
            ("8. Remedies", "Unauthorized use or disclosure may cause harm that money cannot fix, so the affected party may seek an injunction in addition to other remedies."),
            ("9. General", f"This agreement is the whole agreement on this subject, can be changed only in writing signed by both parties, and is governed by the laws of {jur}."),
            ("Signatures", _sig_block(f"{A}: {d.split(',')[0]}", f"{B}: {r.split(',')[0]}"))]
    if p["output"] == "text":
        return rep(p, {"answer": f"{'Mutual' if mutual else 'One-way'} NDA, {len(secs)} parts", "text": "\n\n".join(f"{h}\n{b}" for h, b in secs), "endDate": end.isoformat(), "disclaimer": DISC}, limits)
    pdf = build_pdf(title="Non-Disclosure Agreement", from_block="", to_block="", meta=[("Date", eff.isoformat()), ("Type", "Mutual" if mutual else "One-way")], sections=secs, footer="NDA draft - not legal advice - ShadowTools")
    return binary(p, pdf, "nda-agreement.pdf", "application/pdf", limits, {"answer": f"{'Mutual' if mutual else 'One-way'} NDA PDF, ends {end.isoformat()}", "disclaimer": DISC})


# ------------------------------------------------------------------ 5
@tool(CAT, "freelance-service-contract-pdf", "pdf", "Freelance Service Contract PDF", "ឧបករណ៍បង្កើតកិច្ចសន្យាសេវាកម្មសេរី PDF",
      "Enter client, contractor, scope, milestones, IP ownership and payment terms to get a printable Service Agreement as a PDF, with a milestone payment table.",
      "បញ្ចូលអតិថិជន អ្នកទទួលការងារ វិសាលភាព ដំណាក់កាល កម្មសិទ្ធិបញ្ញា និងលក្ខខណ្ឌទូទាត់ ដើម្បីទទួលបានកិច្ចព្រមព្រៀងសេវាកម្មសម្រាប់បោះពុម្ពជា PDF ជាមួយតារាងទូទាត់ជាដំណាក់កាល។",
      [text("client", "Client (name and address)", "Alpha Co., Ltd., Phnom Penh", "", "Alpha Co., Ltd., Phnom Penh"), text("contractor", "Contractor (name and address)", "Dara Sok, Phnom Penh", "", "Dara Sok, Phnom Penh"), area("scope", "Scope of work", "Design and build a 5-page marketing website with a contact form and basic SEO setup."),
       area("milestones", "Milestones (name | amount | due date YYYY-MM-DD)", "Kick-off and design | 500 | 2026-12-15\nBuild and review | 1000 | 2027-01-15\nLaunch | 500 | 2027-01-31"), text("currency", "Currency", "USD", "USD", "USD"), sel("ip", "Who owns the finished work", "client", [("client", "Client, after full payment"), ("contractor", "Contractor, client gets a licence"), ("shared", "Contractor keeps tools, client owns deliverables")]), num("pay_days", "Pay each invoice within (days)", 14, 0, 120), num("late_pct", "Late fee per month (%)", 1.5, 0, 10),
       num("revisions", "Rounds of revisions included", 2, 0, 20), num("notice_days", "Notice to end the contract (days)", 14, 0, 180), text("jurisdiction", "Governing law", "the Kingdom of Cambodia", "", "the Kingdom of Cambodia"), text("date", "Date (YYYY-MM-DD)", "2026-12-05", "2026-12-05", "2026-12-05"), sel("output", "Result", "pdf", [("pdf", "Printable PDF"), ("text", "Read the text")])])
def freelance_service_contract_pdf(p, files_in, limits):
    cl, co, sc = _req(p["client"], "the client"), _req(p["contractor"], "the contractor"), _req(p["scope"], "the scope")
    dt, jur, cur = _date(p["date"]), _req(p["jurisdiction"], "the governing law"), _req(p["currency"], "the currency")
    ms, total = [], 0.0
    for ln in lines_of(p["milestones"], cap=30):
        a = [x.strip() for x in ln.split("|")]
        if len(a) < 3:
            raise err("INVALID_LINE", f"Line '{ln[:40]}' needs name | amount | due date.")
        try:
            amt = float(a[1].replace(",", ""))
        except ValueError:
            raise err("INVALID_NUMBER", f"Amount '{a[1][:15]}' is not a number.") from None
        if amt < 0:
            raise err("INVALID_NUMBER", "Amounts cannot be negative.")
        _date(a[2], f"The due date for {a[0][:20]}")
        total += amt
        ms.append([a[0], a[2], f"{amt:,.2f}"])
    if not ms:
        raise err("EMPTY_INPUT", "Add at least one milestone.")
    ipt = {"client": "All deliverables created for this project become the property of the Client once the Client has paid in full. Until then the Contractor keeps ownership and the Client has a licence to review them.", "contractor": "The Contractor owns the deliverables and grants the Client a non-exclusive, perpetual licence to use them for the Client's business.", "shared": "The Client owns the final deliverables once paid in full. The Contractor keeps ownership of pre-existing tools, templates and know-how and grants the Client a licence to use any of them included in the deliverables."}[p["ip"]]
    secs = [("Parties", f"Client: {cl}\nContractor: {co}\nDate: {dt.isoformat()}"), ("1. Services", f"The Contractor will provide the following services: {sc}"), ("2. Payment", f"The Client will pay {cur} {total:,.2f} in total, in the milestones in the table below. Each invoice is due within {p['pay_days']} days." + (f" Late payments add a fee of {p['late_pct']:g}% per month." if p["late_pct"] else "")),
            ("3. Revisions", f"The fee includes {p['revisions']} round(s) of revisions. More revisions are charged at a rate to be agreed in writing."), ("4. Intellectual property", ipt), ("5. Confidentiality", "Each party will keep the other's non-public information confidential and use it only for this project."),
            ("6. Independent contractor", "The Contractor is an independent contractor, not an employee. The Contractor is responsible for their own taxes, tools and working hours."), ("7. Ending the contract", f"Either party may end this contract with {p['notice_days']} days' written notice. The Client pays for work completed up to the end date."),
            ("8. Liability", "Each party's liability is limited to the fees paid under this contract, except where the law does not allow a limit."), ("9. Governing law", f"This contract is governed by the laws of {jur}. It is the whole agreement and can be changed only in writing signed by both parties."), ("Signatures", _sig_block("Client: " + cl.split(",")[0], "Contractor: " + co.split(",")[0]))]
    if p["output"] == "text":
        return rep(p, {"answer": f"Contract with {len(ms)} milestone(s), total {cur} {total:,.2f}", "total": round(total, 2), "milestones": [{"name": a, "due": b, "amount": c} for a, b, c in ms], "text": "\n\n".join(f"{h}\n{b}" for h, b in secs), "disclaimer": DISC}, limits)
    pdf = build_pdf(title="Service Agreement", from_block="", to_block="", meta=[("Date", dt.isoformat()), ("Total", f"{cur} {total:,.2f}")], columns=["Milestone", "Due", f"Amount ({cur})"], rows=ms, col_widths=[0.5, 0.25, 0.25], sections=secs, footer="Service agreement draft - not legal advice - ShadowTools")
    return binary(p, pdf, "service-agreement.pdf", "application/pdf", limits, {"answer": f"Service agreement PDF, total {cur} {total:,.2f}", "disclaimer": DISC})


# ------------------------------------------------------------------ 6
@tool(CAT, "dmca-takedown-notice-generator", "draft", "DMCA Takedown Notice Generator", "ឧបករណ៍បង្កើតលិខិតស្នើលុបខ្លឹមសារ DMCA",
      "Enter the copyright owner, the original work and the infringing URLs to get a structured DMCA takedown notice with all elements of 17 U.S.C. 512(c)(3). You send it yourself.",
      "បញ្ចូលម្ចាស់កម្មសិទ្ធិ ស្នាដៃដើម និង URL ដែលរំលោភ ដើម្បីទទួលបានលិខិតស្នើលុប DMCA មានរចនាសម្ព័ន្ធ ជាមួយធាតុទាំងអស់នៃ 17 U.S.C. 512(c)(3)។ អ្នកផ្ញើដោយខ្លួនឯង។",
      [text("owner", "Copyright owner (or agent)", "Dara Sok", "", "Dara Sok"), text("address", "Mailing address", "12 Street 51, Phnom Penh, Cambodia", "", "12 Street 51, Phnom Penh, Cambodia"), text("email", "Email", "dara@example.com", "", "dara@example.com"), text("phone", "Phone (optional)", "+855 12 345 678", "", "+855 12 345 678"), text("recipient", "Send to (host or designated agent)", "Copyright Agent, Example Hosting Inc.", "", "Copyright Agent, Example Hosting Inc."),
       area("work", "The copyrighted work", "My original photograph \"Sunrise over Angkor\", first published in 2024."), text("original_url", "Where the original is (URL, optional)", "https://example.com/photos/sunrise", "https://", "https://example.com/photos/sunrise"), area("urls", "Infringing URLs (one per line)", "https://copycat.example.net/gallery/sunrise.jpg\nhttps://copycat.example.net/blog/post-12"), text("signature", "Electronic signature (full name)", "Dara Sok", "", "Dara Sok"), text("date", "Date (YYYY-MM-DD)", "2026-12-05", "2026-12-05", "2026-12-05")])
def dmca_takedown_notice_generator(p, files_in, limits):
    ow, ad, em, rc = _req(p["owner"], "the owner"), _req(p["address"], "the address"), _email(p["email"]), _req(p["recipient"], "the recipient")
    wk, sg, dt = _req(p["work"], "the work"), _req(p["signature"], "the signature"), _date(p["date"])
    urls = lines_of(p["urls"], cap=100)
    if not urls:
        raise err("EMPTY_INPUT", "Add at least one infringing URL.")
    for u in urls + ([p["original_url"].strip()] if p["original_url"].strip() else []):
        if not re.match(r"^https?://[^\s]+$", u):
            raise err("INVALID_URL", f"'{u[:40]}' must be a full web address starting with http:// or https://.")
    letter = f"""To: {rc}
Date: {dt.isoformat()}
Subject: DMCA Notice of Claimed Infringement

Dear Sir or Madam,

I am writing under the Digital Millennium Copyright Act, 17 U.S.C. 512(c)(3), to notify you of material on your service that infringes copyright.

1. Copyrighted work
{wk}{chr(10) + 'Original location: ' + p['original_url'].strip() if p['original_url'].strip() else ''}

2. Infringing material (please remove or disable access to):
""" + "\n".join(f"- {u}" for u in urls) + f"""

3. Contact information of the complaining party
{ow}
{ad}
Email: {em}{chr(10) + 'Phone: ' + p['phone'].strip() if p['phone'].strip() else ''}

4. Good-faith statement
I have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.

5. Accuracy and authority statement
The information in this notice is accurate, and under penalty of perjury, I am the owner of an exclusive right that is allegedly infringed, or I am authorized to act on behalf of the owner.

Please act expeditiously to remove or disable access to the material.

Sincerely,
/{sg}/
{ow}"""
    return rep(p, {"answer": f"DMCA notice for {len(urls)} URL(s)", "notice": letter, "urlCount": len(urls), "checklist": "All 6 elements included: work identified, material and location, contact details, good-faith statement, accuracy and authority under penalty of perjury, signature.", "warning": "A false DMCA claim can lead to liability (17 U.S.C. 512(f)). Send only if you are sure. Some hosts have their own online form.", "disclaimer": DISC}, limits)


# ------------------------------------------------------------------ 7
_SLA = [99.0, 99.5, 99.9, 99.95, 99.99, 99.999]


@tool(CAT, "sla-uptime-downtime-calculator", "calc", "SLA Uptime & Downtime Calculator", "ឧបករណ៍គណនា SLA Uptime និង Downtime",
      "Turn an uptime promise (99% to 99.999%) into allowed downtime per day, week, month and year, and work out the service credit from your credit tiers for the uptime you actually had.",
      "បំលែងការសន្យា uptime (99% ដល់ 99.999%) ទៅជាពេល downtime ដែលអនុញ្ញាតក្នុងមួយថ្ងៃ សប្តាហ៍ ខែ និងឆ្នាំ ហើយគណនាឥណទានសេវាតាមកម្រិតរបស់អ្នកសម្រាប់ uptime ពិត។",
      [num("sla", "Promised uptime (%)", 99.9, 90.0, 99.99999), num("actual", "Actual uptime this month (%) (0 = skip)", 99.5, 0.0, 100.0), num("month_days", "Days in the month", 30, 28, 31), area("tiers", "Credit tiers (uptime at least | credit %). Highest first.", "99.9 | 0\n99.0 | 10\n95.0 | 25\n0 | 100", required=False), num("monthly_fee", "Monthly fee (to value the credit)", 1000.0, 0, 1e9)])
def sla_uptime_downtime_calculator(p, files_in, limits):
    def allowed(pct):
        f = 1 - pct / 100
        return {"day": f * 86400, "week": f * 7 * 86400, "month": f * p["month_days"] * 86400, "quarter": f * 91.25 * 86400, "year": f * 365 * 86400}
    a = allowed(p["sla"])
    table = [{"uptime": f"{v:g}%", "perDay": _dur(allowed(v)["day"]), "perWeek": _dur(allowed(v)["week"]), "perMonth": _dur(allowed(v)["month"]), "perYear": _dur(allowed(v)["year"])} for v in _SLA]
    d = {"answer": f"{p['sla']:g}% allows {_dur(a['month'])} downtime per month ({_dur(a['year'])} per year)", "promisedUptime": p["sla"], "downtimePerDay": _dur(a["day"]), "downtimePerWeek": _dur(a["week"]), "downtimePerMonth": _dur(a["month"]), "downtimePerQuarter": _dur(a["quarter"]), "downtimePerYear": _dur(a["year"]), "secondsPerMonth": round(a["month"], 1), "commonLevels": table}
    if p["actual"] > 0:
        used = (1 - p["actual"] / 100) * p["month_days"] * 86400
        d["actualDowntime"] = _dur(used)
        d["slaMet"] = "yes" if p["actual"] >= p["sla"] else "no"
        d["overBudgetBy"] = _dur(max(0, used - a["month"]))
        tiers = []
        for ln in lines_of(p["tiers"], cap=20):
            x = [y.strip() for y in ln.split("|")]
            if len(x) < 2:
                raise err("INVALID_LINE", f"Tier '{ln[:30]}' needs uptime | credit %.")
            try:
                tiers.append((float(x[0]), float(x[1].rstrip("%"))))
            except ValueError:
                raise err("INVALID_NUMBER", f"Tier '{ln[:30]}' has a number that cannot be read.") from None
        tiers.sort(reverse=True)
        credit = next((c for m, c in tiers if p["actual"] >= m), 0.0) if tiers else 0.0
        d["creditPercent"] = credit
        d["creditValue"] = round(p["monthly_fee"] * credit / 100, 2)
    return rep(p, d, limits)


# ------------------------------------------------------------------ 8
_LIC = {"MIT": "MIT License", "Apache-2.0": "Apache License 2.0", "GPL-3.0": "GNU GPL v3", "BSD-3-Clause": "BSD 3-Clause", "ISC": "ISC License", "Unlicense": "The Unlicense"}


def _license_text(k, year, holder):
    if k == "MIT":
        return f"""MIT License

Copyright (c) {year} {holder}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""
    if k == "ISC":
        return f"""ISC License

Copyright (c) {year} {holder}

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
"""
    if k == "BSD-3-Clause":
        return f"""BSD 3-Clause License

Copyright (c) {year}, {holder}
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
"""
    if k == "Unlicense":
        return """This is free and unencumbered software released into the public domain.

Anyone is free to copy, modify, publish, use, compile, sell, or
distribute this software, either in source code form or as a compiled
binary, for any purpose, commercial or non-commercial, and by any
means.

In jurisdictions that recognize copyright laws, the author or authors
of this software dedicate any and all copyright interest in the
software to the public domain. We make this dedication for the benefit
of the public at large and to the detriment of our heirs and
successors. We intend this dedication to be an overt act of
relinquishment in perpetuity of all present and future rights to this
software under copyright law.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR
OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,
ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.

For more information, please refer to <https://unlicense.org>
"""
    f = LIC_DIR / ("Apache-2.0.txt" if k == "Apache-2.0" else "GPL-3.0.txt")
    return f.read_text("utf-8")


@tool(CAT, "open-source-license-file-generator", "draft", "Open Source LICENSE File Generator", "ឧបករណ៍បង្កើតឯកសារ LICENSE ប្រភពបើកចំហ",
      "Get the exact LICENSE text for MIT, Apache-2.0, GPL-3.0, BSD-3-Clause, ISC or Unlicense with your year and name filled in, plus a short source-file header and a README line.",
      "ទទួលអត្ថបទ LICENSE ត្រឹមត្រូវសម្រាប់ MIT Apache-2.0 GPL-3.0 BSD-3-Clause ISC ឬ Unlicense ជាមួយឆ្នាំ និងឈ្មោះរបស់អ្នក ព្រមទាំងបឋមកថាខ្លីសម្រាប់ឯកសារប្រភព និងបន្ទាត់ README។",
      [sel("license", "License", "MIT", [(k, v) for k, v in _LIC.items()]), text("year", "Copyright year", "2026", "2026", "2026"), text("holder", "Copyright holder", "Dara Sok", "Your name or company", "Dara Sok"), sel("output", "Result", "report", [("report", "Show the text"), ("file", "Download LICENSE")])])
def open_source_license_file_generator(p, files_in, limits):
    k, yr, hd = p["license"], p["year"].strip(), _req(p["holder"], "the copyright holder")
    if not re.fullmatch(r"\d{4}(\s*-\s*\d{4})?", yr):
        raise err("INVALID_YEAR", "The year must look like 2026 or 2024-2026.")
    body = _license_text(k, yr, hd)
    hdr = {"MIT": f"// Copyright (c) {yr} {hd}\n// SPDX-License-Identifier: MIT", "Apache-2.0": f"// Copyright {yr} {hd}\n// Licensed under the Apache License, Version 2.0 (the \"License\");\n// you may not use this file except in compliance with the License.\n// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0\n// SPDX-License-Identifier: Apache-2.0",
           "GPL-3.0": f"// Copyright (C) {yr} {hd}\n// This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.\n// SPDX-License-Identifier: GPL-3.0-or-later",
           "BSD-3-Clause": f"// Copyright (c) {yr}, {hd}\n// SPDX-License-Identifier: BSD-3-Clause", "ISC": f"// Copyright (c) {yr} {hd}\n// SPDX-License-Identifier: ISC", "Unlicense": "// This is free and unencumbered software released into the public domain.\n// SPDX-License-Identifier: Unlicense"}[k]
    if p["output"] == "file":
        return binary(p, body.encode("utf-8"), "LICENSE", "text/plain", limits, {"answer": f"{_LIC[k]} LICENSE ({len(body)} characters)"})
    return rep(p, {"answer": f"{_LIC[k]} for {hd} ({yr}), {len(body)} characters", "spdx": k, "license": body, "sourceFileHeader": hdr, "readmeLine": f"Licensed under the {_LIC[k]} (SPDX: {k}). See the LICENSE file.", "disclaimer": "Choose a licence with care. It is hard to change once others use your code. This is not legal advice."}, limits)


# ------------------------------------------------------------------ 9
_DSR = {"access": ("Right of access (Article 15)", "a copy of your personal data and information about how we use it"), "erasure": ("Right to erasure (Article 17)", "deletion of your personal data"), "portability": ("Right to data portability (Article 20)", "your personal data in a structured, commonly used, machine-readable format"),
        "rectification": ("Right to rectification (Article 16)", "correction of inaccurate personal data"), "restriction": ("Right to restriction (Article 18)", "restriction of how we process your personal data"), "objection": ("Right to object (Article 21)", "that we stop processing your personal data for the purposes you object to")}


@tool(CAT, "gdpr-dsr-response-template-generator", "draft", "GDPR DSR Response Letter Generator", "ឧបករណ៍បង្កើតលិខិតឆ្លើយតប GDPR DSR",
      "Generate a reply to a GDPR data subject request (access, erasure, portability, rectification, restriction, objection) with the response deadline worked out from the date you received it.",
      "បង្កើតលិខិតឆ្លើយតបសំណើអ្នកជាម្ចាស់ទិន្នន័យ GDPR (ចូលប្រើ លុប ផ្ទេរ កែតម្រូវ កម្រិត ជំទាស់) ជាមួយកាលកំណត់ឆ្លើយតបគណនាពីថ្ងៃដែលអ្នកទទួលបាន។",
      [sel("kind", "Request type", "access", [(k, v[0]) for k, v in _DSR.items()]), sel("outcome", "Your answer", "fulfil", [("fulfil", "We will do it / have done it"), ("need_id", "We need to verify identity first"), ("refuse", "We cannot do it (explain why)")]), text("controller", "Your organization", "Shadow Tools Co., Ltd.", "", "Shadow Tools Co., Ltd."), text("subject", "Requester name", "Alex Smith", "", "Alex Smith"), text("received", "Date you received the request (YYYY-MM-DD)", "2026-12-01", "2026-12-01", "2026-12-01"),
       text("email", "Privacy contact email", "privacy@example.com", "privacy@example.com", "privacy@example.com"), text("sender", "Signed by", "Data Protection Team", "", "Data Protection Team"), area("details", "Details (what you will do, or the reason for refusal)", "We have attached a copy of the data we hold about you and a list of the purposes and recipients.", required=False), boolean("complex", "Request is complex or numerous (extend by up to 2 months)", False)])
def gdpr_dsr_response_template_generator(p, files_in, limits):
    ct, sb, em, snd = _req(p["controller"], "your organization"), _req(p["subject"], "the requester"), _email(p["email"]), _req(p["sender"], "the signer")
    rc = _date(p["received"], "The received date")
    title, what = _DSR[p["kind"]]
    due = rc + timedelta(days=30)
    m = rc.month % 12 + 1
    y = rc.year + (1 if rc.month == 12 else 0)
    import calendar
    cal = date(y, m, min(rc.day, calendar.monthrange(y, m)[1]))
    mm = rc.month + 3
    ey, em_ = rc.year + (mm - 1) // 12, (mm - 1) % 12 + 1
    ext = date(ey, em_, min(rc.day, calendar.monthrange(ey, em_)[1]))
    det = p["details"].strip()
    if p["outcome"] == "fulfil":
        body = f"We have handled your request for {what}.\n\n{det}" if det else f"We are handling your request for {what} and will complete it by the date below."
    elif p["outcome"] == "need_id":
        body = f"Before we can act on your request for {what}, we need to confirm your identity so that we do not give your data to the wrong person. Please reply with the information requested below.\n\n{det or 'Please send a copy of a government-issued ID with all but your name and photo hidden, or confirm details we can match with your account.'}\n\nThe response period starts when we have the information needed to identify you."
    else:
        body = f"We cannot fully act on your request for {what} for the following reason:\n\n{det or '[state the specific reason, for example a legal duty to keep the data, or the rights of others]'}\n\nYou have the right to complain to your local data protection authority and to seek a judicial remedy."
    letter = f"""Subject: Your {title} request

Dear {sb},

Thank you for your request of {rc.isoformat()} to {ct}. {body}

We will respond fully within 30 days of receiving your request, that is by {due.isoformat()}.""" + (f" Because your request is complex, we may extend this by up to two further months (to about {ext.isoformat()}); if we do, we will tell you within the first month and explain why." if p["complex"] else "") + f"""

If you have questions, contact us at {em}.

Kind regards,
{snd}
{ct}"""
    return rep(p, {"answer": f"{title}: respond by {due.isoformat()}" + (f" (extendable to {ext.isoformat()})" if p["complex"] else ""), "letter": letter, "requestRight": title, "receivedOn": rc.isoformat(), "respondBy30Days": due.isoformat(), "oneCalendarMonth": cal.isoformat(), "maxExtendedDeadline": ext.isoformat(), "daysLeftFromReceived": 30, "note": "GDPR Art. 12(3) says 'without undue delay and in any event within one month'. This tool uses 30 days as the safe date and shows the calendar-month date too. Keep a record of the request and your answer.", "disclaimer": DISC}, limits)


# ------------------------------------------------------------------ 10
@tool(CAT, "subprocessor-list-page-generator", "draft", "Subprocessor List Page Generator", "ឧបករណ៍បង្កើតទំព័របញ្ជី Subprocessor",
      "Turn a vendor list (name, purpose, region, data) or a CSV into a clean Subprocessors page with a table, update date and notice text, in Markdown or HTML.",
      "បំលែងបញ្ជីអ្នកផ្គត់ផ្គង់ (ឈ្មោះ គោលបំណង តំបន់ ទិន្នន័យ) ឬ CSV ទៅជាទំព័រ Subprocessors ស្អាតមានតារាង កាលបរិច្ឆេទធ្វើបច្ចុប្បន្នភាព និងអត្ថបទជូនដំណឹង ជា Markdown ឬ HTML។",
      [text("company", "Your company", "Shadow Tools Co., Ltd.", "", "Shadow Tools Co., Ltd."), area("vendors", "Vendors (name | purpose | region | data, one per line; or CSV with a header)", "Amazon Web Services | Cloud hosting | EU (Frankfurt) | All service data\nStripe | Payment processing | US | Billing details\nPostmark | Transactional email | US | Email addresses"), text("date", "Last updated (YYYY-MM-DD)", "2026-12-05", "2026-12-05", "2026-12-05"), text("email", "Email for questions or objections", "privacy@example.com", "privacy@example.com", "privacy@example.com"), num("notice_days", "Days of notice before adding a new vendor", 30, 0, 180), boolean("sort", "Sort by vendor name", True), sel(*FMT)])
def subprocessor_list_page_generator(p, files_in, limits):
    co, em = _req(p["company"], "your company"), _email(p["email"])
    _date(p["date"])
    raw = _req(p["vendors"], "the vendors")
    rows = []
    first = raw.strip().splitlines()[0].lower()
    if "|" not in first and "," in first and any(h in first for h in ("name", "vendor", "subprocessor")):
        for r in csv.DictReader(io.StringIO(raw.strip())):
            k = {x.lower().strip(): (v or "").strip() for x, v in r.items() if x}
            nm = k.get("name") or k.get("vendor") or k.get("subprocessor") or ""
            rows.append([nm, k.get("purpose", ""), k.get("region", "") or k.get("location", ""), k.get("data", "") or k.get("data processed", "")])
    else:
        for ln in lines_of(raw, cap=300):
            a = [x.strip() for x in ln.split("|")]
            if len(a) < 3:
                raise err("INVALID_LINE", f"Line '{ln[:40]}' needs name | purpose | region [| data].")
            rows.append(a[:4] + [""] * (4 - len(a[:4])))
    rows = [r for r in rows if r[0]]
    if not rows:
        raise err("EMPTY_INPUT", "No vendors were found.")
    if len(rows) > 300:
        raise err("TOO_MANY_LINES", "Use at most 300 vendors.")
    if p["sort"]:
        rows.sort(key=lambda r: r[0].lower())
    esc = lambda s: s.replace("|", "/").replace("\n", " ") or "-"
    tbl = "| Subprocessor | Purpose | Region | Data processed |\n| --- | --- | --- | --- |\n" + "\n".join("| " + " | ".join(esc(c) for c in r) + " |" for r in rows)
    secs = [("About this list", f"{co} uses the third-party subprocessors below to deliver its services. Each is bound by a data processing agreement with data protection duties at least as strong as ours.\n\nLast updated: {p['date'].strip()}"), ("Current subprocessors", tbl),
            ("Changes", f"We will tell customers at least {p['notice_days']} days before we add or replace a subprocessor. To object or ask a question, email {em}.")]
    doc = _render(f"{co} Subprocessors", secs, p["fmt"])
    regions = sorted({r[2] for r in rows if r[2]})
    return rep(p, {"answer": f"{len(rows)} subprocessor(s) in {len(regions)} region(s)", "document": doc, "vendorCount": len(rows), "regions": ", ".join(regions), "disclaimer": DISC}, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "wcag-accessibility-statement-generator", "draft", "WCAG Accessibility Statement Generator", "ឧបករណ៍បង្កើតសេចក្តីថ្លែងការណ៍ភាពងាយស្រួលប្រើ WCAG",
      "Enter your organization, WCAG version and level (A, AA, AAA), conformance status, known issues and contact to get an Accessibility Statement in HTML or Markdown.",
      "បញ្ចូលអង្គភាព កំណែ និងកម្រិត WCAG (A AA AAA) ស្ថានភាពអនុលោម បញ្ហាដែលដឹង និងទំនាក់ទំនង ដើម្បីទទួលបានសេចក្តីថ្លែងការណ៍ភាពងាយស្រួលប្រើជា HTML ឬ Markdown។",
      [text("org", "Organization", "Shadow Tools Co., Ltd.", "", "Shadow Tools Co., Ltd."), text("site", "Website", "https://example.com", "https://example.com", "https://example.com"), sel("version", "WCAG version", "2.2", [("2.1", "WCAG 2.1"), ("2.2", "WCAG 2.2")]), sel("level", "Target level", "AA", [("A", "A"), ("AA", "AA"), ("AAA", "AAA")]), sel("status", "Conformance", "partial", [("full", "Fully conforms"), ("partial", "Partially conforms"), ("none", "Does not yet conform")]),
       area("issues", "Known issues (one per line)", "Some older PDF documents are not fully accessible.\nA few images are missing text alternatives.\nLive captions are not available on webinars.", required=False), sel("method", "How you checked", "self", [("self", "Self-evaluation"), ("audit", "Independent audit"), ("both", "Both")]), text("email", "Accessibility contact email", "accessibility@example.com", "accessibility@example.com", "accessibility@example.com"), num("reply_days", "We reply within (working days)", 5, 1, 30), text("date", "Statement date (YYYY-MM-DD)", "2026-12-05", "2026-12-05", "2026-12-05"), sel(*FMT)])
def wcag_accessibility_statement_generator(p, files_in, limits):
    org, em = _req(p["org"], "the organization"), _email(p["email"])
    site = _req(p["site"], "the website")
    if not re.match(r"^https?://\S+$", site):
        raise err("INVALID_URL", "The website must start with http:// or https://.")
    _date(p["date"])
    std = f"Web Content Accessibility Guidelines (WCAG) {p['version']} level {p['level']}"
    cf = {"full": f"{site} fully conforms to {std}.", "partial": f"{site} partially conforms to {std}. Partially conforms means that some parts of the content do not yet fully meet the standard.", "none": f"{site} does not yet conform to {std}. We are working to fix this."}[p["status"]]
    issues = lines_of(p["issues"], cap=50)
    meth = {"self": "We assessed this site ourselves.", "audit": "An independent accessibility audit was carried out.", "both": "We assessed this site ourselves and with an independent audit."}[p["method"]]
    secs = [("Our commitment", f"{org} wants everyone, including people with disabilities, to be able to use {site}. We aim to meet {std}."), ("Conformance status", cf)]
    if issues:
        secs.append(("Known limitations", "\n".join("- " + i for i in issues)))
    secs += [("How we checked", f"{meth} This statement was prepared on {p['date'].strip()}."), ("Feedback", f"If you have trouble using this site, or want content in another format, email {em}. We reply within {p['reply_days']} working days."), ("Formal complaints", "If you are not happy with our reply, you can contact the national body that enforces accessibility rules in your country.")]
    doc = _render(f"Accessibility Statement for {org}", secs, p["fmt"])
    return rep(p, {"answer": f"{std}, {p['status']} conformance, {len(issues)} known issue(s)", "document": doc, "standard": std, "disclaimer": "Do not claim a level you have not tested. Many laws (such as the EU Web Accessibility Directive and the European Accessibility Act) have set contents for the statement. " + DISC}, limits)


# ------------------------------------------------------------------ 12
_AFF = {
    "affiliate": ("Affiliate links", "This post contains affiliate links. If you click a link and buy something, I may earn a commission at no extra cost to you.", "Disclosure: Some links on this page are affiliate links. That means we may earn a commission if you buy through them, at no extra cost to you. We only recommend products we believe are useful, and our opinions are our own."),
    "amazon": ("Amazon Associates", "As an Amazon Associate I earn from qualifying purchases.", "As an Amazon Associate I earn from qualifying purchases. Links to Amazon on this page are affiliate links."),
    "sponsored": ("Sponsored content", "This post is sponsored. I received payment or free products, but my views are my own.", "Sponsored content: this post was created in partnership with the brand mentioned. We were paid or given free products for it. All opinions are honest and our own."),
    "medical": ("Medical disclaimer", "This content is for information only and is not medical advice. Talk to a qualified health professional before making health decisions.", "Medical disclaimer: The information on this site is for general education only and is not a substitute for professional medical advice, diagnosis or treatment. Always seek the advice of your doctor with any questions about a medical condition. Never ignore professional advice or delay seeking it because of something you read here."),
    "financial": ("Financial disclaimer", "This is not financial advice. Do your own research or talk to a licensed adviser.", "Financial disclaimer: Content on this site is for general information only and is not financial, investment, tax or legal advice. Investing involves risk, including loss of money. Past performance does not guarantee future results. Consult a licensed professional before you act."),
    "earnings": ("Earnings disclaimer", "Results are not typical. Examples are not a promise of income.", "Earnings disclaimer: Any income or results shown are examples and not guarantees. Your results depend on your effort, skills, market and other factors. We make no promise that you will earn any money."),
    "ai": ("AI-generated content", "Parts of this content were created with the help of AI tools and reviewed by a person.", "AI disclosure: Some content on this site was drafted with AI tools. A human reviews it for accuracy, but errors can remain. Please verify important facts."),
}


@tool(CAT, "affiliate-disclosure-disclaimer-generator", "draft", "Affiliate & Disclaimer Snippet Generator", "ឧបករណ៍បង្កើតការបង្ហាញសាខា និងការបដិសេធ",
      "Pick the disclosures you need (affiliate links, Amazon Associates, sponsored, medical, financial, earnings, AI) and get a short and a long FTC-style snippet for each, with placement tips.",
      "ជ្រើសការបង្ហាញដែលអ្នកត្រូវការ (តំណសាខា Amazon Associates ឧបត្ថម្ភ វេជ្ជសាស្ត្រ ហិរញ្ញវត្ថុ ប្រាក់ចំណូល AI) ហើយទទួលបានអត្ថបទខ្លី និងវែងស្ទីល FTC សម្រាប់នីមួយៗ ជាមួយគន្លឹះដាក់។",
      [boolean("affiliate", "Affiliate links", True), boolean("amazon", "Amazon Associates", False), boolean("sponsored", "Sponsored content", False), boolean("medical", "Medical disclaimer", False), boolean("financial", "Financial disclaimer", False), boolean("earnings", "Earnings disclaimer", False), boolean("ai", "AI-generated content", False), text("brand", "Your site or name (optional)", "Shadow Tools", "", "Shadow Tools"), sel("length", "Length", "both", [("short", "Short only"), ("long", "Long only"), ("both", "Both")]), sel(*FMT)])
def affiliate_disclosure_disclaimer_generator(p, files_in, limits):
    keys = [k for k in _AFF if p[k]]
    if not keys:
        raise err("EMPTY_INPUT", "Choose at least one disclosure.")
    brand = p["brand"].strip()
    secs = []
    for k in keys:
        name, sh, lg = _AFF[k]
        if brand:
            lg = lg.replace("this site", brand).replace("this page", brand)
        body = (f"Short:\n\n{sh}" if p["length"] in ("short", "both") else "") + ("\n\n" if p["length"] == "both" else "") + (f"Long:\n\n{lg}" if p["length"] in ("long", "both") else "")
        secs.append((name, body.strip()))
    secs.append(("Where to put it", "- Place the disclosure clearly and close to the link or claim, before the reader clicks. A footer link alone is not enough.\n- Use plain words such as 'ad', 'sponsored' or 'affiliate link'. Do not hide it in a hashtag pile or a hard-to-read colour.\n- Repeat it in each post, video or email where the link appears.\n- Rules differ by country. The US FTC, the UK ASA/CMA and the EU all expect clear disclosure."))
    doc = _render("Disclosure & Disclaimer Snippets", secs, p["fmt"])
    return rep(p, {"answer": f"{len(keys)} disclosure(s)", "document": doc, "types": ", ".join(_AFF[k][0] for k in keys), "disclaimer": DISC}, limits)


# ------------------------------------------------------------------ 13
_BASES = {"consent": "Consent (Art. 6(1)(a))", "contract": "Contract (Art. 6(1)(b))", "legal obligation": "Legal obligation (Art. 6(1)(c))", "legal": "Legal obligation (Art. 6(1)(c))", "vital interests": "Vital interests (Art. 6(1)(d))", "public task": "Public task (Art. 6(1)(e))", "legitimate interests": "Legitimate interests (Art. 6(1)(f))", "legitimate interest": "Legitimate interests (Art. 6(1)(f))"}


def _ret_days(s):
    m = re.match(r"^\s*(\d+(?:\.\d+)?)\s*(day|week|month|year)s?\b", s.lower())
    if not m:
        return None
    return float(m.group(1)) * {"day": 1, "week": 7, "month": 30.4375, "year": 365.25}[m.group(2)]


@tool(CAT, "data-retention-schedule-builder", "draft", "Data Retention Schedule Builder", "ឧបករណ៍បង្កើតកាលវិភាគរក្សាទុកទិន្នន័យ",
      "List data types with legal basis, retention period, purpose and disposal method to get a structured retention schedule table (Markdown, HTML or CSV) with warnings for unclear or very long periods.",
      "រាយប្រភេទទិន្នន័យជាមួយមូលដ្ឋានច្បាប់ រយៈពេលរក្សាទុក គោលបំណង និងវិធីបំផ្លាញ ដើម្បីទទួលបានតារាងកាលវិភាគរក្សាទុកមានរចនាសម្ព័ន្ធ (Markdown HTML ឬ CSV) ជាមួយការព្រមានពេលមិនច្បាស់ ឬវែងពេក។",
      [text("org", "Organization", "Shadow Tools Co., Ltd.", "", "Shadow Tools Co., Ltd."), area("rows", "Rows (data type | legal basis | retention | purpose | disposal)", "Customer account data | contract | 2 years after closing | Run the service | Secure deletion\nInvoices | legal obligation | 10 years | Tax and accounting | Shredding / deletion\nNewsletter list | consent | until unsubscribe | Marketing emails | Removed from list\nServer logs | legitimate interests | 90 days | Security | Auto-delete\nJob applications | consent | 6 months | Hiring | Secure deletion"), text("review", "Review the schedule every", "12 months", "12 months", "12 months"), text("date", "Date (YYYY-MM-DD)", "2026-12-05", "2026-12-05", "2026-12-05"), sel("output", "Result", "md", [("md", "Markdown"), ("html", "HTML"), ("csv", "Download CSV")])])
def data_retention_schedule_builder(p, files_in, limits):
    org = _req(p["org"], "the organization")
    _date(p["date"])
    rows, warn = [], []
    for ln in lines_of(p["rows"], cap=300):
        a = [x.strip() for x in ln.split("|")]
        if len(a) < 3:
            raise err("INVALID_LINE", f"Line '{ln[:40]}' needs data type | legal basis | retention [| purpose | disposal].")
        b = _BASES.get(a[1].lower())
        if not b:
            raise err("INVALID_BASIS", f"'{a[1][:25]}' is not a GDPR legal basis. Use consent, contract, legal obligation, vital interests, public task or legitimate interests.")
        d = _ret_days(a[2])
        if re.search(r"\b(indefinite|forever|unlimited|permanent|always)\b", a[2].lower()):
            warn.append(f"'{a[0]}': indefinite retention is hard to justify under GDPR storage limitation.")
        elif d is None and not re.search(r"\b(until|after|end|while|when|as long)\b", a[2].lower()):
            warn.append(f"'{a[0]}': retention '{a[2][:30]}' is not a clear period.")
        elif d and d > 3660:
            warn.append(f"'{a[0]}': over 10 years. Make sure a law requires it.")
        if len(a) < 4 or not a[3]:
            warn.append(f"'{a[0]}': add a purpose.")
        rows.append({"dataType": a[0], "legalBasis": b, "retention": a[2], "purpose": a[3] if len(a) > 3 else "", "disposal": a[4] if len(a) > 4 else ""})
    if not rows:
        raise err("EMPTY_INPUT", "Add at least one row.")
    if p["output"] == "csv":
        buf = io.StringIO()
        w = csv.writer(buf, lineterminator="\r\n")
        w.writerow(["Data type", "Legal basis", "Retention", "Purpose", "Disposal"])
        for r in rows:
            w.writerow(list(r.values()))
        return binary(p, buf.getvalue().encode("utf-8"), "retention-schedule.csv", "text/csv", limits, {"answer": f"{len(rows)} rows", "warnings": "\n".join(warn) or "(none)"})
    esc = lambda s: s.replace("|", "/") or "-"
    tbl = "| Data type | Legal basis | Retention | Purpose | Disposal |\n| --- | --- | --- | --- | --- |\n" + "\n".join("| " + " | ".join(esc(v) for v in r.values()) + " |" for r in rows)
    doc = _render(f"{org} Data Retention Schedule", [("Schedule", tbl), ("Review", f"Last updated {p['date'].strip()}. Review every {p['review'].strip() or '12 months'} and whenever processing changes. Where a legal hold or dispute applies, data may be kept longer.")], p["output"])
    return rep(p, {"answer": f"{len(rows)} data type(s), {len(warn)} warning(s)", "document": doc, "rowCount": len(rows), "warnings": "\n".join(warn) or "(none)", "disclaimer": DISC}, limits)


# ------------------------------------------------------------------ 14
_IMP = {"en": {"title": "Legal Notice", "law": {"DE": "Information according to section 5 of the Digital Services Act (DDG)", "AT": "Information according to section 5 of the E-Commerce Act (ECG)", "CH": "Legal notice", "other": "Legal notice"}, "rep": "Represented by", "contact": "Contact", "reg": "Commercial register", "vat": "VAT ID", "resp": "Responsible for content", "auth": "Supervisory authority", "email": "Email", "phone": "Phone"},
        "de": {"title": "Impressum", "law": {"DE": "Angaben gemäß § 5 DDG", "AT": "Angaben gemäß § 5 ECG", "CH": "Impressum", "other": "Impressum"}, "rep": "Vertreten durch", "contact": "Kontakt", "reg": "Handelsregister", "vat": "Umsatzsteuer-Identifikationsnummer", "resp": "Verantwortlich für den Inhalt", "auth": "Aufsichtsbehörde", "email": "E-Mail", "phone": "Telefon"}}


@tool(CAT, "website-imprint-legal-notice-generator", "draft", "Website Imprint / Impressum Generator", "ឧបករណ៍បង្កើត Imprint / Impressum គេហទំព័រ",
      "Enter company name, legal form, address, register, VAT ID and contact to get a website Imprint (Impressum) in English or German, as HTML or Markdown, for Germany, Austria, Switzerland or elsewhere.",
      "បញ្ចូលឈ្មោះក្រុមហ៊ុន ទម្រង់ច្បាប់ អាសយដ្ឋាន ចុះបញ្ជី លេខ VAT និងទំនាក់ទំនង ដើម្បីទទួលបាន Imprint (Impressum) គេហទំព័រជាអង់គ្លេស ឬអាល្លឺម៉ង់ ជា HTML ឬ Markdown។",
      [sel("country", "Country", "DE", [("DE", "Germany"), ("AT", "Austria"), ("CH", "Switzerland"), ("other", "Other")]), sel("lang", "Language", "en", [("en", "English"), ("de", "Deutsch")]), text("company", "Company name and legal form", "Example GmbH", "", "Example GmbH"), text("rep", "Represented by (managing director)", "Dara Sok", "", "Dara Sok"), area("address", "Address (street, postcode and city)", "Musterstrasse 1\n10115 Berlin\nGermany"),
       text("register", "Register court and number (optional)", "Amtsgericht Berlin-Charlottenburg, HRB 123456", "", "Amtsgericht Berlin-Charlottenburg, HRB 123456"), text("vat", "VAT ID (optional)", "DE123456789", "DE123456789", "DE123456789"), text("email", "Email", "info@example.com", "info@example.com", "info@example.com"), text("phone", "Phone (optional)", "+49 30 1234567", "", "+49 30 1234567"), text("responsible", "Person responsible for content (optional)", "Dara Sok, same address", "", "Dara Sok, same address"), text("authority", "Supervisory authority (optional)", "", "Name of the authority, if any", ""), sel(*FMT)])
def website_imprint_legal_notice_generator(p, files_in, limits):
    co, em = _req(p["company"], "the company"), _email(p["email"])
    ad = _req(p["address"], "the address")
    vat = p["vat"].strip().replace(" ", "")
    if vat and not re.fullmatch(r"DE\d{9}|ATU\d{8}|CHE-?\d{3}\.?\d{3}\.?\d{3}(MWST|TVA|IVA)?|[A-Z]{2}[A-Za-z0-9]{2,12}", vat):
        raise err("INVALID_VAT", "The VAT ID format looks wrong. Examples: DE123456789, ATU12345678.")
    if p["country"] == "DE" and vat and not vat.startswith("DE"):
        raise err("INVALID_VAT", "A German VAT ID starts with DE followed by 9 digits.")
    t = _IMP[p["lang"]]
    secs = [(t["law"][p["country"]], f"{co}\n{ad}")]
    if p["rep"].strip():
        secs.append((t["rep"], p["rep"].strip()))
    secs.append((t["contact"], f"{t['email']}: {em}" + (f"\n{t['phone']}: {p['phone'].strip()}" if p["phone"].strip() else "")))
    if p["register"].strip():
        secs.append((t["reg"], p["register"].strip()))
    if vat:
        secs.append((t["vat"], vat))
    if p["responsible"].strip():
        secs.append((t["resp"], p["responsible"].strip()))
    if p["authority"].strip():
        secs.append((t["auth"], p["authority"].strip()))
    doc = _render(t["title"], secs, p["fmt"])
    return rep(p, {"answer": f"{t['title']} for {co}, {len(secs)} section(s)", "document": doc, "sections": len(secs), "disclaimer": "Imprint rules differ by country, company type and profession (for example regulated trades and journalism). " + DISC}, limits)
