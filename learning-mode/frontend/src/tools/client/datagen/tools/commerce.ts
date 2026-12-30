import { notice } from "./notice";
/* Business & Company and E-Commerce Data Generators: companies, employees, payroll, invoices, orders, products, carts, coupons and shipping. */
import { DAY, isoDate } from "../core/fields";
import type { Row } from "../core/format";
import { makeRows, startRun, text, type Run } from "../core/spec";
import { Opts } from "../../shared/opts";
import { records, type Body, type RecCfg } from "./build";

const r2 = (n: number) => Math.round(n * 100) / 100;
const rr = (run: Run, i: number, label: string) => run.rng.fork(`${label}${i}`);
const items = (run: Run, i: number, max = 4) => {
  const r = rr(run, i, "items");
  return Array.from({ length: r.int(1, max) }, () => {
    const qty = r.int(1, 8);
    const unit = r2(r.float(2, 300));
    return {
      sku: `${r.chars(3, "ABCDEFGHJKLMNPQRSTUVWXYZ")}-${r.chars(5, "0123456789")}`,
      description: r.pick([
        "Wireless Mouse",
        "Mechanical Keyboard",
        "Desk Lamp",
        "Notebook",
        "Water Bottle",
        "Backpack",
        "Power Bank",
        "Tea Set",
      ]),
      quantity: qty,
      unitPrice: unit,
      lineTotal: r2(qty * unit),
    };
  });
};
const totals = (lines: { lineTotal: number }[], taxRate = 0.1) => {
  const subtotal = r2(lines.reduce((a, l) => a + l.lineTotal, 0));
  const tax = r2(subtotal * taxRate);
  return { subtotal, taxRate, tax, total: r2(subtotal + tax) };
};
const rec = (c: RecCfg): Body => records({ ...c, synthetic: c.synthetic });

const LEGACY_SHIPPING_FIELDS = "recipient:fullName,phone,address,city,province,postalCode,country";
const SHIPPING_FIELDS = LEGACY_SHIPPING_FIELDS.replace(",province,", ",province:state,");
const shippingRecords = rec({
  fields: SHIPPING_FIELDS,
  what: ["shipping addresses", "អាសយដ្ឋានដឹកជញ្ជូន"],
  related: ["delivery-data-generator", "address-generator", "cambodia-address-generator"],
  name: "shipping-addresses",
  synthetic: true,
});

