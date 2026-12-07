/* All 14 Legal & Compliance Templates (100% browser-side, port of legal_tools.py). */
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/legal-compliance-tools.json";
import { addDays, daysInMonth, iso, parseIsoDate, type Ymd } from "../shared/dates";
import { buildPdfDoc } from "../shared/pdf-doc";
import { pyRound } from "../shared/py";
import { csvRead } from "../shared/pytext";
import { FileOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";
import { APACHE_2_0, GPL_3_0 } from "./licenses";

const DISC = "This is a template draft for general information. It is not legal advice. Have a qualified lawyer review it before you publish or sign it.";
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const rPy = (x: number, nd = 0) => Number(pyRound(x, nd));
const fN = (x: number, nd: number) => rPy(x, nd).toFixed(nd);
const fmtComma2 = (x: number) => rPy(x, 2).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function reqEmail(v: unknown, label = "The email"): string {
  const s = String(v ?? "").trim();
  if (!EMAIL_RE.test(s)) throw xErr("INVALID_EMAIL", `${label} is not a valid email address.`);
  return s;
}

function reqStr(v: unknown, label: string): string {
  const s = String(v ?? "").trim();
  if (!s) throw xErr("EMPTY_INPUT", `Please fill in ${label}.`);
  return s;
}

function parseD(v: unknown, label = "The date"): Ymd {
  const d = parseIsoDate(String(v ?? "").trim());
  if (!d) throw xErr("INVALID_DATE", `${label} must look like 2026-12-05.`);
  return d;
}

const hEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function renderDoc(title: string, sections: [string, string][], fmt: string, note = DISC): string {
  if (fmt === "html") {
    const out = [`<h1>${hEsc(title)}</h1>`];
    for (const [h, body] of sections) {
      out.push(`<h2>${hEsc(h)}</h2>`);
      for (const blk of body.trim().split(/\n\s*\n/)) {
        const ls = blk.split("\n");
        if (ls.every((x) => x.startsWith("- "))) {
          out.push(`<ul>${ls.map((x) => `<li>${hEsc(x.slice(2))}</li>`).join("")}</ul>`);
        } else if (blk.startsWith("|")) {
          const rows = ls
            .filter((r) => !/^\|\s*-/.test(r))
            .map((r) => r.replace(/^\|+|\|+$/g, "").split("|").map((c) => c.trim()));
          out.push(
            `<table><thead><tr>${rows[0].map((c) => `<th>${hEsc(c)}</th>`).join("")}</tr></thead><tbody>${rows
              .slice(1)
              .map((r) => `<tr>${r.map((c) => `<td>${hEsc(c)}</td>`).join("")}</tr>`)
              .join("")}</tbody></table>`,
          );
        } else {
          out.push(`<p>${ls.map((x) => hEsc(x)).join("<br>")}</p>`);
        }
      }
    }
    out.push(`<!-- ${hEsc(note)} -->`);
    return out.join("\n");
  }
  const out = [`# ${title}`, ""];
  for (const [h, body] of sections) out.push(`## ${h}`, "", body.trim(), "");
  out.push(`<!-- ${note} -->`);
  return `${out.join("\n")}\n`;
}

function durFmt(secIn: number): string {
  const sec = rPy(secIn);
  const d = Math.floor(sec / 86400);
  const r1 = sec % 86400;
  const h = Math.floor(r1 / 3600);
  const r2 = r1 % 3600;
  const m = Math.floor(r2 / 60);
  const s = r2 % 60;
  return [
    d ? `${d}d` : "",
    h ? `${h}h` : "",
    m ? `${m}m` : "",
    s || !(d || h || m) ? `${s}s` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const sigBlock = (a: string, b: string) =>
  `${a}\n\nSignature: ______________________    Date: ______________\n\n${b}\n\nSignature: ______________________    Date: ______________`;

const SLA_LEVELS = [99.0, 99.5, 99.9, 99.95, 99.99, 99.999];
const LIC_NAMES: Record<string, string> = {
  MIT: "MIT License",
  "Apache-2.0": "Apache License 2.0",
  "GPL-3.0": "GNU GPL v3",
  "BSD-3-Clause": "BSD 3-Clause",
  ISC: "ISC License",
  Unlicense: "The Unlicense",
};

function licenseText(k: string, year: string, holder: string): string {
  if (k === "MIT") {
    return `MIT License\n\nCopyright (c) ${year} ${holder}\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n`;
  }
  if (k === "ISC") {
    return `ISC License\n\nCopyright (c) ${year} ${holder}\n\nPermission to use, copy, modify, and/or distribute this software for any\npurpose with or without fee is hereby granted, provided that the above\ncopyright notice and this permission notice appear in all copies.\n\nTHE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH\nREGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY\nAND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,\nINDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM\nLOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR\nOTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR\nPERFORMANCE OF THIS SOFTWARE.\n`;
  }
  if (k === "BSD-3-Clause") {
    return `BSD 3-Clause License\n\nCopyright (c) ${year}, ${holder}\nAll rights reserved.\n\nRedistribution and use in source and binary forms, with or without\nmodification, are permitted provided that the following conditions are met:\n\n1. Redistributions of source code must retain the above copyright notice, this\n   list of conditions and the following disclaimer.\n\n2. Redistributions in binary form must reproduce the above copyright notice,\n   this list of conditions and the following disclaimer in the documentation\n   and/or other materials provided with the distribution.\n\n3. Neither the name of the copyright holder nor the names of its\n   contributors may be used to endorse or promote products derived from\n   this software without specific prior written permission.\n\nTHIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\nAND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\nIMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE\nDISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE\nFOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL\nDAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR\nSERVICES; LOSS OF USE, DATA OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER\nCAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,\nOR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE\nOF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.\n`;
  }
  if (k === "Unlicense") {
    return `This is free and unencumbered software released into the public domain.\n\nAnyone is free to copy, modify, publish, use, compile, sell, or\ndistribute this software, either in source code form or as a compiled\nbinary, for any purpose, commercial or non-commercial, and by any\nmeans.\n\nIn jurisdictions that recognize copyright laws, the author or authors\nof this software dedicate any and all copyright interest in the\nsoftware to the public domain. We make this dedication for the benefit\nof the public at large and to the detriment of our heirs and\nsuccessors. We intend this dedication to be an overt act of\nrelinquishment in perpetuity of all present and future rights to this\nsoftware under copyright law.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,\nEXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF\nMERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.\nIN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR\nOTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,\nARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR\nOTHER DEALINGS IN THE SOFTWARE.\n\nFor more information, please refer to <https://unlicense.org>\n`;
  }
  return k === "Apache-2.0" ? APACHE_2_0 : GPL_3_0;
}

const DSR_TYPES: Record<string, [string, string]> = {
  access: ["Right of access (Article 15)", "a copy of your personal data and information about how we use it"],
  erasure: ["Right to erasure (Article 17)", "deletion of your personal data"],
  portability: ["Right to data portability (Article 20)", "your personal data in a structured, commonly used, machine-readable format"],
  rectification: ["Right to rectification (Article 16)", "correction of inaccurate personal data"],
  restriction: ["Right to restriction (Article 18)", "restriction of how we process your personal data"],
  objection: ["Right to object (Article 21)", "that we stop processing your personal data for the purposes you object to"],
};

const AFF_MAP: Record<string, [string, string, string]> = {
  affiliate: ["Affiliate links", "This post contains affiliate links. If you click a link and buy something, I may earn a commission at no extra cost to you.", "Disclosure: Some links on this page are affiliate links. That means we may earn a commission if you buy through them, at no extra cost to you. We only recommend products we believe are useful, and our opinions are our own."],
  amazon: ["Amazon Associates", "As an Amazon Associate I earn from qualifying purchases.", "As an Amazon Associate I earn from qualifying purchases. Links to Amazon on this page are affiliate links."],
  sponsored: ["Sponsored content", "This post is sponsored. I received payment or free products, but my views are my own.", "Sponsored content: this post was created in partnership with the brand mentioned. We were paid or given free products for it. All opinions are honest and our own."],
  medical: ["Medical disclaimer", "This content is for information only and is not medical advice. Talk to a qualified health professional before making health decisions.", "Medical disclaimer: The information on this site is for general education only and is not a substitute for professional medical advice, diagnosis or treatment. Always seek the advice of your doctor with any questions about a medical condition. Never ignore professional advice or delay seeking it because of something you read here."],
  financial: ["Financial disclaimer", "This is not financial advice. Do your own research or talk to a licensed adviser.", "Financial disclaimer: Content on this site is for general information only and is not financial, investment, tax or legal advice. Investing involves risk, including loss of money. Past performance does not guarantee future results. Consult a licensed professional before you act."],
  earnings: ["Earnings disclaimer", "Results are not typical. Examples are not a promise of income.", "Earnings disclaimer: Any income or results shown are examples and not guarantees. Your results depend on your effort, skills, market and other factors. We make no promise that you will earn any money."],
  ai: ["AI-generated content", "Parts of this content were created with the help of AI tools and reviewed by a person.", "AI disclosure: Some content on this site was drafted with AI tools. A human reviews it for accuracy, but errors can remain. Please verify important facts."],
};

const GDPR_BASES: Record<string, string> = {
  consent: "Consent (Art. 6(1)(a))",
  contract: "Contract (Art. 6(1)(b))",
  "legal obligation": "Legal obligation (Art. 6(1)(c))",
  legal: "Legal obligation (Art. 6(1)(c))",
  "vital interests": "Vital interests (Art. 6(1)(d))",
  "public task": "Public task (Art. 6(1)(e))",
  "legitimate interests": "Legitimate interests (Art. 6(1)(f))",
  "legitimate interest": "Legitimate interests (Art. 6(1)(f))",
};

function retDays(s: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(day|week|month|year)s?\b/.exec(s.toLowerCase());
  if (!m) return null;
  return Number(m[1]) * ({ day: 1, week: 7, month: 30.4375, year: 365.25 } as Record<string, number>)[m[2]];
}

const IMP_MAP: Record<string, { title: string; law: Record<string, string>; rep: string; contact: string; reg: string; vat: string; resp: string; auth: string; email: string; phone: string }> = {
  en: { title: "Legal Notice", law: { DE: "Information according to section 5 of the Digital Services Act (DDG)", AT: "Information according to section 5 of the E-Commerce Act (ECG)", CH: "Legal notice", other: "Legal notice" }, rep: "Represented by", contact: "Contact", reg: "Commercial register", vat: "VAT ID", resp: "Responsible for content", auth: "Supervisory authority", email: "Email", phone: "Phone" },
  de: { title: "Impressum", law: { DE: "Angaben gemäß § 5 DDG", AT: "Angaben gemäß § 5 ECG", CH: "Impressum", other: "Impressum" }, rep: "Vertreten durch", contact: "Kontakt", reg: "Handelsregister", vat: "Umsatzsteuer-Identifikationsnummer", resp: "Verantwortlich für den Inhalt", auth: "Aufsichtsbehörde", email: "E-Mail", phone: "Telefon" },
};

export const LEGAL_ENGINES = xkitEngine(catalog, {
  "privacy-policy-generator": (p) => {
    const name = reqStr(p.name, "the name");
    const co = reqStr(p.company, "the company");
    const em = reqEmail(p.email, "The privacy email");
    parseD(p.date);
    const gd = p.law === "gdpr" || p.law === "both";
    const cc = p.law === "ccpa" || p.law === "both";
    const what = ["- Information you give us, such as your name and email address when you contact us."];
    if (p.accounts) what.push("- Account details such as username, email and password (stored in hashed form).");
    if (p.payments) what.push("- Payment details are handled by our payment provider. We do not store full card numbers.");
    if (p.analytics || p.cookies) what.push("- Technical data such as IP address, browser, device, pages visited and time spent.");
    const secs: [string, string][] = [
      ["Who we are", `${co} ("we", "us") runs ${name} at ${String(p.url).trim()}. This policy explains what personal data we collect through our ${p.kind !== "both" ? p.kind : "website and app"}, why, and what choices you have. Contact us at ${em}.`],
      ["Information we collect", what.join("\n")],
    ];
    const use = [`- To run and improve ${name}.`, "- To answer your questions and give support."];
    if (p.newsletter) use.push("- To send updates and newsletters. You can unsubscribe at any time.");
    if (p.payments) use.push("- To process payments and prevent fraud.");
    if (p.ads) use.push("- To show ads. Ad partners may use cookies to show ads that match your interests.");
    use.push("- To keep our service secure and meet legal duties.");
    secs.push(["How we use your information", use.join("\n")]);
    if (gd) {
      const lb = ["- Contract: to give you the service you asked for.", "- Legitimate interests: to secure and improve our service.", "- Legal obligation: where the law requires us to keep records."];
      if (p.analytics || p.cookies || p.newsletter) lb.push("- Consent: for non-essential cookies and marketing emails. You can withdraw consent at any time.");
      secs.push(["Legal bases (GDPR)", lb.join("\n")]);
    }
    if (p.cookies || p.analytics) {
      secs.push(["Cookies and analytics", `We use cookies${p.analytics ? " and an analytics service" : ""} to make the site work and to understand how it is used. You can control cookies in your browser settings${gd ? " and through our cookie banner." : "."}`]);
    }
    if (p.share) {
      secs.push(["Who we share data with", `We share data only with service providers that help us run ${name} (for example hosting, email delivery${p.payments ? ", payments" : ""}${p.analytics ? ", analytics" : ""}) under contracts that protect your data. We do not sell your personal data${!cc ? "." : ", and we do not share it for cross-context behavioural advertising unless you opt in."}`]);
    }
    if (p.transfers) {
      secs.push(["International transfers", `Your data may be processed in countries other than your own.${gd ? " Where required, we use safeguards such as Standard Contractual Clauses." : ""}`]);
    }
    secs.push(["How long we keep data", `We keep personal data only as long as needed for the purposes above. After you close your account we delete or anonymize it within ${p.retention_days} days, unless the law requires us to keep it longer.`]);
    const rights: string[] = [];
    if (gd) rights.push("- Access, correct or delete your personal data.", "- Restrict or object to processing.", "- Receive your data in a portable format.", "- Withdraw consent at any time.", "- Complain to your local data protection authority.");
    if (cc) rights.push("- Know what personal information we collect, use and disclose (CCPA/CPRA).", "- Delete or correct your personal information.", "- Opt out of the sale or sharing of personal information.", "- Not be treated unfairly for using these rights.");
    if (!rights.length) rights.push("- Ask what data we hold about you.", "- Ask us to correct or delete it.");
    secs.push(["Your rights", `${rights.join("\n")}\n\nTo use a right, email ${em}. We will reply within 30 days${cc ? " (45 days under CCPA)." : "."}`]);
    secs.push(["Security", "We use reasonable technical and organizational measures such as encryption in transit and access controls. No system is completely secure."]);
    secs.push([
      "Children",
      !p.children
        ? `${name} is not directed to children under 13 and we do not knowingly collect their data. If you think a child gave us data, contact us and we will delete it.`
        : `${name} may be used by children under 13. We collect only what is needed and ask for a parent's or guardian's consent where the law requires it. Parents can contact us at ${em} to review or delete a child's data.`,
    ]);
    secs.push(["Changes to this policy", `We may update this policy. The effective date is shown below, and we will tell you about important changes.\n\nEffective date: ${String(p.date).trim()}`]);
    secs.push(["Contact us", `${co}\nEmail: ${em}`]);
    const doc = renderDoc(`Privacy Policy for ${name}`, secs, p.fmt);
    const words = wordCount(doc);
    return { answer: `Privacy Policy draft, ${secs.length} sections, ${words} words`, document: doc, sections: secs.length, words, disclaimer: DISC };
  },

  "terms-of-service-generator": (p) => {
    const n = reqStr(p.name, "the service name");
    const co = reqStr(p.company, "the company");
    const em = reqEmail(p.email);
    const jur = reqStr(p.jurisdiction, "the governing law");
    parseD(p.date);
    const rules = linesOf(p.rules, 30);
    const rList = rules.length ? rules : ["Use the service lawfully and respectfully."];
    const secs: [string, string][] = [
      ["Acceptance", `By using ${n} you agree to these terms. If you do not agree, do not use the service. ${co} ("we") provides ${n}.`],
      ["Who can use the service", `You must be at least ${p.min_age} years old and able to form a binding contract.`],
    ];
    let bill: string;
    if (p.billing !== "free") {
      const rf = p.refund_days
        ? `You can ask for a refund within ${p.refund_days} days of payment by emailing ${em}.`
        : "All payments are final and non-refundable, except where the law requires otherwise.";
      bill = (p.billing === "subscription" ? "Paid plans renew automatically until you cancel. You can cancel at any time and keep access until the end of the paid period. " : "You pay once for the product you buy. ") + rf + " Prices may change with notice.";
    } else {
      bill = `${n} is free to use. We may introduce paid features later and will tell you first.`;
    }
    secs.push(["Accounts", "You are responsible for your account and for keeping your password safe. Tell us at once if you think someone else used it."]);
    secs.push(["Fees and refunds", bill]);
    secs.push(["Acceptable use", `You agree to follow these rules:\n\n${rList.map((r) => `- ${r}`).join("\n")}`]);
    secs.push(["Our content and your content", `We own ${n} and its software, design and brand. You may use the service as allowed here.${p.user_content ? " You keep ownership of content you upload, and you give us a limited licence to host and show it only to run the service. You promise you have the right to share it." : ""}`]);
    secs.push(["Ending the service", `You can stop using ${n} at any time. We may suspend or end accounts that break these terms${p.notice_days ? `, normally with ${p.notice_days} days' notice unless the breach is serious.` : "."}`]);
    secs.push(["No warranty", `${n} is provided "as is" and "as available". We do not promise it will be error-free or always available.`]);
    secs.push(["Limit of liability", "To the extent the law allows, we are not liable for indirect or consequential losses, and our total liability is limited to the amount you paid us in the 12 months before the claim (or the minimum the law requires)."]);
    secs.push(["Governing law", `These terms are governed by the laws of ${jur}. Disputes go to the courts of ${jur}, unless your local consumer law says otherwise.`]);
    secs.push(["Changes", `We may update these terms. If a change is important we will tell you. Using ${n} after a change means you accept it.\n\nEffective date: ${String(p.date).trim()}`]);
    secs.push(["Contact", `${co}\nEmail: ${em}`]);
    const doc = renderDoc(`Terms of Service for ${n}`, secs, p.fmt);
    const words = wordCount(doc);
    return { answer: `Terms of Service draft, ${secs.length} sections, ${words} words`, document: doc, sections: secs.length, words, disclaimer: DISC };
  },

  "cookie-policy-consent-config-generator": (p) => {
    const site = reqStr(p.site, "the site name");
    const em = reqEmail(p.email);
    parseD(p.date);
    const cats: Record<string, string> = { necessary: "Strictly necessary", functional: "Functional", analytics: "Analytics", marketing: "Marketing" };
    const rows: Record<string, string>[] = [];
    for (const ln of linesOf(p.cookies, 300)) {
      const a = ln.split("|").map((x) => x.trim());
      if (a.length < 4 || !(a[1].toLowerCase() in cats)) {
        throw xErr("INVALID_COOKIE", `Line '${ln.slice(0, 40)}' needs name | category (necessary, functional, analytics, marketing) | purpose | duration [| provider].`);
      }
      rows.push({ name: a[0], category: a[1].toLowerCase(), purpose: a[2], duration: a[3], provider: a.length > 4 ? a[4] : "" });
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "Add at least one cookie.");
    const used = Object.keys(cats).filter((c) => rows.some((r) => r.category === c));
    const tblFor = (c: string) =>
      `${p.fmt === "md" ? `### ${cats[c]}` : cats[c]}\n\n| Name | Purpose | Duration | Provider |\n| --- | --- | --- | --- |\n${rows
        .filter((r) => r.category === c)
        .map((r) => `| ${r.name} | ${r.purpose} | ${r.duration} | ${r.provider || "-"} |`)
        .join("\n")}`;
    const secs: [string, string][] = [
      ["What are cookies", `Cookies are small text files that ${site} stores on your device. They help the site work, remember your choices and measure how it is used.`],
      ["Cookies we use", used.map(tblFor).join("\n\n")],
      ["Your choices", `${p.mode === "opt_in" ? "Non-essential cookies are only set after you accept them in our cookie banner. " : "You can refuse non-essential cookies in our cookie banner at any time. "}You can also block or delete cookies in your browser settings, but some parts of the site may stop working. We ask for your choice again after ${p.consent_months} months.`],
      ["Contact", `Questions about cookies: ${em}\n\nEffective date: ${String(p.date).trim()}`],
    ];
    const doc = renderDoc(`Cookie Policy for ${site}`, secs, p.fmt);
    const cfg = {
      version: 1,
      mode: p.mode,
      consentDurationMonths: p.consent_months,
      banner: {
        title: "We use cookies",
        text: `${site} uses cookies to run the site${used.includes("marketing") ? ", measure usage and show relevant ads." : " and measure usage."}`,
        acceptAll: "Accept all",
        rejectAll: "Reject non-essential",
        customize: "Choose",
        policyLink: "/cookie-policy",
      },
      categories: Object.fromEntries(
        used.map((c) => [
          c,
          {
            label: cats[c],
            required: c === "necessary",
            defaultEnabled: c === "necessary" || p.mode === "opt_out",
            cookies: rows.filter((r) => r.category === c).map((r) => r.name),
          },
        ]),
      ),
    };
    return {
      answer: `${rows.length} cookie(s) in ${used.length} categor${used.length === 1 ? "y" : "ies"}`,
      cookiePolicy: doc,
      consentConfig: JSON.stringify(cfg, null, 2),
      cookieCount: rows.length,
      categories: used.join(", "),
      disclaimer: DISC,
    };
  },

  "nda-agreement-pdf-generator": async (p) => {
    const d = reqStr(p.disclosing, "the disclosing party");
    const r = reqStr(p.receiving, "the receiving party");
    const eff = parseD(p.date, "The effective date");
    const purpose = reqStr(p.purpose, "the purpose");
    const jur = reqStr(p.jurisdiction, "the governing law");
    const mutual = p.kind === "mutual";
    const [A, B] = mutual ? ["Party A", "Party B"] : ["Disclosing Party", "Receiving Party"];
    const end: Ymd = { y: eff.y + p.term_years, m: eff.m, d: eff.m === 2 ? Math.min(eff.d, 28) : eff.d };
    const secs: [string, string][] = [
      ["Parties", `This ${mutual ? "Mutual " : ""}Non-Disclosure Agreement is made on ${iso(eff)} between:\n\n${A}: ${d}\n${B}: ${r}`],
      ["1. Purpose", `The parties wish to share confidential information for this purpose: ${purpose} (the "Purpose").`],
      ["2. Confidential Information", `Confidential Information means non-public information shared ${mutual ? "by either party" : "by the Disclosing Party"} in any form, that is marked confidential or that a reasonable person would understand to be confidential, including business plans, source code, designs, customer data and financial information.`],
      ["3. Duties", `The ${mutual ? "receiving party" : "Receiving Party"} will (a) keep Confidential Information secret and protect it with at least reasonable care, (b) use it only for the Purpose, and (c) share it only with people who need to know and are bound by similar duties.`],
      ["4. Exceptions", "These duties do not apply to information that is or becomes public without a breach, was already known, was received lawfully from a third party, was developed independently, or must be disclosed by law (with prompt notice where lawful)."],
      ["5. Return or destruction", "On request or when this agreement ends, each receiving party will return or destroy Confidential Information and confirm this in writing."],
      ["6. Term", `This agreement runs for ${p.term_years} year(s) from the effective date, to ${iso(end)}. Duties for Confidential Information continue for ${p.survive_years} more year(s) after it ends${p.survive_years ? ", and for trade secrets as long as they stay secret." : "."}`],
      ["7. No licence", "Nothing here gives either party any right to the other's intellectual property. All information stays the property of its owner."],
      ["8. Remedies", "Unauthorized use or disclosure may cause harm that money cannot fix, so the affected party may seek an injunction in addition to other remedies."],
      ["9. General", `This agreement is the whole agreement on this subject, can be changed only in writing signed by both parties, and is governed by the laws of ${jur}.`],
      ["Signatures", sigBlock(`${A}: ${d.split(",")[0]}`, `${B}: ${r.split(",")[0]}`)],
    ];
    if (p.output === "text") {
      return {
        answer: `${mutual ? "Mutual" : "One-way"} NDA, ${secs.length} parts`,
        text: secs.map(([h, b]) => `${h}\n${b}`).join("\n\n"),
        endDate: iso(end),
        disclaimer: DISC,
      };
    }
    const pdf = await buildPdfDoc({
      title: "Non-Disclosure Agreement",
      meta: [["Date", iso(eff)], ["Type", mutual ? "Mutual" : "One-way"]],
      sections: secs,
      footer: "NDA draft - not legal advice - ShadowTools",
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "nda-agreement.pdf", {
      answer: `${mutual ? "Mutual" : "One-way"} NDA PDF, ends ${iso(end)}`,
      disclaimer: DISC,
    });
  },

  "freelance-service-contract-pdf": async (p) => {
    const cl = reqStr(p.client, "the client");
    const co = reqStr(p.contractor, "the contractor");
    const sc = reqStr(p.scope, "the scope");
    const dt = parseD(p.date);
    const jur = reqStr(p.jurisdiction, "the governing law");
    const cur = reqStr(p.currency, "the currency");
    const ms: string[][] = [];
    let total = 0.0;
    for (const ln of linesOf(p.milestones, 30)) {
      const a = ln.split("|").map((x) => x.trim());
      if (a.length < 3) throw xErr("INVALID_LINE", `Line '${ln.slice(0, 40)}' needs name | amount | due date.`);
      const amtStr = a[1].replace(/,/g, "");
      const amt = amtStr === "" ? NaN : Number(amtStr);
      if (Number.isNaN(amt)) throw xErr("INVALID_NUMBER", `Amount '${a[1].slice(0, 15)}' is not a number.`);
      if (amt < 0) throw xErr("INVALID_NUMBER", "Amounts cannot be negative.");
      parseD(a[2], `The due date for ${a[0].slice(0, 20)}`);
      total += amt;
      ms.push([a[0], a[2], fmtComma2(amt)]);
    }
    if (!ms.length) throw xErr("EMPTY_INPUT", "Add at least one milestone.");
    const ipt = ({
      client: "All deliverables created for this project become the property of the Client once the Client has paid in full. Until then the Contractor keeps ownership and the Client has a licence to review them.",
      contractor: "The Contractor owns the deliverables and grants the Client a non-exclusive, perpetual licence to use them for the Client's business.",
      shared: "The Client owns the final deliverables once paid in full. The Contractor keeps ownership of pre-existing tools, templates and know-how and grants the Client a licence to use any of them included in the deliverables.",
    } as Record<string, string>)[p.ip];
    const secs: [string, string][] = [
      ["Parties", `Client: ${cl}\nContractor: ${co}\nDate: ${iso(dt)}`],
      ["1. Services", `The Contractor will provide the following services: ${sc}`],
      ["2. Payment", `The Client will pay ${cur} ${fmtComma2(total)} in total, in the milestones in the table below. Each invoice is due within ${p.pay_days} days.${p.late_pct ? ` Late payments add a fee of ${p.late_pct}% per month.` : ""}`],
      ["3. Revisions", `The fee includes ${p.revisions} round(s) of revisions. More revisions are charged at a rate to be agreed in writing.`],
      ["4. Intellectual property", ipt],
      ["5. Confidentiality", "Each party will keep the other's non-public information confidential and use it only for this project."],
      ["6. Independent contractor", "The Contractor is an independent contractor, not an employee. The Contractor is responsible for their own taxes, tools and working hours."],
      ["7. Ending the contract", `Either party may end this contract with ${p.notice_days} days' written notice. The Client pays for work completed up to the end date.`],
      ["8. Liability", "Each party's liability is limited to the fees paid under this contract, except where the law does not allow a limit."],
      ["9. Governing law", `This contract is governed by the laws of ${jur}. It is the whole agreement and can be changed only in writing signed by both parties.`],
      ["Signatures", sigBlock(`Client: ${cl.split(",")[0]}`, `Contractor: ${co.split(",")[0]}`)],
    ];
    if (p.output === "text") {
      return {
        answer: `Contract with ${ms.length} milestone(s), total ${cur} ${fmtComma2(total)}`,
        total: rPy(total, 2),
        milestones: ms.map(([name, due, amount]) => ({ name, due, amount })),
        text: secs.map(([h, b]) => `${h}\n${b}`).join("\n\n"),
        disclaimer: DISC,
      };
    }
    const pdf = await buildPdfDoc({
      title: "Service Agreement",
      meta: [["Date", iso(dt)], ["Total", `${cur} ${fmtComma2(total)}`]],
      columns: ["Milestone", "Due", `Amount (${cur})`],
      rows: ms,
      colWidths: [0.5, 0.25, 0.25],
      sections: secs,
      footer: "Service agreement draft - not legal advice - ShadowTools",
    });
    return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "service-agreement.pdf", {
      answer: `Service agreement PDF, total ${cur} ${fmtComma2(total)}`,
      disclaimer: DISC,
    });
  },

  "dmca-takedown-notice-generator": (p) => {
    const ow = reqStr(p.owner, "the owner");
    const ad = reqStr(p.address, "the address");
    const em = reqEmail(p.email);
    const rc = reqStr(p.recipient, "the recipient");
    const wk = reqStr(p.work, "the work");
    const sg = reqStr(p.signature, "the signature");
    const dt = parseD(p.date);
    const urls = linesOf(p.urls, 100);
    if (!urls.length) throw xErr("EMPTY_INPUT", "Add at least one infringing URL.");
    const origUrl = String(p.original_url).trim();
    for (const u of [...urls, ...(origUrl ? [origUrl] : [])]) {
      if (!/^https?:\/\/\S+$/.test(u)) throw xErr("INVALID_URL", `'${u.slice(0, 40)}' must be a full web address starting with http:// or https://.`);
    }
    const phone = String(p.phone).trim();
    const letter = `To: ${rc}
Date: ${iso(dt)}
Subject: DMCA Notice of Claimed Infringement

Dear Sir or Madam,

I am writing under the Digital Millennium Copyright Act, 17 U.S.C. 512(c)(3), to notify you of material on your service that infringes copyright.

1. Copyrighted work
${wk}${origUrl ? `\nOriginal location: ${origUrl}` : ""}

2. Infringing material (please remove or disable access to):
${urls.map((u) => `- ${u}`).join("\n")}

3. Contact information of the complaining party
${ow}
${ad}
Email: ${em}${phone ? `\nPhone: ${phone}` : ""}

4. Good-faith statement
I have a good faith belief that use of the material in the manner complained of is not authorized by the copyright owner, its agent, or the law.

5. Accuracy and authority statement
The information in this notice is accurate, and under penalty of perjury, I am the owner of an exclusive right that is allegedly infringed, or I am authorized to act on behalf of the owner.

Please act expeditiously to remove or disable access to the material.

Sincerely,
/${sg}/
${ow}`;
    return {
      answer: `DMCA notice for ${urls.length} URL(s)`,
      notice: letter,
      urlCount: urls.length,
      checklist: "All 6 elements included: work identified, material and location, contact details, good-faith statement, accuracy and authority under penalty of perjury, signature.",
      warning: "A false DMCA claim can lead to liability (17 U.S.C. 512(f)). Send only if you are sure. Some hosts have their own online form.",
      disclaimer: DISC,
    };
  },

  "sla-uptime-downtime-calculator": (p) => {
    const allowed = (pct: number) => {
      const f = 1 - pct / 100;
      return {
        day: f * 86400,
        week: f * 7 * 86400,
        month: f * p.month_days * 86400,
        quarter: f * 91.25 * 86400,
        year: f * 365 * 86400,
      };
    };
    const a = allowed(p.sla);
    const table = SLA_LEVELS.map((v) => {
      const av = allowed(v);
      return {
        uptime: `${v}%`,
        perDay: durFmt(av.day),
        perWeek: durFmt(av.week),
        perMonth: durFmt(av.month),
        perYear: durFmt(av.year),
      };
    });
    const d: Record<string, unknown> = {
      answer: `${p.sla}% allows ${durFmt(a.month)} downtime per month (${durFmt(a.year)} per year)`,
      promisedUptime: p.sla,
      downtimePerDay: durFmt(a.day),
      downtimePerWeek: durFmt(a.week),
      downtimePerMonth: durFmt(a.month),
      downtimePerQuarter: durFmt(a.quarter),
      downtimePerYear: durFmt(a.year),
      secondsPerMonth: rPy(a.month, 1),
      commonLevels: table,
    };
    if (p.actual > 0) {
      const used = (1 - p.actual / 100) * p.month_days * 86400;
      d.actualDowntime = durFmt(used);
      d.slaMet = p.actual >= p.sla ? "yes" : "no";
      d.overBudgetBy = durFmt(Math.max(0, used - a.month));
      const tiers: [number, number][] = [];
      for (const ln of linesOf(p.tiers, 20)) {
        const x = ln.split("|").map((y) => y.trim());
        if (x.length < 2) throw xErr("INVALID_LINE", `Tier '${ln.slice(0, 30)}' needs uptime | credit %.`);
        const n0 = Number(x[0]);
        const n1 = Number(x[1].replace(/%+$/, ""));
        if (x[0] === "" || Number.isNaN(n0) || Number.isNaN(n1)) {
          throw xErr("INVALID_NUMBER", `Tier '${ln.slice(0, 30)}' has a number that cannot be read.`);
        }
        tiers.push([n0, n1]);
      }
      tiers.sort((u, v) => v[0] - u[0]);
      const credit = tiers.find(([m]) => p.actual >= m)?.[1] ?? 0.0;
      d.creditPercent = credit;
      d.creditValue = rPy((p.monthly_fee * credit) / 100, 2);
    }
    return d;
  },

  "open-source-license-file-generator": (p) => {
    const k = p.license;
    const yr = String(p.year).trim();
    const hd = reqStr(p.holder, "the copyright holder");
    if (!/^\d{4}(\s*-\s*\d{4})?$/.test(yr)) throw xErr("INVALID_YEAR", "The year must look like 2026 or 2024-2026.");
    const body = licenseText(k, yr, hd);
    const hdr = ({
      MIT: `// Copyright (c) ${yr} ${hd}\n// SPDX-License-Identifier: MIT`,
      "Apache-2.0": `// Copyright ${yr} ${hd}\n// Licensed under the Apache License, Version 2.0 (the "License");\n// you may not use this file except in compliance with the License.\n// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0\n// SPDX-License-Identifier: Apache-2.0`,
      "GPL-3.0": `// Copyright (C) ${yr} ${hd}\n// This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.\n// SPDX-License-Identifier: GPL-3.0-or-later`,
      "BSD-3-Clause": `// Copyright (c) ${yr}, ${hd}\n// SPDX-License-Identifier: BSD-3-Clause`,
      ISC: `// Copyright (c) ${yr} ${hd}\n// SPDX-License-Identifier: ISC`,
      Unlicense: "// This is free and unencumbered software released into the public domain.\n// SPDX-License-Identifier: Unlicense",
    } as Record<string, string>)[k];
    if (p.output === "file") {
      return new FileOut(new Blob([body], { type: "text/plain" }), "LICENSE", { answer: `${LIC_NAMES[k]} LICENSE (${body.length} characters)` });
    }
    return {
      answer: `${LIC_NAMES[k]} for ${hd} (${yr}), ${body.length} characters`,
      spdx: k,
      license: body,
      sourceFileHeader: hdr,
      readmeLine: `Licensed under the ${LIC_NAMES[k]} (SPDX: ${k}). See the LICENSE file.`,
      disclaimer: "Choose a licence with care. It is hard to change once others use your code. This is not legal advice.",
    };
  },

  "gdpr-dsr-response-template-generator": (p) => {
    const ct = reqStr(p.controller, "your organization");
    const sb = reqStr(p.subject, "the requester");
    const em = reqEmail(p.email);
    const snd = reqStr(p.sender, "the signer");
    const rc = parseD(p.received, "The received date");
    const [title, what] = DSR_TYPES[p.kind];
    const due = addDays(rc, 30);
    const m = (rc.m % 12) + 1;
    const y = rc.y + (rc.m === 12 ? 1 : 0);
    const cal: Ymd = { y, m, d: Math.min(rc.d, daysInMonth(y, m)) };
    const mm = rc.m + 3;
    const ey = rc.y + Math.floor((mm - 1) / 12);
    const em_ = ((mm - 1) % 12) + 1;
    const ext: Ymd = { y: ey, m: em_, d: Math.min(rc.d, daysInMonth(ey, em_)) };
    const det = String(p.details).trim();
    let body: string;
    if (p.outcome === "fulfil") {
      body = det ? `We have handled your request for ${what}.\n\n${det}` : `We are handling your request for ${what} and will complete it by the date below.`;
    } else if (p.outcome === "need_id") {
      body = `Before we can act on your request for ${what}, we need to confirm your identity so that we do not give your data to the wrong person. Please reply with the information requested below.\n\n${det || "Please send a copy of a government-issued ID with all but your name and photo hidden, or confirm details we can match with your account."}\n\nThe response period starts when we have the information needed to identify you.`;
    } else {
      body = `We cannot fully act on your request for ${what} for the following reason:\n\n${det || "[state the specific reason, for example a legal duty to keep the data, or the rights of others]"}\n\nYou have the right to complain to your local data protection authority and to seek a judicial remedy.`;
    }
    const letter = `Subject: Your ${title} request

Dear ${sb},

Thank you for your request of ${iso(rc)} to ${ct}. ${body}

We will respond fully within 30 days of receiving your request, that is by ${iso(due)}.${p.complex ? ` Because your request is complex, we may extend this by up to two further months (to about ${iso(ext)}); if we do, we will tell you within the first month and explain why.` : ""}

If you have questions, contact us at ${em}.

Kind regards,
${snd}
${ct}`;
    return {
      answer: `${title}: respond by ${iso(due)}${p.complex ? ` (extendable to ${iso(ext)})` : ""}`,
      letter,
      requestRight: title,
      receivedOn: iso(rc),
      respondBy30Days: iso(due),
      oneCalendarMonth: iso(cal),
      maxExtendedDeadline: iso(ext),
      daysLeftFromReceived: 30,
      note: "GDPR Art. 12(3) says 'without undue delay and in any event within one month'. This tool uses 30 days as the safe date and shows the calendar-month date too. Keep a record of the request and your answer.",
      disclaimer: DISC,
    };
  },

  "subprocessor-list-page-generator": (p) => {
    const co = reqStr(p.company, "your company");
    const em = reqEmail(p.email);
    parseD(p.date);
    const raw = reqStr(p.vendors, "the vendors");
    let rows: string[][] = [];
    const first = raw.split(/\r?\n/)[0].toLowerCase();
    if (!first.includes("|") && first.includes(",") && ["name", "vendor", "subprocessor"].some((h) => first.includes(h))) {
      const parsed = csvRead(raw, ",");
      if (parsed.length > 1) {
        const hdrs = parsed[0].map((h) => h.toLowerCase().trim());
        rows = parsed.slice(1).map((r) => {
          const k: Record<string, string> = {};
          hdrs.forEach((h, i) => {
            if (h) k[h] = (r[i] ?? "").trim();
          });
          const nm = k.name || k.vendor || k.subprocessor || "";
          return [nm, k.purpose ?? "", k.region || k.location || "", k.data || k["data processed"] || ""];
        });
      }
    } else {
      for (const ln of linesOf(raw, 300)) {
        const a = ln.split("|").map((x) => x.trim());
        if (a.length < 3) throw xErr("INVALID_LINE", `Line '${ln.slice(0, 40)}' needs name | purpose | region [| data].`);
        rows.push([a[0] ?? "", a[1] ?? "", a[2] ?? "", a[3] ?? ""]);
      }
    }
    rows = rows.filter((r) => Boolean(r[0]));
    if (!rows.length) throw xErr("EMPTY_INPUT", "No vendors were found.");
    if (rows.length > 300) throw xErr("TOO_MANY_LINES", "Use at most 300 vendors.");
    if (p.sort) rows.sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()));
    const esc = (s: string) => s.replace(/\|/g, "/").replace(/\n/g, " ") || "-";
    const tbl = `| Subprocessor | Purpose | Region | Data processed |\n| --- | --- | --- | --- |\n${rows.map((r) => `| ${r.map(esc).join(" | ")} |`).join("\n")}`;
    const secs: [string, string][] = [
      ["About this list", `${co} uses the third-party subprocessors below to deliver its services. Each is bound by a data processing agreement with data protection duties at least as strong as ours.\n\nLast updated: ${String(p.date).trim()}`],
      ["Current subprocessors", tbl],
      ["Changes", `We will tell customers at least ${p.notice_days} days before we add or replace a subprocessor. To object or ask a question, email ${em}.`],
    ];
    const doc = renderDoc(`${co} Subprocessors`, secs, p.fmt);
    const regions = Array.from(new Set(rows.map((r) => r[2]).filter(Boolean))).sort();
    return {
      answer: `${rows.length} subprocessor(s) in ${regions.length} region(s)`,
      document: doc,
      vendorCount: rows.length,
      regions: regions.join(", "),
      disclaimer: DISC,
    };
  },

  "wcag-accessibility-statement-generator": (p) => {
    const org = reqStr(p.org, "the organization");
    const em = reqEmail(p.email);
    const site = reqStr(p.site, "the website");
    if (!/^https?:\/\/\S+$/.test(site)) throw xErr("INVALID_URL", "The website must start with http:// or https://.");
    parseD(p.date);
    const std = `Web Content Accessibility Guidelines (WCAG) ${p.version} level ${p.level}`;
    const cf = ({
      full: `${site} fully conforms to ${std}.`,
      partial: `${site} partially conforms to ${std}. Partially conforms means that some parts of the content do not yet fully meet the standard.`,
      none: `${site} does not yet conform to ${std}. We are working to fix this.`,
    } as Record<string, string>)[p.status];
    const issues = linesOf(p.issues, 50);
    const meth = ({
      self: "We assessed this site ourselves.",
      audit: "An independent accessibility audit was carried out.",
      both: "We assessed this site ourselves and with an independent audit.",
    } as Record<string, string>)[p.method];
    const secs: [string, string][] = [
      ["Our commitment", `${org} wants everyone, including people with disabilities, to be able to use ${site}. We aim to meet ${std}.`],
      ["Conformance status", cf],
    ];
    if (issues.length) secs.push(["Known limitations", issues.map((i) => `- ${i}`).join("\n")]);
    secs.push(["How we checked", `${meth} This statement was prepared on ${String(p.date).trim()}.`]);
    secs.push(["Feedback", `If you have trouble using this site, or want content in another format, email ${em}. We reply within ${p.reply_days} working days.`]);
    secs.push(["Formal complaints", "If you are not happy with our reply, you can contact the national body that enforces accessibility rules in your country."]);
    const doc = renderDoc(`Accessibility Statement for ${org}`, secs, p.fmt);
    return {
      answer: `${std}, ${p.status} conformance, ${issues.length} known issue(s)`,
      document: doc,
      standard: std,
      disclaimer: `Do not claim a level you have not tested. Many laws (such as the EU Web Accessibility Directive and the European Accessibility Act) have set contents for the statement. ${DISC}`,
    };
  },

  "affiliate-disclosure-disclaimer-generator": (p) => {
    const keys = Object.keys(AFF_MAP).filter((k) => Boolean(p[k]));
    if (!keys.length) throw xErr("EMPTY_INPUT", "Choose at least one disclosure.");
    const brand = String(p.brand).trim();
    const secs: [string, string][] = [];
    for (const k of keys) {
      const [name, sh] = AFF_MAP[k];
      let lg = AFF_MAP[k][2];
      if (brand) lg = lg.replace(/this site/g, brand).replace(/this page/g, brand);
      const body =
        (p.length === "short" || p.length === "both" ? `Short:\n\n${sh}` : "") +
        (p.length === "both" ? "\n\n" : "") +
        (p.length === "long" || p.length === "both" ? `Long:\n\n${lg}` : "");
      secs.push([name, body.trim()]);
    }
    secs.push([
      "Where to put it",
      "- Place the disclosure clearly and close to the link or claim, before the reader clicks. A footer link alone is not enough.\n- Use plain words such as 'ad', 'sponsored' or 'affiliate link'. Do not hide it in a hashtag pile or a hard-to-read colour.\n- Repeat it in each post, video or email where the link appears.\n- Rules differ by country. The US FTC, the UK ASA/CMA and the EU all expect clear disclosure.",
    ]);
    const doc = renderDoc("Disclosure & Disclaimer Snippets", secs, p.fmt);
    return {
      answer: `${keys.length} disclosure(s)`,
      document: doc,
      types: keys.map((k) => AFF_MAP[k][0]).join(", "),
      disclaimer: DISC,
    };
  },

  "data-retention-schedule-builder": (p) => {
    const org = reqStr(p.org, "the organization");
    parseD(p.date);
    const rows: Record<string, string>[] = [];
    const warn: string[] = [];
    for (const ln of linesOf(p.rows, 300)) {
      const a = ln.split("|").map((x) => x.trim());
      if (a.length < 3) throw xErr("INVALID_LINE", `Line '${ln.slice(0, 40)}' needs data type | legal basis | retention [| purpose | disposal].`);
      const b = GDPR_BASES[a[1].toLowerCase()];
      if (!b) {
        throw xErr("INVALID_BASIS", `'${a[1].slice(0, 25)}' is not a GDPR legal basis. Use consent, contract, legal obligation, vital interests, public task or legitimate interests.`);
      }
      const d = retDays(a[2]);
      if (/\b(indefinite|forever|unlimited|permanent|always)\b/.test(a[2].toLowerCase())) {
        warn.push(`'${a[0]}': indefinite retention is hard to justify under GDPR storage limitation.`);
      } else if (d === null && !/\b(until|after|end|while|when|as long)\b/.test(a[2].toLowerCase())) {
        warn.push(`'${a[0]}': retention '${a[2].slice(0, 30)}' is not a clear period.`);
      } else if (d && d > 3660) {
        warn.push(`'${a[0]}': over 10 years. Make sure a law requires it.`);
      }
      if (a.length < 4 || !a[3]) warn.push(`'${a[0]}': add a purpose.`);
      rows.push({
        dataType: a[0],
        legalBasis: b,
        retention: a[2],
        purpose: a.length > 3 ? a[3] : "",
        disposal: a.length > 4 ? a[4] : "",
      });
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "Add at least one row.");
    if (p.output === "csv") {
      const csvEsc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
      const lines = [["Data type", "Legal basis", "Retention", "Purpose", "Disposal"], ...rows.map((r) => Object.values(r))];
      const csvStr = `${lines.map((r) => r.map(csvEsc).join(",")).join("\r\n")}\r\n`;
      return new FileOut(new Blob([csvStr], { type: "text/csv" }), "retention-schedule.csv", {
        answer: `${rows.length} rows`,
        warnings: warn.join("\n") || "(none)",
      });
    }
    const esc = (s: string) => s.replace(/\|/g, "/") || "-";
    const tbl = `| Data type | Legal basis | Retention | Purpose | Disposal |\n| --- | --- | --- | --- | --- |\n${rows.map((r) => `| ${Object.values(r).map(esc).join(" | ")} |`).join("\n")}`;
    const doc = renderDoc(
      `${org} Data Retention Schedule`,
      [
        ["Schedule", tbl],
        ["Review", `Last updated ${String(p.date).trim()}. Review every ${String(p.review).trim() || "12 months"} and whenever processing changes. Where a legal hold or dispute applies, data may be kept longer.`],
      ],
      p.output,
    );
    return {
      answer: `${rows.length} data type(s), ${warn.length} warning(s)`,
      document: doc,
      rowCount: rows.length,
      warnings: warn.join("\n") || "(none)",
      disclaimer: DISC,
    };
  },

  "website-imprint-legal-notice-generator": (p) => {
    const co = reqStr(p.company, "the company");
    const em = reqEmail(p.email);
    const ad = reqStr(p.address, "the address");
    const vat = String(p.vat).trim().replace(/ /g, "");
    if (vat && !/^(?:DE\d{9}|ATU\d{8}|CHE-?\d{3}\.\d{3}\.\d{3}(?:MWST|TVA|IVA)?|[A-Z]{2}[A-Za-z0-9]{2,12})$/.test(vat)) {
      throw xErr("INVALID_VAT", "The VAT ID format looks wrong. Examples: DE123456789, ATU12345678.");
    }
    if (p.country === "DE" && vat && !vat.startsWith("DE")) {
      throw xErr("INVALID_VAT", "A German VAT ID starts with DE followed by 9 digits.");
    }
    const t = IMP_MAP[p.lang];
    const secs: [string, string][] = [[t.law[p.country], `${co}\n${ad}`]];
    if (String(p.rep).trim()) secs.push([t.rep, String(p.rep).trim()]);
    const phone = String(p.phone).trim();
    secs.push([t.contact, `${t.email}: ${em}${phone ? `\n${t.phone}: ${phone}` : ""}`]);
    if (String(p.register).trim()) secs.push([t.reg, String(p.register).trim()]);
    if (vat) secs.push([t.vat, vat]);
    if (String(p.responsible).trim()) secs.push([t.resp, String(p.responsible).trim()]);
    if (String(p.authority).trim()) secs.push([t.auth, String(p.authority).trim()]);
    const doc = renderDoc(t.title, secs, p.fmt);
    return {
      answer: `${t.title} for ${co}, ${secs.length} section(s)`,
      document: doc,
      sections: secs.length,
      disclaimer: `Imprint rules differ by country, company type and profession (for example regulated trades and journalism). ${DISC}`,
    };
  },
});
