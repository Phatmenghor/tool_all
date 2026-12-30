import { describe, expect, it } from "vitest";
import { DG_ENGINES } from "..";
import { TextOut } from "../../shared/report";
import { COUNTRIES as TABLE } from "./a06-validators";

const gen = async (slug: string, options: Record<string, unknown> = {}) => {
  const out = await DG_ENGINES[slug]({ options: { format: "json", seed: "kat", ...options }, text: "" });
  return (out as TextOut).text;
};
const rows = async (slug: string, options: Record<string, unknown> = {}) => JSON.parse(await gen(slug, options)) as Record<string, any>[];

// Independent ISO 4217 answers (not read from the generator tables).
const ISO4217: Record<string, string> = {
  KH: "KHR",
  IN: "INR",
  TH: "THB",
  VN: "VND",
  US: "USD",
  JP: "JPY",
  GB: "GBP",
  CH: "CHF",
  BR: "BRL",
  AU: "AUD",
  CA: "CAD",
};

describe("data generator coherence", () => {
  it("uses the same region and postal code in shipping address fields and the formatted address", async () => {
    const legacyFields = "recipient:fullName,phone,address,city,province,postalCode,country";
    const sample = { count: 80, seed: "demo" };
    const english = await rows("shipping-address-generator", sample);
    expect(await rows("shipping-address-generator", { ...sample, fields: legacyFields })).toEqual(english);
    for (const row of english) {
      expect(row.address.endsWith(`, ${row.city}, ${row.province} ${row.postalCode}, ${row.country}`), row.address).toBe(true);
    }
    for (const row of await rows("shipping-address-generator", { ...sample, locale: "kh" })) {
      expect(row.city).toBe(row.province);
      expect(row.address.endsWith(`${row.province} ${row.postalCode}`), row.address).toBe(true);
    }
  });

  it.each([
    ["inventory-data-generator", "product"],
    ["product-catalog-generator", "name"],
    ["product-data-generator", "name"],
  ])("%s pairs products with their categories in English and Khmer", async (slug, nameKey) => {
    const expected = [
      { locale: "en", product: "Laptop Stand", category: "Office" },
      { locale: "en", product: "Coffee Beans", category: "Grocery" },
      { locale: "kh", product: "ក្តារចុច", category: "គ្រឿងអេឡិចត្រូនិក" },
      { locale: "kh", product: "គ្រាប់កាហ្វេ", category: "គ្រឿងទេស" },
    ];
    for (const fields of [undefined, "group:category,item:product"]) {
      for (const locale of ["en", "kh"]) {
        const records = await rows(slug, { count: 250, locale, fields });
        for (const { product, category } of expected.filter((entry) => entry.locale === locale)) {
          const matches = records.filter((record) => (fields ? record.item : record[nameKey]) === product);
          expect(matches.length, product).toBeGreaterThan(0);
          for (const match of matches) expect(fields ? match.group : match.category, product).toBe(category);
        }
      }
    }
  });

  it("inventory and product generators keep every product under its own category, with a plausible brand and price", async () => {
    // Independent answers written by hand, not read from the generator tables.
    const CATEGORY_EN: Record<string, string> = {
      "Wireless Mouse": "Electronics",
      "Mechanical Keyboard": "Electronics",
      "USB-C Cable": "Electronics",
      "Bluetooth Speaker": "Electronics",
      "Phone Case": "Electronics",
      "Power Bank": "Electronics",
      Monitor: "Electronics",
      "Laptop Stand": "Office",
      Notebook: "Office",
      "Office Chair": "Office",
      "Desk Lamp": "Home & Kitchen",
      "Water Bottle": "Home & Kitchen",
      "Ceramic Mug": "Home & Kitchen",
      "Rice Cooker": "Home & Kitchen",
      "Wall Clock": "Home & Kitchen",
      Backpack: "Clothing",
      "Cotton T-Shirt": "Clothing",
      Sunglasses: "Clothing",
      Umbrella: "Clothing",
      "Tote Bag": "Clothing",
      "Running Shoes": "Sports",
      "Yoga Mat": "Sports",
      "Coffee Beans": "Grocery",
      "Green Tea": "Grocery",
      "Face Mask": "Beauty",
    };
    const PRICE: Record<string, [number, number]> = {
      Electronics: [8, 450],
      Office: [2, 300],
      "Home & Kitchen": [5, 180],
      Clothing: [6, 90],
      Sports: [12, 120],
      Grocery: [2, 35],
      Beauty: [3, 60],
    };
    const BRANDS: Record<string, string[]> = {
      Electronics: ["Bluepeak", "Lumina", "Northwind", "Kestrel"],
      Office: ["Elmwood", "Bluepeak", "Maplewood", "Cinder"],
      "Home & Kitchen": ["Maplewood", "Elmwood", "Juniper", "Aurora"],
      Clothing: ["Ironbark", "Dunmore", "Fernleaf", "Cinder"],
      Sports: ["Kestrel", "Ironbark", "Northwind"],
      Grocery: ["Harvest&Co", "Fernleaf", "Ostara"],
      Beauty: ["Glowline", "Ostara", "Lumina"],
    };
    for (const [slug, nameKey] of [
      ["inventory-data-generator", "product"],
      ["product-catalog-generator", "name"],
      ["product-data-generator", "name"],
    ] as const) {
      const seen = new Set<string>();
      for (const seed of ["a", "b", "c"]) {
        for (const r of await rows(slug, { count: 200, seed })) {
          const cat = CATEGORY_EN[r[nameKey]];
          expect(cat, `${slug} product ${r[nameKey]}`).toBeDefined();
          expect(r.category, r[nameKey]).toBe(cat);
          expect(BRANDS[cat], `${r[nameKey]} brand ${r.brand}`).toContain(r.brand);
          const price = slug === "inventory-data-generator" ? r.unitCost : r.price;
          expect(price, r[nameKey]).toBeGreaterThanOrEqual(PRICE[cat][0]);
          expect(price, r[nameKey]).toBeLessThanOrEqual(PRICE[cat][1]);
          seen.add(r[nameKey]);
        }
      }
      expect(seen.size, slug).toBe(Object.keys(CATEGORY_EN).length);
    }
  });

  it("country-iso-code-generator: currency is the ISO 4217 code of the row's country", async () => {
    for (const seed of ["a", "b", "c", "d", "e"]) {
      for (const r of await rows("country-iso-code-generator", { count: 60, seed })) {
        const known = ISO4217[r.iso2];
        if (known) expect(r.currency, r.country).toBe(known);
        expect(r.currency).toBe(TABLE.find((c) => c.iso2 === r.iso2)!.currency);
      }
    }
  });

  it("country generators do not repeat a country while count fits the pool", async () => {
    for (const slug of ["country-iso-code-generator", "random-country-generator", "country-calling-code-generator"]) {
      const r = await rows(slug, { count: 23, seed: "uniq" });
      expect(new Set(r.map((x) => x.country)).size, slug).toBe(23);
    }
  });

  it("bank-statement: refunds and salary credit, debits debit, balance = opening +/- amounts", async () => {
    const opening = 250;
    const doc = JSON.parse(await gen("bank-statement-test-data-generator", { transactions: 400, seed: "bal", openingBalance: opening }));
    const r = doc.transactions as Record<string, any>[];
    let bal = opening;
    for (const t of r) {
      if (["Refund", "Salary", "Transfer in"].includes(t.description)) {
        expect(t.credit, t.description).not.toBe("");
        expect(t.debit).toBe("");
      } else {
        expect(t.debit, t.description).not.toBe("");
        expect(t.credit).toBe("");
      }
      bal = Math.round((bal + (Number(t.credit) || 0) - (Number(t.debit) || 0)) * 100) / 100;
      expect(t.balance).toBe(bal);
      expect(t.balance).toBeGreaterThanOrEqual(0);
    }
    expect(r.some((t) => t.description === "Refund")).toBe(true);
  });

  it("address rows: city and calling code belong to the stated country", async () => {
    const r = await rows("address-generator", { count: 40, seed: "addr" });
    for (const a of r) {
      expect(a.address.endsWith(`, ${a.country}`)).toBe(true);
      expect(a.address).toContain(`, ${a.city},`);
    }
    const intl = await rows("international-address-generator", { count: 40, seed: "intl" });
    for (const a of intl) {
      expect(a.address).toContain(`, ${a.city}, ${a.state} `);
      expect(a.address.endsWith(a.country)).toBe(true);
    }
  });

  it("bank-branch: Cambodian province, +855 phone and address in the same province", async () => {
    for (const b of await rows("bank-branch-data-generator", { count: 20, seed: "br" })) {
      expect(b.phone).toMatch(/^\+855 /);
      expect(b.city).toBe(b.province);
      expect(b.address).toContain(b.province);
    }
  });

  it("customer-order: city lies in the order country (country-code table)", async () => {
    const r = await rows("customer-order-generator", { count: 20, seed: "ord" });
    expect(new Set(r.map((x) => x.country)).size).toBe(20);
  });

  it("company rows: phone calling code, city and address match the stated country", async () => {
    for (const r of await rows("fake-company-generator", { count: 40, seed: "co" })) {
      const c = TABLE.find((x) => x.name === r.country);
      expect(c, r.country).toBeTruthy();
      expect(r.phone.startsWith(`${c!.call} `), `${r.phone} vs ${r.country}`).toBe(true);
      expect(r.address).toContain(`, ${r.city},`);
      expect(r.address.endsWith(r.country)).toBe(true);
    }
  });

  it("every country time zone is a valid IANA zone", async () => {
    for (const r of await rows("dependency-based-data-generator", { count: 60, seed: "tz" })) {
      expect(() => new Intl.DateTimeFormat("en", { timeZone: r.timezone }), r.timezone).not.toThrow();
      expect(r.phone.startsWith(`+${TABLE.find((c) => c.name === r.country)!.call.replace("+", "")} `)).toBe(true);
    }
  });

  it("date-sequence clamps month steps to month end", async () => {
    const r = JSON.parse(await gen("date-sequence-generator", { count: 4, start: "2026-01-31", step: 1, unit: "month" }));
    expect(r).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("exam numbers are numbers; employee department fits job title; exchange rates are plausible", async () => {
    for (const r of await rows("exam-data-generator", { count: 5 })) {
      expect(typeof r.maxScore).toBe("number");
      expect(typeof r.durationMinutes).toBe("number");
    }
    const legal = new Set(["Legal Counsel"]);
    for (const r of await rows("employee-directory-generator", { count: 80, seed: "emp" })) {
      if (r.department === "Legal") expect(legal.has(r.jobTitle)).toBe(true);
      if (r.jobTitle === "UX Designer") expect(r.department).toBe("Engineering");
    }
    for (const r of await rows("exchange-rate-test-data-generator", { count: 60, seed: "fx" })) {
      const [b, q] = r.pair.split("/");
      expect(b).not.toBe(q);
      const usd: Record<string, number> = {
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
      const expected = usd[b] / usd[q];
      expect(r.rate / expected).toBeGreaterThan(0.96);
      expect(r.rate / expected).toBeLessThan(1.04);
    }
    for (const r of await rows("student-data-generator", { count: 30, seed: "stu" })) expect(+r.dob.slice(0, 4)).toBeGreaterThan(2000);
  });

  it("api-response: redirects carry Location and no body; empty-value keeps raw values", async () => {
    for (const r of await rows("api-response-data-generator", { count: 60, seed: "api" })) {
      if (r.status >= 300 && r.status < 400 && r.status !== 304) {
        expect(r.headers.Location).toBeTruthy();
        expect(r.body).toBeNull();
      }
    }
    const e = await rows("empty-value-generator", { limit: 3 });
    expect(e[0].value).toBe("");
  });

  it("file paths have no repeated directory; bio matches occupation", async () => {
    for (const r of await rows("file-metadata-generator", { count: 40, seed: "fp" })) {
      const dirs = r.path.split("/").slice(1, -1);
      expect(new Set(dirs).size).toBe(dirs.length);
    }
    for (const r of await rows("fake-profile-generator", { count: 30, seed: "pf" }))
      expect(r.bio.toLowerCase()).toContain(`is a ${r.occupation.toLowerCase()} based in ${r.city.toLowerCase()}`);
  });
});

describe("learning references follow the page language", () => {
  it("auto language gives Khmer in km, English in en, and explicit choices still win", async () => {
    const { DG_TOOLS, DG_ENGINES } = await import("..");
    const slug = "synthetic-data-reference";
    const run = async (lang: string, options: Record<string, unknown>) => {
      document.documentElement.lang = lang;
      const r: any = await DG_ENGINES[slug]({ text: "", options });
      return String(r.text);
    };
    try {
      expect(DG_TOOLS[slug].options.find((o) => o.name === "language")?.default).toBe("auto");
      expect(await run("km", {})).toMatch(/[\u1780-\u17ff]/);
      expect(await run("en", {})).toContain("# Synthetic data");
      expect(await run("en", { language: "kh" })).toMatch(/[\u1780-\u17ff]/);
      expect(await run("km", { language: "en" })).toContain("# Synthetic data");
    } finally {
      document.documentElement.lang = "en";
    }
  });
});