export const commerceTools: Record<string, Body> = {
  // ---- business
  "fake-company-generator": rec({
    fields: "id,company,industry,email:companyEmail,phone,address,city,country",
    what: ["fake companies", "ក្រុមហ៊ុនក្លែងក្លាយ"],
    related: ["company-profile-generator", "company-name-generator", "business-registration-test-data-generator"],
    name: "companies",
  }),
  "company-name-generator": rec({
    fields: "company",
    what: ["company names", "ឈ្មោះក្រុមហ៊ុន"],
    related: ["business-name-generator", "fake-company-generator", "random-slogan-generator"],
    name: "company-names",
  }),
  "company-profile-generator": rec({
    fields:
      "id,company,industry,founded:year(1980;2024),employees:int(5;5000),website:url,email:companyEmail,phone,address,slogan,description",
    what: ["company profiles", "ប្រវត្តិរូបក្រុមហ៊ុន"],
    related: ["fake-company-generator", "company-address-generator", "business-industry-generator"],
    name: "company-profiles",
  }),
  "company-address-generator": rec({
    fields: "company,address,city,postalCode,country",
    what: ["company addresses", "អាសយដ្ឋានក្រុមហ៊ុន"],
    related: ["company-email-generator", "address-generator", "cambodia-address-generator"],
    name: "company-addresses",
  }),
  "company-email-generator": rec({
    fields: "company,email:companyEmail,support:supportEmail",
    what: ["company email addresses", "អ៊ីមែលក្រុមហ៊ុន"],
    related: ["fake-email-generator", "company-address-generator", "fake-company-generator"],
    name: "company-emails",
    refs: ["rfc2606"],
  }),
  "business-name-generator": rec({
    fields: "business:company,industry,tagline:slogan",
    what: ["business names", "ឈ្មោះអាជីវកម្ម"],
    related: ["company-name-generator", "business-industry-generator", "random-slogan-generator"],
    name: "business-names",
  }),
  "business-registration-test-data-generator": rec({
    fields: "company,industry,province",
    what: ["business registration test records", "កំណត់ត្រាចុះបញ្ជីអាជីវកម្មសាកល្បង"],
    related: ["fake-company-generator", "company-profile-generator", "contract-test-data-generator"],
    name: "business-registrations",
    synthetic: true,
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "reg");
        return {
          registrationNo: `TEST-REG-${x.chars(8, "0123456789")}`,
          taxId: `TEST-TIN-${x.chars(9, "0123456789")}`,
          ...r,
          registeredOn: isoDate(run.anchor - x.int(30, 3650) * DAY),
          status: x.pick(["active", "active", "dormant", "dissolved"]),
          note: notice("Synthetic test number, not registered with any authority", "លេខសាកល្បងដែលមិនបានចុះបញ្ជីជាមួយអាជ្ញាធរណាមួយ"),
        };
      }),
  }),
  "business-industry-generator": rec({
    fields: "industry",
    what: ["business industries", "វិស័យអាជីវកម្ម"],
    related: ["business-name-generator", "company-profile-generator", "department-generator"],
    name: "industries",
  }),
  "department-generator": rec({
    fields: "id,department,head:fullName,headcount:int(3;120),budget:decimal(10000;900000;0)",
    what: ["departments", "នាយកដ្ឋាន"],
    related: ["employee-generator", "organization-structure-generator", "job-position-generator"],
    name: "departments",
  }),
  "employee-generator": rec({
    fields: "employeeId,fullName,gender,email,phone,department,jobTitle,hireDate,salary",
    what: ["employees", "និយោជិត"],
    related: ["employee-directory-generator", "payroll-test-data-generator", "salary-test-data-generator"],
    name: "employees",
    synthetic: true,
    post: (rows) => rows.map((r) => ({ ...r, currency: "USD", salaryPeriod: "monthly" })),
  }),
  "employee-directory-generator": rec({
    fields: "employeeId,fullName,jobTitle,department,email,phone,city",
    what: ["employee directories", "ទីតាំងបញ្ជីនិយោជិត"],
    related: ["employee-generator", "organization-structure-generator", "contact-list-generator"],
    name: "directory",
    synthetic: true,
  }),
  "organization-structure-generator": rec({
    fields: "id,jobTitle,department,name:fullName",
    what: ["organization charts", "ដ្យាក្រាមអង្គការ"],
    related: ["hierarchical-data-generator", "department-generator", "employee-directory-generator"],
    name: "org-chart",
    post: (rows, run) =>
      rows.map((r, i) => ({
        id: i + 1,
        managerId: i === 0 ? null : rr(run, i, "mgr").int(1, Math.max(1, Math.floor(i / 2) || 1)),
        name: r.name,
        title: i === 0 ? "Chief Executive" : r.jobTitle,
        department: r.department,
      })),
  }),
  "job-position-generator": rec({
    fields:
      "positionId:seq(1),title:jobTitle,department,level:pick(junior;mid;senior;lead;manager),openings:int(1;5),salaryMin:int(300;1200),type:pick(full-time;part-time;contract)",
    what: ["job positions", "តំណែងការងារ"],
    related: ["job-title-generator", "department-generator", "salary-test-data-generator"],
    name: "positions",
  }),
  "salary-test-data-generator": rec({
    fields: "employeeId,fullName,jobTitle",
    what: ["salary test data", "ទិន្នន័យសាកល្បងប្រាក់ខែ"],
    related: ["payroll-test-data-generator", "employee-generator", "job-position-generator"],
    name: "salaries",
    synthetic: true,
    post: (rows, run) =>
      rows.map((r, i) => {
        const base = rr(run, i, "sal").int(250, 3000);
        return { ...r, currency: "USD", baseSalary: base, allowance: r2(base * 0.1), annualTotal: r2(base * 13.3) };
      }),
  }),
  "attendance-data-generator": rec({
    fields: "employeeId,fullName",
    count: 20,
    what: ["attendance records", "កំណត់ត្រាវត្តមាន"],
    related: ["student-attendance-generator", "payroll-test-data-generator", "random-schedule-generator"],
    name: "attendance",
    synthetic: true,
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "att");
        const inM = x.int(7 * 60 + 30, 9 * 60 + 15);
        const out = inM + x.int(7 * 60, 9 * 60 + 30);
        const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
        return {
          ...r,
          date: isoDate(run.anchor - x.int(1, 30) * DAY),
          checkIn: hm(inM),
          checkOut: hm(out),
          status: inM > 9 * 60 ? "late" : "on-time",
          hours: r2((out - inM) / 60),
        };
      }),
  }),
  "payroll-test-data-generator": rec({
    fields: "employeeId,fullName,department",
    what: ["payroll test data", "ទិន្នន័យសាកល្បងបើកប្រាក់ខែ"],
    related: ["salary-test-data-generator", "attendance-data-generator", "employee-generator"],
    name: "payroll",
    synthetic: true,
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "pay");
        const gross = x.int(300, 3500);
        const nssf = r2(gross * 0.026);
        const tax = r2(Math.max(0, gross - 400) * 0.1);
        return {
          ...r,
          period: `${new Date(run.anchor).getUTCFullYear()}-${String(x.int(1, 12)).padStart(2, "0")}`,
          gross,
          socialSecurity: nssf,
          incomeTax: tax,
          net: r2(gross - nssf - tax),
          currency: "USD",
        };
      }),
  }),
  "supplier-data-generator": rec({
    fields:
      "supplierId:seq(1),company,contact:fullName,email:companyEmail,phone,address,country,paymentTerms:pick(net15;net30;net45;prepaid),rating:rating",
    what: ["suppliers", "អ្នកផ្គត់ផ្គង់"],
    related: ["vendor-data-generator", "partner-data-generator", "purchase-order-generator"],
    name: "suppliers",
  }),
  "vendor-data-generator": rec({
    fields: "vendorId:seq(1),company,category,contact:fullName,email:companyEmail,phone,status:pick(active;onboarding;suspended)",
    what: ["vendors", "អ្នកលក់"],
    related: ["supplier-data-generator", "partner-data-generator", "expense-data-generator"],
    name: "vendors",
  }),
  "partner-data-generator": rec({
    fields:
      "partnerId:seq(1),company,industry,tier:pick(bronze;silver;gold;platinum),contact:fullName,email:companyEmail,since:pastDate(2000)",
    what: ["business partners", "ដៃគូអាជីវកម្ម"],
    related: ["supplier-data-generator", "vendor-data-generator", "crm-test-data-generator"],
    name: "partners",
  }),
  "contract-test-data-generator": rec({
    fields: "contractNo:seq(1),partyA:company,partyB:otherCompany,signedOn:pastDate(700)",
    what: ["contract test records", "កំណត់ត្រាកិច្ចសន្យាសាកល្បង"],
    related: ["business-registration-test-data-generator", "invoice-data-generator", "supplier-data-generator"],
    name: "contracts",
    synthetic: true,
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "ct");
        return {
          contractNo: `CT-${String(i + 1).padStart(5, "0")}`,
          partyA: r.partyA,
          partyB: r.partyB,
          signedOn: r.signedOn,
          termMonths: x.pick([6, 12, 24, 36]),
          value: r2(x.float(1000, 250000)),
          currency: "USD",
          status: x.pick(["draft", "active", "active", "expired"]),
          note: notice("Synthetic test contract, not a legal document", "កិច្ចសន្យាសាកល្បងនេះគ្មានអានុភាពផ្លូវច្បាប់ទេ"),
        };
      }),
  }),
  "invoice-data-generator": rec({
    fields: "customer:company,email:companyEmail,issued:pastDate(120)",
    count: 5,
    what: ["invoices with line items", "វិក្កយបត្រជាមួយបន្ទាត់ទំនិញ"],
    related: ["receipt-data-generator", "purchase-order-generator", "sales-order-generator"],
    name: "invoices",
    post: (rows, run) =>
      rows.map((r, i) => {
        const lines = items(run, i);
        const t = totals(lines);
        return {
          invoiceNo: `INV-${new Date(run.anchor).getUTCFullYear()}-${String(i + 1).padStart(5, "0")}`,
          customer: r.customer,
          email: r.email,
          issued: r.issued,
          due: isoDate(Date.parse(String(r.issued)) + 30 * DAY),
          currency: "USD",
          items: lines,
          ...t,
          status: rr(run, i, "st").pick(["draft", "sent", "paid", "overdue"]),
        };
      }),
  }),
  "receipt-data-generator": rec({
    fields: "store:company,cashier:fullName,date:pastDate(60)",
    count: 5,
    what: ["receipts", "បង្កាន់ដៃ"],
    related: ["invoice-data-generator", "sales-order-generator", "payment-test-data-generator"],
    name: "receipts",
    post: (rows, run) =>
      rows.map((r, i) => {
        const lines = items(run, i, 5);
        const t = totals(lines, 0.1);
        return {
          receiptNo: `RC-${String(i + 1).padStart(6, "0")}`,
          store: r.store,
          cashier: r.cashier,
          date: r.date,
          items: lines,
          ...t,
          paymentMethod: rr(run, i, "pm").pick(["cash", "card", "mobile-wallet"]),
        };
      }),
  }),
  "purchase-order-generator": rec({
    fields: "supplier:company,buyer:fullName,orderDate:pastDate(90)",
    count: 5,
    what: ["purchase orders", "ការបញ្ជាទិញ"],
    related: ["sales-order-generator", "supplier-data-generator", "invoice-data-generator"],
    name: "purchase-orders",
    post: (rows, run) =>
      rows.map((r, i) => {
        const lines = items(run, i);
        return {
          poNumber: `PO-${String(i + 1).padStart(5, "0")}`,
          supplier: r.supplier,
          buyer: r.buyer,
          orderDate: r.orderDate,
          expectedDelivery: isoDate(Date.parse(String(r.orderDate)) + 14 * DAY),
          items: lines,
          ...totals(lines, 0),
          status: rr(run, i, "po").pick(["open", "approved", "received", "closed"]),
        };
      }),
  }),
  "sales-order-generator": rec({
    fields: "customer:fullName,email,orderDate:pastDate(90),city,country",
    count: 5,
    what: ["sales orders", "ការបញ្ជាទិញលក់"],
    related: ["purchase-order-generator", "customer-order-generator", "invoice-data-generator"],
    name: "sales-orders",
    post: (rows, run) =>
      rows.map((r, i) => {
        const lines = items(run, i);
        return {
          soNumber: `SO-${String(i + 1).padStart(5, "0")}`,
          ...r,
          items: lines,
          ...totals(lines),
          status: rr(run, i, "so").pick(["new", "paid", "shipped", "delivered"]),
        };
      }),
  }),
  "expense-data-generator": rec({
    fields:
      "expenseId:seq(1),employee:fullName,category:pick(travel;meals;software;office;training;fuel),date:pastDate(120),vendor:company",
    what: ["expense claims", "ពាក្យសុំចំណាយ"],
    related: ["vendor-data-generator", "payroll-test-data-generator", "invoice-data-generator"],
    name: "expenses",
    post: (rows, run) =>
      rows.map((r, i) => ({
        ...r,
        amount: r2(rr(run, i, "ex").float(3, 900)),
        currency: "USD",
        status: rr(run, i, "xs").pick(["submitted", "approved", "reimbursed", "rejected"]),
      })),
  }),
  "inventory-data-generator": rec({
    fields: "sku,product,category,brand,warehouse:city,onHand:stock,reorderLevel:int(5;50),unitCost:price,lastCounted:pastDate(90)",
    what: ["inventory records", "កំណត់ត្រាសារពើភ័ណ្ឌ"],
    related: ["product-stock-generator", "product-data-generator", "supplier-data-generator"],
    name: "inventory",
    init: () => ({ pairInventoryFields: true }),
  }),
  "crm-test-data-generator": rec({
    fields:
      "leadId:seq(1),fullName,company,email,phone,source:pick(web;referral;event;ads;partner),stage:pick(new;contacted;qualified;proposal;won;lost),owner:otherName,created:pastDate(200)",
    what: ["CRM leads and contacts", "អតិថិជនសក្តានុពល និងទំនាក់ទំនង CRM"],
    related: ["fake-customer-generator", "contact-list-generator", "partner-data-generator"],
    name: "crm",
    synthetic: true,
    post: (rows, run) => rows.map((r, i) => ({ ...r, dealValue: r2(rr(run, i, "deal").float(500, 90000)) })),
  }),

  // ---- e-commerce
  "product-data-generator": rec({
    fields: "sku,name:product,brand,category,price,discount,rating,stock,color,size,imageUrl",
    what: ["products", "ផលិតផល"],
    related: ["product-catalog-generator", "product-name-generator", "product-variant-generator"],
    name: "products",
    init: () => ({ pairInventoryFields: true }),
  }),
  "product-name-generator": rec({
    fields: "name:product",
    what: ["product names", "ឈ្មោះផលិតផល"],
    related: ["product-data-generator", "product-brand-generator", "product-description-generator"],
    name: "product-names",
  }),
  "product-description-generator": rec({
    fields: "name:product,description",
    what: ["product descriptions", "ការពិពណ៌នាផលិតផល"],
    related: ["product-name-generator", "random-description-generator", "product-specification-generator"],
    name: "product-descriptions",
  }),
  "product-category-generator": rec({
    fields: "category",
    what: ["product categories", "ប្រភេទផលិតផល"],
    related: ["product-brand-generator", "product-data-generator", "product-catalog-generator"],
    name: "categories",
  }),
  "product-brand-generator": rec({
    fields: "brand",
    what: ["product brands", "ម៉ាកផលិតផល"],
    related: ["product-category-generator", "product-name-generator", "product-data-generator"],
    name: "brands",
  }),
  "product-sku-generator": rec({
    fields: "sku,name:product",
    what: ["product SKUs", "SKU ផលិតផល"],
    related: ["product-data-generator", "product-stock-generator", "inventory-data-generator"],
    name: "skus",
  }),
  "product-price-generator": rec({
    fields: "name:product,price,currency:pick(USD;KHR;EUR)",
    what: ["product prices", "តម្លៃផលិតផល"],
    related: ["product-discount-generator", "product-data-generator", "currency-amount-generator"],
    name: "prices",
  }),
  "product-discount-generator": rec({
    fields: "name:product,price",
    what: ["product discounts", "ការបញ្ចុះតម្លៃផលិតផល"],
    related: ["coupon-code-generator", "promotion-data-generator", "product-price-generator"],
    name: "discounts",
    post: (rows, run) =>
      rows.map((r, i) => {
        const pct = rr(run, i, "d").pick([5, 10, 15, 20, 30, 50]);
        return { ...r, discountPercent: pct, salePrice: r2(Number(r.price) * (1 - pct / 100)) };
      }),
  }),
  "product-rating-generator": rec({
    fields: "name:product,rating,votes:int(1;5000)",
    what: ["product ratings", "ការវាយតម្លៃផលិតផល"],
    related: ["product-review-generator", "movie-rating-generator", "product-data-generator"],
    name: "ratings",
  }),
  "product-review-generator": rec({
    fields: "reviewId:seq(1),product,reviewer:fullName,rating:int(1;5),title,comment:review,date:pastDate(400)",
    what: ["product reviews", "ការពិនិត្យផលិតផល"],
    related: ["random-review-generator", "product-rating-generator", "movie-review-generator"],
    name: "reviews",
  }),
  "product-image-url-generator": rec({
    fields: "product,image:imageUrl,thumb:imageUrl",
    what: ["product image URLs", "URL រូបភាពផលិតផល"],
    related: ["movie-poster-url-generator", "random-image-url-generator", "product-data-generator"],
    name: "image-urls",
    refs: ["rfc2606"],
  }),
  "product-variant-generator": rec({
    fields: "name:product,sku",
    what: ["product variants", "ជម្រើសផលិតផល"],
    related: ["product-attribute-generator", "product-data-generator", "product-stock-generator"],
    name: "variants",
    post: (rows, run) =>
      rows.flatMap((r, i) => {
        const x = rr(run, i, "var");
        return ["S", "M", "L"].map((size, k) => ({
          product: r.name,
          variantSku: `${r.sku}-${size}`,
          size,
          color: x.pick(["Red", "Blue", "Black", "White"]),
          price: r2(x.float(5, 200) + k * 2),
          stock: x.int(0, 100),
        }));
      }),
  }),
  "product-attribute-generator": rec({
    fields: "name:product,color,size,material:pick(cotton;steel;plastic;wood;glass;leather),weightKg:decimal(0.1;8;2),origin:country",
    what: ["product attributes", "គុណលក្ខណៈផលិតផល"],
    related: ["product-specification-generator", "product-variant-generator", "product-data-generator"],
    name: "attributes",
  }),
  "product-specification-generator": rec({
    fields: "name:product,brand",
    what: ["product specifications", "លក្ខណៈបច្ចេកទេសផលិតផល"],
    related: ["product-attribute-generator", "product-description-generator", "product-data-generator"],
    name: "specifications",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "spec");
        return {
          name: r.name,
          brand: r.brand,
          specs: {
            weightKg: r2(x.float(0.1, 9)),
            widthCm: x.int(5, 80),
            heightCm: x.int(2, 120),
            warrantyMonths: x.pick([6, 12, 24]),
            powerW: x.pick([0, 5, 10, 60]),
          },
        };
      }),
  }),
  "product-stock-generator": rec({
    fields: "sku,name:product,warehouse:city,onHand:stock,reserved:int(0;20),reorderLevel:int(5;50)",
    what: ["product stock levels", "កម្រិតស្តុកផលិតផល"],
    related: ["inventory-data-generator", "product-sku-generator", "product-variant-generator"],
    name: "stock",
  }),
  "product-catalog-generator": rec({
    fields: "sku,name:product,category,brand,price,rating,stock,imageUrl",
    count: 50,
    what: ["product catalogs", "កាតាឡុកផលិតផល"],
    related: ["product-data-generator", "e-commerce-dataset-generator", "product-category-generator"],
    name: "catalog",
    init: () => ({ pairInventoryFields: true }),
  }),
  "shopping-cart-data-generator": rec({
    fields: "customer:fullName,email",
    count: 3,
    what: ["shopping carts", "កន្ត្រកទិញទំនិញ"],
    related: ["wishlist-data-generator", "customer-order-generator", "coupon-code-generator"],
    name: "carts",
    post: (rows, run) =>
      rows.map((r, i) => {
        const lines = items(run, i, 5);
        return {
          cartId: `cart-${i + 1}`,
          ...r,
          items: lines,
          ...totals(lines, 0),
          updated: isoDate(run.anchor - rr(run, i, "cu").int(0, 10) * DAY),
        };
      }),
  }),
  "wishlist-data-generator": rec({
    fields: "customer:fullName",
    count: 3,
    what: ["wishlists", "បញ្ជីប្រាថ្នា"],
    related: ["shopping-cart-data-generator", "watchlist-data-generator", "product-data-generator"],
    name: "wishlists",
    post: (rows, run) =>
      rows.map((r, i) => ({
        wishlistId: `wl-${i + 1}`,
        customer: r.customer,
        items: items(run, i, 6).map((l) => ({ sku: l.sku, product: l.description, price: l.unitPrice })),
      })),
  }),
  "customer-order-generator": rec({
    fields: "customer:fullName,email,city,country",
    count: 5,
    what: ["customer orders", "ការបញ្ជាទិញរបស់អតិថិជន"],
    related: ["order-item-generator", "order-status-generator", "sales-order-generator"],
    name: "orders",
    post: (rows, run) =>
      rows.map((r, i) => {
        const lines = items(run, i);
        return {
          orderId: `ORD-${String(i + 1).padStart(6, "0")}`,
          ...r,
          placed: isoDate(run.anchor - rr(run, i, "op").int(0, 90) * DAY),
          items: lines,
          ...totals(lines),
          status: rr(run, i, "os").pick(["pending", "paid", "processing", "shipped", "delivered", "cancelled"]),
        };
      }),
  }),
  "order-item-generator": rec({
    fields: "orderId:seq(1),sku,product,quantity,unitPrice:price(1;300),discount",
    what: ["order items", "ធាតុការបញ្ជាទិញ"],
    related: ["customer-order-generator", "shopping-cart-data-generator", "product-data-generator"],
    name: "order-items",
    post: (rows) => rows.map((r) => ({ ...r, lineTotal: r2(Number(r.quantity) * Number(r.unitPrice) * (1 - Number(r.discount) / 100)) })),
  }),
  "order-status-generator": rec({
    fields: "orderId:seq(1),status:orderStatus,updated:datetime",
    what: ["order statuses", "ស្ថានភាពការបញ្ជាទិញ"],
    related: ["customer-order-generator", "payment-status-generator", "shipping-tracking-test-data-generator"],
    name: "order-statuses",
  }),
  "shipping-address-generator": {
    ...shippingRecords,
    run: (options, input) =>
      shippingRecords.run(
        options.raw.fields === LEGACY_SHIPPING_FIELDS ? new Opts({ ...options.raw, fields: SHIPPING_FIELDS }) : options,
        input,
      ),
  },
  "shipping-tracking-test-data-generator": rec({
    fields: "trackingNo,carrier",
    what: ["shipping tracking events", "ព្រឹត្តិការណ៍តាមដានដឹកជញ្ជូន"],
    related: ["delivery-data-generator", "order-status-generator", "customer-order-generator"],
    name: "tracking",
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "trk");
        const steps = ["label created", "picked up", "in transit", "out for delivery", "delivered"].slice(0, x.int(2, 5));
        return {
          trackingNo: r.trackingNo,
          carrier: r.carrier,
          events: steps.map((s, k) => ({
            status: s,
            at: `${isoDate(run.anchor - (steps.length - k) * DAY)}T09:00:00Z`,
            location: x.pick(["Phnom Penh Hub", "Siem Reap Depot", "Sihanoukville Port", "Battambang Depot"]),
          })),
        };
      }),
  }),
  "delivery-data-generator": rec({
    fields:
      "deliveryId:seq(1),orderId:int(1;999),carrier,driver:fullName,status:pick(scheduled;on-route;delivered;failed),eta:futureDate(14),address",
    what: ["deliveries", "ការដឹកជញ្ជូន"],
    related: ["shipping-tracking-test-data-generator", "shipping-address-generator", "order-status-generator"],
    name: "deliveries",
  }),
  "coupon-code-generator": rec({
    fields: "code:coupon,discount,validUntil:futureDate(90)",
    what: ["coupon codes", "កូដគូប៉ុង"],
    related: ["promotion-data-generator", "product-discount-generator", "refund-test-data-generator"],
    name: "coupons",
    post: (rows) => rows.map((r) => ({ code: r.code, discountPercent: r.discount, validUntil: r.validUntil })),
  }),
  "promotion-data-generator": rec({
    fields: "promoId:seq(1),title,code:coupon,discount,start:pastDate(30),end:futureDate(60),category",
    what: ["promotions", "ការផ្សព្វផ្សាយ"],
    related: ["coupon-code-generator", "product-discount-generator", "random-slogan-generator"],
    name: "promotions",
  }),
  "refund-test-data-generator": rec({
    fields: "orderId:int(1;9999),customer:fullName",
    what: ["refund test records", "កំណត់ត្រាសងប្រាក់វិញសាកល្បង"],
    related: ["customer-order-generator", "payment-test-data-generator", "payment-status-generator"],
    name: "refunds",
    synthetic: true,
    post: (rows, run) =>
      rows.map((r, i) => {
        const x = rr(run, i, "rf");
        return {
          refundId: `RF-${String(i + 1).padStart(6, "0")}`,
          ...r,
          amount: r2(x.float(2, 400)),
          reason: x.pick(["damaged", "wrong item", "late delivery", "changed mind"]),
          status: x.pick(["requested", "approved", "refunded", "rejected"]),
          requested: isoDate(run.anchor - x.int(0, 60) * DAY),
        };
      }),
  }),
  "e-commerce-dataset-generator": {
    ...rec({
      fields: "sku,name:product,price",
      what: ["a complete shop dataset", "សំណុំទិន្នន័យហាងពេញលេញ"],
      related: ["product-catalog-generator", "customer-order-generator", "multi-table-dataset-generator"],
      name: "ecommerce",
    }),
    run: (o) => {
      const run = startShop(o);
      return run;
    },
  },
};

