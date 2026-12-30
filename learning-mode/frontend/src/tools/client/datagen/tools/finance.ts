import { notice } from "./notice";
/* Banking & Financial Test Data and Healthcare Test Data Generators. Everything is invented: reserved test cards, ZZ IBANs, TEST SWIFT codes, SYN- diagnosis codes. */
import * as B from "../core/banks";
import { DAY, isoDate } from "../core/fields";
import { fail, makeRows, startRun, sel, text, type DgOption, type Run } from "../core/spec";
import { list, records, type Body, type RecCfg } from "./build";

const r2 = (n: number) => Math.round(n * 100) / 100;
const rr = (run: Run, i: number, label: string) => run.rng.fork(`${label}${i}`);
const n = (name: string, def: number, min = 1, max = 100000): DgOption => ({ name, type: "number", default: def, min, max });
const rec = (c: RecCfg): Body => records({ synthetic: true, ...c });
const grouped = (pan: string) =>
  pan.length === 15 ? `${pan.slice(0, 4)} ${pan.slice(4, 10)} ${pan.slice(10)}` : pan.replace(/(.{4})/g, "$1 ").trim();
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function cardTool(kind: "credit" | "debit", related: string[]): Body {
  return {
    options: [
      n("count", 5, 1, 5000),
      { name: "seed", type: "text", default: "" },
      sel("brand", ["any", "Visa", "Mastercard", "Amex", "Discover", "Diners", "JCB"], "any"),
      { name: "spaces", type: "boolean", default: true },
      sel("format", ["json", "jsonl", "csv", "tsv", "sql", "xml", "yaml", "markdown", "html"], "json"),
    ],
    samples: [
      { count: 3, seed: "demo", brand: "any", spaces: true },
      { count: 3, seed: "visa", brand: "Visa", spaces: false, format: "csv" },
    ],
    related,
    refs: ["stripeTest"],
    synthetic: true,
    what: [`${kind} card test numbers`, kind === "credit" ? "លេខកាតឥណទានសាកល្បង" : "លេខកាតឥណពន្ធសាកល្បង"],
    run: async (o) => {
      const run = startRun(o, { count: 5 });
      const brand = o.str("brand", "any");
      const pool = B.TEST_CARDS.filter(([b]) => brand === "any" || b === brand);
      const rows = Array.from({ length: run.count }, (_, i) => {
        const x = rr(run, i, "card");
        const [b, pan] = x.pick(pool);
        const exp = `${String(x.int(1, 12)).padStart(2, "0")}/${String((new Date(run.anchor).getUTCFullYear() + x.int(1, 5)) % 100).padStart(2, "0")}`;
        return {
          type: kind,
          brand: b,
          number: o.bool("spaces", true) ? grouped(pan) : pan,
          expiry: exp,
          cvv: b === "Amex" ? x.chars(4, "0123456789") : x.chars(3, "0123456789"),
          holder: String(makeRows({ ...run, count: 1, rng: x }, "n:fullNameLatin")[0].n).toUpperCase(),
          testOnly: true,
        };
      });
      const { emit } = await import("../core/spec");
      return emit(rows, run, `${kind}-card-test`);
    },
  };
}

const BANK_FIELDS = "customerId:seq(1),fullName,email,phone,address,joined:pastDate(2000)";
const kycPerson = "customerId:seq(1),fullName,gender,dob,nationality,address,occupation";