function startShop(o: Opts) {
  const run = startRun(o, { count: 10, format: "json" });
  const products = makeRows(run, "id:seq(1),sku,name:product,category,brand,price,stock").map((r) => r as Row);
  const customers = makeRows({ ...run, rng: run.rng.fork("c") }, "id:seq(1),name:fullName,email,city,country");
  const orders = Array.from({ length: Math.max(1, run.count) }, (_, i) => {
    const x = run.rng.fork(`o${i}`);
    const lines = Array.from({ length: x.int(1, 4) }, () => {
      const p = products[x.int(0, products.length - 1)];
      const q = x.int(1, 5);
      return { productId: p.id, quantity: q, unitPrice: p.price, lineTotal: r2(q * Number(p.price)) };
    });
    return {
      id: i + 1,
      customerId: x.int(1, customers.length),
      placed: isoDate(run.anchor - x.int(0, 90) * DAY),
      status: x.pick(["pending", "paid", "shipped", "delivered"]),
      items: lines,
      total: r2(lines.reduce((a, l) => a + l.lineTotal, 0)),
    };
  });
  return text(
    JSON.stringify({ products, customers, orders }, null, 2),
    "ecommerce.json",
    { seed: run.seed, products: products.length, customers: customers.length, orders: orders.length },
    "application/json",
  );
}