export const financeTools: Record<string, Body> = {
  "synthetic-bank-customer-generator": rec({
    fields: BANK_FIELDS,
    what: ["synthetic bank customers", "អតិថិជនធនាគារសំយោគ"],
    related: ["synthetic-bank-account-generator", "cif-test-data-generator", "synthetic-kyc-data-generator"],
    name: "bank-customers",
  }),
  "synthetic-bank-account-generator": rec({
    fields: "accountNo,customerId:int(1;9999),product:bankProduct,branch,opened:pastDate(1500),status:pick(active;active;dormant;closed)",
    what: ["synthetic bank accounts", "គណនីធនាគារសំយោគ"],
    related: ["bank-account-test-number-generator", "account-balance-generator", "iban-test-data-generator"],
    name: "bank-accounts",
    post: (rows, run) =>
      rows.map((r, i) => ({
        ...r,
        currency: rr(run, i, "cur").pick(["USD", "KHR"]),
        balance: r2(rr(run, i, "bal").float(0, 50000)),
        note: notice("Synthetic test account", "គណនីសាកល្បង"),
      })),
  }),
  "bank-account-test-number-generator": rec({
    fields: "accountNo,iban,swift",
    what: ["bank account test numbers", "លេខគណនីធនាគារសាកល្បង"],
    related: ["iban-test-data-generator", "swift-bic-format-test-data-generator", "synthetic-bank-account-generator"],
    name: "account-numbers",
  }),
  "bank-branch-data-generator": rec({
    fields: "branchCode:seq(1),branch,province,city:provinceCity,address:cambodiaAddress,phone:khPhone,manager:fullName",
    what: ["bank branches", "សាខាធនាគារ"],
    related: ["bank-product-data-generator", "synthetic-bank-account-generator", "address-generator"],
    name: "branches",
    post: (rows) => rows.map((r) => ({ ...r, branchCode: `BR${String(r.branchCode).padStart(4, "0")}`, bank: "Test Bank (synthetic)" })),
  }),
  "bank-product-data-generator": rec({
    fields:
      "productId:seq(1),product:bankProduct,interestRate:depositRate,minBalance:int(0;1000),monthlyFee:decimal(0;10;2),currency:pick(USD;KHR)",
    what: ["bank products", "ផលិតផលធនាគារ"],
    related: ["interest-rate-test-data-generator", "loan-test-data-generator", "deposit-test-data-generator"],
    name: "bank-products",
  }),
  "cif-test-data-generator": rec({
    fields: "cif,fullName,dob,branch,opened:pastDate(2500),segment:pick(retail;premium;sme;corporate)",
    what: ["customer information file (CIF) test records", "កំណត់ត្រាព័ត៌មានអតិថិជន (CIF) សាកល្បង"],
    related: ["synthetic-bank-customer-generator", "synthetic-kyc-data-generator", "synthetic-bank-account-generator"],
    name: "cif",
  }),
  "account-balance-generator": rec({
    fields: "accountNo,currency:pick(USD;KHR)",
    what: ["account balances", "សមតុល្យគណនី"],
    related: ["synthetic-bank-account-generator", "bank-transaction-data-generator", "bank-statement-test-data-generator"],
    name: "balances",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "ab");
        const ledger = r2(x.float(0, 100000));
        const hold = r2(x.float(0, Math.min(500, ledger)));
        return { ...r, ledgerBalance: ledger, holds: hold, availableBalance: r2(ledger - hold), asOf: isoDate(run.anchor) };
      }),
  }),
  "bank-transaction-data-generator": rec({
    fields: "txRef,accountNo,type:txType,description:sentence(4),date:pastDate(90)",
    count: 20,
    what: ["bank transactions", "ប្រតិបត្តិការធនាគារ"],
    related: ["transaction-reference-generator", "bank-statement-test-data-generator", "fund-transfer-test-data-generator"],
    name: "transactions",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "tx");
        const amt = r2(x.float(1, 3000));
        return {
          ...r,
          amount: r.type === "withdrawal" || r.type === "fee" || r.type === "payment" ? -amt : amt,
          currency: "USD",
          status: x.pick(["posted", "posted", "pending"]),
        };
      }),
  }),
  "transaction-reference-generator": rec({
    fields: "txRef",
    count: 10,
    what: ["transaction references", "លេខយោងប្រតិបត្តិការ"],
    related: ["payment-reference-generator", "bank-transaction-data-generator", "payment-test-data-generator"],
    name: "tx-refs",
  }),
  "payment-test-data-generator": rec({
    fields:
      "txRef,payer:fullName,payee:otherName,method:pick(card;bank-transfer;mobile-wallet;qr;cash),status:paymentStatus,created:datetime",
    what: ["payment test records", "កំណត់ត្រាការទូទាត់សាកល្បង"],
    related: ["payment-status-generator", "credit-card-test-number-generator", "refund-test-data-generator"],
    name: "payments",
    post: (rows, run) =>
      rows.map((r, i) => ({ ...r, amount: r2(rr(run, i, "pay").float(1, 2500)), currency: rr(run, i, "pc").pick(["USD", "KHR"]) })),
  }),
  "payment-status-generator": rec({
    fields: "txRef,status:paymentStatus,updated:datetime",
    what: ["payment statuses", "ស្ថានភាពការទូទាត់"],
    related: ["payment-test-data-generator", "order-status-generator", "transaction-reference-generator"],
    name: "payment-statuses",
  }),
  "credit-card-test-number-generator": cardTool("credit", [
    "debit-card-test-number-generator",
    "card-expiration-test-data-generator",
    "payment-test-data-generator",
  ]),
  "debit-card-test-number-generator": cardTool("debit", [
    "credit-card-test-number-generator",
    "card-expiration-test-data-generator",
    "bank-account-test-number-generator",
  ]),
  "card-expiration-test-data-generator": rec({
    fields: "cardExpiry",
    what: ["card expiration test dates", "កាលបរិច្ឆេទផុតកំណត់កាកសាកល្បង"],
    related: ["credit-card-test-number-generator", "debit-card-test-number-generator", "invalid-date-generator"],
    name: "card-expiry",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "exp");
        const state = x.pick(["valid", "valid", "expiring-soon", "expired"]);
        const y = new Date(run.anchor).getUTCFullYear();
        const yy = state === "expired" ? y - x.int(1, 3) : state === "expiring-soon" ? y : y + x.int(1, 5);
        const mm = state === "expiring-soon" ? new Date(run.anchor).getUTCMonth() + 1 : x.int(1, 12);
        return { expiry: `${String(mm).padStart(2, "0")}/${String(yy % 100).padStart(2, "0")}`, state };
      }),
  }),
  "iban-test-data-generator": rec({
    fields: "iban,accountNo,holder:fullNameLatin",
    what: ["IBAN-format test numbers (ZZ country code)", "លេខសាកល្បងទម្រង់ IBAN (កូដប្រទេស ZZ)"],
    related: ["swift-bic-format-test-data-generator", "bank-account-test-number-generator", "synthetic-bank-account-generator"],
    name: "iban-test",
    post: (rows) =>
      rows.map((r) => ({
        ...r,
        note: notice(
          "ZZ is a user-assigned code: this IBAN cannot belong to a real bank",
          "ZZ ជាកូដដែលអ្នកប្រើកំណត់ ដូច្នេះ IBAN នេះមិនអាចជារបស់ធនាគារពិតទេ",
        ),
      })),
  }),
  "swift-bic-format-test-data-generator": rec({
    fields: "swift,bank:company,city",
    what: ["SWIFT/BIC format test codes (TEST prefix)", "កូដសាកល្បងទម្រង់ SWIFT/BIC (បុព្វបទ TEST)"],
    related: ["iban-test-data-generator", "bank-branch-data-generator", "bank-account-test-number-generator"],
    name: "swift-test",
  }),
  "currency-code-generator": list({
    extra: [sel("style", ["code", "code-name"], "code")],
    what: ["currency codes", "កូដរូបិយប័ណ្ណ"],
    gen: (run) => {
      const [c, nm] = run.rng.pick(B.CURRENCIES).split("|");
      return run.o.str("style", "code") === "code-name" ? `${c} ${nm}` : c;
    },
    related: ["currency-amount-generator", "exchange-rate-test-data-generator", "country-iso-code-generator"],
    refs: ["iso3166"],
    samples: [
      { count: 5, seed: "demo", style: "code" },
      { count: 5, seed: "names", style: "code-name", format: "json" },
    ],
    name: "currencies",
  }),
  "currency-amount-generator": rec({
    fields: "currency",
    what: ["currency amounts", "ចំនួនទឹកប្រាក់តាមរូបិយប័ណ្ណ"],
    related: ["currency-code-generator", "product-price-generator", "exchange-rate-test-data-generator"],
    name: "amounts",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "amt");
        const c = String(r.currency);
        const zero = c === "JPY" || c === "KRW" || c === "VND" || c === "KHR";
        const v = zero ? x.int(1, c === "KHR" ? 4_000_000 : 100000) : r2(x.float(1, 5000));
        return { currency: c, amount: v, formatted: `${v.toLocaleString("en-US", { minimumFractionDigits: zero ? 0 : 2 })} ${c}` };
      }),
  }),
  "exchange-rate-test-data-generator": rec({
    fields: "base:pick(USD;EUR;GBP;JPY;THB),quote:pick(KHR;USD;SGD;VND;CNY)",
    what: ["exchange rate test data", "ទិន្នន័យសាកល្បងអត្រាប្តូរប្រាក់"],
    related: ["currency-code-generator", "currency-amount-generator", "interest-rate-test-data-generator"],
    name: "exchange-rates",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "fx");
        // Plausible USD value of one unit (invented reference table); cross rates divide two of them so they stay consistent.
        const USD: Record<string, number> = {
          USD: 1,
          EUR: 1.08,
          GBP: 1.27,
          JPY: 0.0067,
          THB: 0.028,
          KHR: 0.00025,
          SGD: 0.74,
          VND: 0.00004,
          CNY: 0.14,
        };
        const base = String(r.base);
        const quote = String(r.quote) === base ? (base === "USD" ? "KHR" : "USD") : String(r.quote);
        const rate = +((USD[base] / USD[quote]) * x.float(0.97, 1.03)).toFixed(6);
        return {
          date: isoDate(run.anchor - x.int(0, 30) * DAY),
          pair: `${base}/${quote}`,
          rate,
          inverse: +(1 / rate).toFixed(6),
          note: notice("Invented rate for testing, not market data", "អត្រាសន្មតសម្រាប់សាកល្បង មិនមែនជាទិន្នន័យទីផ្សារទេ"),
        };
      }),
  }),
  "financial-statement-generator": {
    options: [n("years", 3, 1, 10), { name: "seed", type: "text", default: "" }, sel("format", ["json", "csv", "markdown"], "json")],
    samples: [
      { years: 2, seed: "demo", format: "json" },
      { years: 3, seed: "tables", format: "markdown" },
    ],
    related: ["financial-reporting-dataset-generator", "bank-statement-test-data-generator", "banking-test-dataset-generator"],
    refs: ["csv"],
    synthetic: true,
    what: ["financial statements that balance", "របាយការណ៍ហិរញ្ញវត្ថុដែលមានតុល្យភាព"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const rows = Array.from({ length: o.int("years", 3, 1, 10) }, (_, i) => {
        const x = run.rng.fork(`fs${i}`);
        const revenue = x.int(500, 5000) * 1000;
        const cogs = Math.round(revenue * x.float(0.4, 0.65));
        const opex = Math.round(revenue * x.float(0.15, 0.3));
        const net = revenue - cogs - opex;
        const cash = x.int(100, 900) * 1000;
        const receivables = x.int(50, 500) * 1000;
        const fixed = x.int(300, 2000) * 1000;
        const assets = cash + receivables + fixed;
        const liabilities = Math.round(assets * x.float(0.3, 0.6));
        return {
          year: new Date(run.anchor).getUTCFullYear() - (o.int("years", 3, 1, 10) - 1 - i),
          revenue,
          costOfGoodsSold: cogs,
          operatingExpenses: opex,
          netIncome: net,
          cash,
          receivables,
          fixedAssets: fixed,
          totalAssets: assets,
          totalLiabilities: liabilities,
          equity: assets - liabilities,
          check: "assets = liabilities + equity",
          currency: "USD",
        };
      });
      const f = run.format;
      if (f === "csv")
        return text(
          Object.keys(rows[0]).join(",") + "\n" + rows.map((r) => Object.values(r).join(",")).join("\n"),
          "statements.csv",
          { seed: run.seed },
          "text/csv",
        );
      if (f === "markdown") {
        const k = Object.keys(rows[0]);
        return text(
          [`| ${k.join(" | ")} |`, `| ${k.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${Object.values(r).join(" | ")} |`)].join(
            "\n",
          ),
          "statements.md",
          { seed: run.seed },
          "text/markdown",
        );
      }
      return text(JSON.stringify(rows, null, 2), "statements.json", { seed: run.seed }, "application/json");
    },
  },
  "bank-statement-test-data-generator": {
    options: [
      n("transactions", 15, 1, 5000),
      { name: "seed", type: "text", default: "" },
      n("openingBalance", 1000, 0, 1e9),
      sel("format", ["json", "csv", "markdown"], "csv"),
    ],
    samples: [
      { transactions: 6, seed: "demo", openingBalance: 1000, format: "csv" },
      { transactions: 5, seed: "json", openingBalance: 250, format: "json" },
    ],
    related: ["bank-transaction-data-generator", "account-balance-generator", "financial-statement-generator"],
    refs: ["csv"],
    synthetic: true,
    what: ["bank statements with a running balance", "របាយការណ៍ធនាគារដែលមានសមតុល្យបន្តបន្ទាប់"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "csv" });
      let bal = o.num("openingBalance", 1000, 0);
      const rows = Array.from({ length: o.int("transactions", 15, 1, 5000) }, (_, i) => {
        const x = run.rng.fork(`bs${i}`);
        const amt = r2(x.float(2, 800));
        const wantCredit = x.bool(0.4);
        const DEBITS = ["Grocery", "ATM withdrawal", "Utility bill", "Coffee shop", "Mobile top-up"];
        const CREDITS = ["Salary", "Transfer in", "Refund"];
        // Credits (salary, transfer in, refund) raise the balance; debits never overdraw it.
        const credit = wantCredit || amt > bal;
        const description = x.pick(credit ? CREDITS : DEBITS);
        bal = r2(bal + (credit ? amt : -amt));
        return {
          date: isoDate(run.anchor - (30 - Math.min(29, i)) * DAY),
          reference: `TXN${x.chars(10, "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ")}`,
          description,
          debit: credit ? "" : amt,
          credit: credit ? amt : "",
          balance: bal,
        };
      });
      const k = Object.keys(rows[0]);
      if (run.format === "json")
        return text(
          JSON.stringify(
            {
              openingBalance: o.num("openingBalance", 1000),
              transactions: rows,
              closingBalance: bal,
              note: notice("Synthetic statement", "របាយការណ៍គណនីសាកល្បង"),
            },
            null,
            2,
          ),
          "statement.json",
          { seed: run.seed },
          "application/json",
        );
      if (run.format === "markdown")
        return text(
          [`| ${k.join(" | ")} |`, `| ${k.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${Object.values(r).join(" | ")} |`)].join(
            "\n",
          ),
          "statement.md",
          { seed: run.seed },
          "text/markdown",
        );
      return text(
        k.join(",") + "\n" + rows.map((r) => Object.values(r).join(",")).join("\n"),
        "statement.csv",
        { seed: run.seed, closingBalance: bal },
        "text/csv",
      );
    },
  },
  "loan-test-data-generator": rec({
    fields: "loanId:seq(1),borrower:fullName,product:pick(Personal Loan;Home Loan;SME Loan;Auto Loan),opened:pastDate(900)",
    what: ["loan test records", "កំណត់ត្រាប្រាក់កម្ចីសាកល្បង"],
    related: ["loan-repayment-schedule-generator", "interest-rate-test-data-generator", "deposit-test-data-generator"],
    name: "loans",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "ln");
        const principal = x.int(5, 500) * 100;
        const term = x.pick([12, 24, 36, 60, 120]);
        const rate = +x.float(5, 18).toFixed(2);
        return {
          ...r,
          principal,
          termMonths: term,
          annualRatePercent: rate,
          monthlyPayment: payment(principal, rate, term),
          status: x.pick(["current", "current", "late", "paid-off"]),
          currency: "USD",
        };
      }),
  }),
  "loan-repayment-schedule-generator": {
    options: [
      n("principal", 10000, 1, 1e9),
      n("annualRate", 12, 0, 100),
      n("months", 12, 1, 600),
      sel("format", ["json", "csv", "markdown"], "csv"),
    ],
    samples: [
      { principal: 1200, annualRate: 12, months: 6, format: "csv" },
      { principal: 5000, annualRate: 9.5, months: 12, format: "json" },
    ],
    related: ["loan-test-data-generator", "interest-rate-test-data-generator", "financial-statement-generator"],
    refs: ["csv"],
    synthetic: true,
    what: ["loan repayment schedules (equal installments)", "កាលវិភាគសងប្រាក់កម្ចី (ប្រាក់បង់ស្មើគ្នា)"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "csv" });
      const [p, rate, m] = [o.num("principal", 10000, 1), o.num("annualRate", 12, 0, 100), o.int("months", 12, 1, 600)];
      const pay = payment(p, rate, m);
      const anchor = new Date(run.anchor);
      let bal = p;
      const rows = Array.from({ length: m }, (_, i) => {
        const interest = r2((bal * rate) / 1200);
        const principal = i === m - 1 ? r2(bal) : r2(pay - interest);
        bal = r2(bal - principal);
        const due = new Date(anchor);
        // Day zero of the following month gives the last day of the due month.
        due.setUTCMonth(anchor.getUTCMonth() + i + 2, 0);
        due.setUTCDate(Math.min(anchor.getUTCDate(), due.getUTCDate()));
        return {
          installment: i + 1,
          dueDate: isoDate(due.getTime()),
          payment: r2(principal + interest),
          principal,
          interest,
          balance: Math.max(0, bal),
        };
      });
      const k = Object.keys(rows[0]);
      if (run.format === "json") return text(JSON.stringify(rows, null, 2), "schedule.json", { payment: pay }, "application/json");
      if (run.format === "markdown")
        return text(
          [`| ${k.join(" | ")} |`, `| ${k.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${Object.values(r).join(" | ")} |`)].join(
            "\n",
          ),
          "schedule.md",
          { payment: pay },
          "text/markdown",
        );
      return text(
        k.join(",") + "\n" + rows.map((r) => Object.values(r).join(",")).join("\n"),
        "schedule.csv",
        { payment: pay, installments: m },
        "text/csv",
      );
    },
  },
  "interest-rate-test-data-generator": rec({
    fields: "product:bankProduct,currency:pick(USD;KHR),effective:pastDate(300)",
    what: ["interest rate test data", "ទិន្នន័យសាកល្បងអត្រាការប្រាក់"],
    related: ["bank-product-data-generator", "loan-test-data-generator", "deposit-test-data-generator"],
    name: "interest-rates",
    post: (rows, run) =>
      rows.map((r, i) => ({
        ...r,
        annualRatePercent: +rr(run, i, "ir").float(0.1, 18).toFixed(2),
        compounding: rr(run, i, "cp").pick(["monthly", "quarterly", "annually"]),
      })),
  }),
  "deposit-test-data-generator": rec({
    fields: "depositId:seq(1),accountNo,date:pastDate(120),channel:pick(counter;atm;mobile;transfer)",
    what: ["deposit test records", "កំណត់ត្រាដាក់ប្រាក់សាកល្បង"],
    related: ["withdrawal-test-data-generator", "fund-transfer-test-data-generator", "bank-transaction-data-generator"],
    name: "deposits",
    post: (rows, run) => rows.map((r, i) => ({ ...r, amount: r2(rr(run, i, "dp").float(5, 8000)), currency: "USD", status: "posted" })),
  }),
  "withdrawal-test-data-generator": rec({
    fields: "withdrawalId:seq(1),accountNo,date:pastDate(120),channel:pick(counter;atm;mobile)",
    what: ["withdrawal test records", "កំណត់ត្រាដកប្រាក់សាកល្បង"],
    related: ["deposit-test-data-generator", "fund-transfer-test-data-generator", "bank-transaction-data-generator"],
    name: "withdrawals",
    post: (rows, run) =>
      rows.map((r, i) => ({
        ...r,
        amount: r2(rr(run, i, "wd").float(5, 2000)),
        fee: r2(rr(run, i, "fee").pick([0, 0, 0.5, 1])),
        currency: "USD",
        status: rr(run, i, "ws").pick(["posted", "posted", "declined"]),
      })),
  }),
  "fund-transfer-test-data-generator": rec({
    fields: "txRef,fromAccount:accountNo,toAccount:accountNo,date:pastDate(60),purpose:pick(rent;salary;gift;invoice;loan repayment)",
    what: ["fund transfer test records", "កំណត់ត្រាផ្ទេរប្រាក់សាកល្បង"],
    related: ["bank-transaction-data-generator", "deposit-test-data-generator", "payment-test-data-generator"],
    name: "transfers",
    post: (rows, run) =>
      rows.map((r, i) => ({
        ...r,
        amount: r2(rr(run, i, "ft").float(1, 5000)),
        currency: "USD",
        status: rr(run, i, "fs").pick(["completed", "completed", "pending", "failed"]),
      })),
  }),
  "synthetic-kyc-data-generator": rec({
    fields: kycPerson,
    what: ["synthetic KYC records", "កំណត់ត្រា KYC សំយោគ"],
    related: ["synthetic-aml-test-dataset-generator", "cif-test-data-generator", "synthetic-bank-customer-generator"],
    name: "kyc",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "kyc");
        return {
          ...r,
          idType: "TEST-ID",
          idNumber: `TEST-ID-${x.chars(9, "0123456789")}`,
          riskRating: x.pick(["low", "low", "medium", "high"]),
          pep: x.bool(0.03),
          verified: x.bool(0.9),
          note: notice("Synthetic identity, never a real person or document", "អត្តសញ្ញាណសន្មត មិនតំណាងឱ្យបុគ្គល ឬឯកសារពិតទេ"),
        };
      }),
  }),
  "synthetic-aml-test-dataset-generator": {
    options: [
      n("count", 60, 5, 20000),
      { name: "seed", type: "text", default: "" },
      n("suspiciousPercent", 10, 0, 100),
      sel("format", ["json", "jsonl", "csv", "tsv"], "csv"),
    ],
    samples: [
      { count: 12, seed: "demo", suspiciousPercent: 25, format: "csv" },
      { count: 10, seed: "json", suspiciousPercent: 30, format: "json" },
    ],
    related: ["synthetic-kyc-data-generator", "bank-transaction-data-generator", "anomaly-detection-dataset-generator"],
    refs: ["csv"],
    synthetic: true,
    what: ["labelled AML-style transactions for testing detection rules", "ប្រតិបត្តិការបែប AML មានស្លាកសម្រាប់សាកល្បងច្បាប់រកឃើញ"],
    run: async (o) => {
      const run = startRun(o, { count: 60, format: "csv" });
      const frac = o.num("suspiciousPercent", 10, 0, 100) / 100;
      const rows = Array.from({ length: run.count }, (_, i) => {
        const x = run.rng.fork(`aml${i}`);
        const sus = x.bool(frac);
        const pattern = sus ? x.pick(["structuring", "rapid-movement", "round-amount", "high-risk-country"]) : "none";
        const amount =
          pattern === "structuring"
            ? x.int(9000, 9900)
            : pattern === "round-amount"
              ? x.int(1, 50) * 1000
              : pattern === "rapid-movement"
                ? x.int(15000, 90000)
                : r2(x.float(5, 4000));
        return {
          txRef: `TXN${x.chars(10, "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ")}`,
          accountNo: `000${x.chars(9, "0123456789")}`,
          date: isoDate(run.anchor - x.int(0, 60) * DAY),
          amount,
          currency: "USD",
          counterpartyCountry: pattern === "high-risk-country" ? "ZZ" : x.pick(["KH", "TH", "VN", "SG"]),
          suspicious: sus,
          pattern,
        };
      });
      const { emit } = await import("../core/spec");
      return emit(rows, run, "aml-test");
    },
  },
  "financial-reporting-dataset-generator": rec({
    fields: "department",
    what: ["financial reporting datasets", "សំណុំទិន្នន័យរបាយការណ៍ហិរញ្ញវត្ថុ"],
    related: ["financial-statement-generator", "business-intelligence-dataset-generator", "banking-test-dataset-generator"],
    name: "financial-reporting",
    count: 24,
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "frd");
        const revenue = x.int(20, 400) * 1000;
        const cost = Math.round(revenue * x.float(0.5, 0.9));
        return {
          period: `${new Date(run.anchor).getUTCFullYear()}-${String((i % 12) + 1).padStart(2, "0")}`,
          department: r.department,
          revenue,
          cost,
          profit: revenue - cost,
          currency: "USD",
        };
      }),
  }),
  "banking-test-dataset-generator": {
    options: [
      n("customers", 10, 1, 5000),
      n("accountsPerCustomer", 2, 1, 5),
      n("transactionsPerAccount", 5, 0, 200),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
    ],
    samples: [
      { customers: 3, accountsPerCustomer: 2, transactionsPerAccount: 3, seed: "demo" },
      { customers: 2, accountsPerCustomer: 1, transactionsPerAccount: 4, seed: "khmer", locale: "kh" },
    ],
    related: ["synthetic-bank-customer-generator", "synthetic-bank-account-generator", "bank-transaction-data-generator"],
    refs: ["stripeTest"],
    synthetic: true,
    what: ["a linked banking dataset (customers, accounts, transactions)", "សំណុំទិន្នន័យធនាគារដែលភ្ជាប់គ្នា (អតិថិជន គណនី ប្រតិបត្តិការ)"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const customers = makeRows({ ...run, count: o.int("customers", 10, 1, 5000) }, "customerId:seq(1),fullName,email,phone,dob");
      const accounts: Record<string, unknown>[] = [];
      const txs: Record<string, unknown>[] = [];
      for (const c of customers)
        for (let a = 0; a < o.int("accountsPerCustomer", 2, 1, 5); a++) {
          const x = run.rng.fork(`acc${String(c.customerId)}_${a}`);
          const accountNo = `000${x.chars(9, "0123456789")}`;
          accounts.push({
            accountNo,
            customerId: c.customerId,
            product: x.pick(B.BANK_PRODUCTS.slice(0, 3)),
            currency: x.pick(["USD", "KHR"]),
            opened: isoDate(run.anchor - x.int(30, 2000) * DAY),
          });
          for (let t = 0; t < o.int("transactionsPerAccount", 5, 0, 200); t++)
            txs.push({
              txRef: `TXN${x.chars(10, "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ")}`,
              accountNo,
              type: x.pick(B.TX_TYPES),
              amount: r2(x.float(1, 2000)),
              date: isoDate(run.anchor - x.int(0, 90) * DAY),
            });
        }
      if (accounts.length * 200 < 0) fail("tooLarge", { limit: 0 });
      return text(
        JSON.stringify({ synthetic: true, customers, accounts, transactions: txs }, null, 2),
        "banking-dataset.json",
        { seed: run.seed, customers: customers.length, accounts: accounts.length, transactions: txs.length },
        "application/json",
      );
    },
  },

  // ---- healthcare (invented)
  "synthetic-patient-generator": rec({
    fields: "patientId,fullName,gender,dob,age,bloodType,phone,address,emergencyContact:otherName",
    what: ["synthetic patients", "អ្នកជំងឺសំយោគ"],
    related: ["patient-registration-generator", "medical-record-test-data-generator", "synthetic-doctor-generator"],
    name: "patients",
  }),
  "synthetic-doctor-generator": rec({
    fields: "doctorId:seq(1),fullName,specialty,hospital,phone,email,licenseNo:string(8)",
    what: ["synthetic doctors", "វេជ្ជបណ្ឌិតសំយោគ"],
    related: ["hospital-test-data-generator", "medical-appointment-generator", "synthetic-patient-generator"],
    name: "doctors",
    post: (rows) => rows.map((r) => ({ ...r, licenseNo: `TEST-${String(r.licenseNo).toUpperCase()}` })),
  }),
  "hospital-test-data-generator": rec({
    fields: "hospitalId:seq(1),hospital,city,address,phone,beds:int(20;800),specialty",
    what: ["hospitals", "មន្ទីរពេទ្យ"],
    related: ["clinic-test-data-generator", "synthetic-doctor-generator", "healthcare-dataset-generator"],
    name: "hospitals",
  }),
  "clinic-test-data-generator": rec({
    fields: "clinicId:seq(1),name:hospital,city,address,phone,specialty,openHours:pick(08:00-17:00;07:00-19:00;24h)",
    what: ["clinics", "គ្លីនិក"],
    related: ["hospital-test-data-generator", "medical-appointment-generator", "synthetic-doctor-generator"],
    name: "clinics",
  }),
  "medical-appointment-generator": rec({
    fields:
      "appointmentId:seq(1),patientId,doctor:fullName,specialty,hospital,reason:pick(check-up;follow-up;consultation;vaccination;lab review),status:pick(booked;confirmed;completed;cancelled)",
    what: ["medical appointments", "ការណាត់ជួបវេជ្ជសាស្ត្រ"],
    related: ["random-appointment-generator", "synthetic-patient-generator", "synthetic-doctor-generator"],
    name: "medical-appointments",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "ma");
        return {
          ...r,
          date: isoDate(run.anchor + x.int(-30, 60) * DAY),
          time: hm(x.int(8, 16) * 60 + x.pick([0, 30])),
          durationMinutes: x.pick([15, 30, 45]),
        };
      }),
  }),
  "medical-record-test-data-generator": rec({
    fields: "recordId:seq(1),patientId,doctor:fullName,date:pastDate(400),diagnosis,notes:sentence(8)",
    what: ["medical record test data", "ទិន្នន័យសាកល្បងកំណត់ត្រាវេជ្ជសាស្ត្រ"],
    related: ["synthetic-patient-generator", "laboratory-result-test-data-generator", "medical-billing-test-data-generator"],
    name: "medical-records",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "mr");
        return {
          ...r,
          vitals: {
            heartRate: x.int(55, 105),
            systolic: x.int(95, 140),
            diastolic: x.int(60, 90),
            temperatureC: +x.float(36, 38.4).toFixed(1),
          },
          disclaimer: "Invented record, SYN- codes are not ICD",
        };
      }),
  }),
  "patient-registration-generator": rec({
    fields:
      "patientId,fullName,gender,dob,phone,address,bloodType,emergencyContact:otherName,registered:pastDate(500),insurance:pick(none;basic;standard;premium)",
    what: ["patient registrations", "ការចុះឈ្មោះអ្នកជំងឺ"],
    related: ["synthetic-patient-generator", "emergency-contact-generator", "medical-record-test-data-generator"],
    name: "registrations",
  }),
  "laboratory-result-test-data-generator": rec({
    fields: "resultId:seq(1),patientId,collected:pastDate(120)",
    what: ["laboratory result test data", "ទិន្នន័យសាកល្បងលទ្ធផលមន្ទីរពិសោធន៍"],
    related: ["medical-record-test-data-generator", "synthetic-patient-generator", "medical-billing-test-data-generator"],
    name: "lab-results",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "lab");
        const [name, unit, lo, hi] = x.pick(B.LAB_TESTS);
        const v = +x.float(lo * 0.8, hi * 1.2).toFixed(2);
        return {
          ...r,
          test: name,
          value: v,
          unit,
          referenceLow: lo,
          referenceHigh: hi,
          flag: v < lo ? "low" : v > hi ? "high" : "normal",
          note: notice("Invented value", "តម្លៃសន្មត"),
        };
      }),
  }),
  "medical-billing-test-data-generator": rec({
    fields: "invoiceNo:seq(1),patientId,hospital,service:pick(consultation;x-ray;lab panel;vaccination;dental cleaning),date:pastDate(200)",
    what: ["medical billing test data", "ទិន្នន័យសាកល្បងវិក្កយបត្រវេជ្ជសាស្ត្រ"],
    related: ["medical-record-test-data-generator", "invoice-data-generator", "laboratory-result-test-data-generator"],
    name: "medical-billing",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "mb");
        const amt = r2(x.float(10, 900));
        const covered = r2(amt * x.pick([0, 0.5, 0.8]));
        return {
          ...r,
          amount: amt,
          insuranceCovered: covered,
          patientOwes: r2(amt - covered),
          currency: "USD",
          status: x.pick(["unpaid", "paid", "partial"]),
        };
      }),
  }),
  "healthcare-dataset-generator": {
    options: [
      n("patients", 10, 1, 5000),
      n("visitsPerPatient", 2, 0, 20),
      { name: "seed", type: "text", default: "" },
      sel("locale", ["en", "kh", "zh", "ja", "ko"], "en"),
    ],
    samples: [
      { patients: 3, visitsPerPatient: 2, seed: "demo" },
      { patients: 2, visitsPerPatient: 3, seed: "khmer", locale: "kh" },
    ],
    related: ["synthetic-patient-generator", "medical-record-test-data-generator", "laboratory-result-test-data-generator"],
    refs: ["faker"],
    synthetic: true,
    what: ["a linked synthetic healthcare dataset", "សំណុំទិន្នន័យសុខាភិបាលសំយោគដែលភ្ជាប់គ្នា"],
    run: (o) => {
      const run = startRun(o, { count: 1, format: "json" });
      const patients = makeRows({ ...run, count: o.int("patients", 10, 1, 5000) }, "patientId,fullName,gender,dob,bloodType");
      const visits: Record<string, unknown>[] = [];
      patients.forEach((p, pi) =>
        makeRows(
          { ...run, count: o.int("visitsPerPatient", 2, 0, 20), rng: run.rng.fork(`v${pi}`) },
          "hospital,diagnosis,date:pastDate(400)",
        ).forEach((v, k) => visits.push({ visitId: visits.length + 1, patientId: p.patientId, ...v, visitNo: k + 1 })),
      );
      return text(
        JSON.stringify({ synthetic: true, notice: "Invented data. SYN- codes are not ICD. Not medical data.", patients, visits }, null, 2),
        "healthcare-dataset.json",
        { seed: run.seed, patients: patients.length, visits: visits.length },
        "application/json",
      );
    },
  },
};

function payment(p: number, annualPct: number, months: number): number {
  const i = annualPct / 1200;
  return r2(i === 0 ? p / months : (p * i) / (1 - (1 + i) ** -months));
}
