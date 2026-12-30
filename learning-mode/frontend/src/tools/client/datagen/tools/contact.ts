/* Contact & Address Generators: emails, phone numbers (Cambodia and international) and addresses down to commune and village. */
import { fieldList, list, records, type Body } from "./build";
import { sel, makeRows, type DgOption } from "../core/spec";
import { CHARSETS } from "./random";

const domainOpt = (def = "example.com"): DgOption => ({ name: "domain", type: "text", default: def });

export const contactTools: Record<string, Body> = {
  "fake-email-generator": records({
    fields: "fullName,email,companyEmail",
    what: ["fake email addresses", "អាសយដ្ឋានអ៊ីមែលក្លែងក្លាយ"],
    related: ["random-email-generator", "email-address-list-generator", "invalid-email-generator"],
    refs: ["rfc2606"],
    name: "emails",
    synthetic: true,
  }),
  "random-email-generator": list({
    extra: [domainOpt(), { name: "length", type: "number", default: 10, min: 3, max: 64 }],
    what: ["random email addresses", "អាសយដ្ឋានអ៊ីមែលចៃដន្យ"],
    gen: (run) =>
      `${run.rng.chars(run.o.int("length", 10, 3, 64), CHARSETS.lower + CHARSETS.digits)}@${run.o.str("domain", "example.com")}`,
    refs: ["rfc2606"],
    related: ["fake-email-generator", "email-address-list-generator", "invalid-email-generator"],
    samples: [
      { count: 4, seed: "demo", domain: "example.com", length: 10 },
      { count: 4, seed: "test", domain: "example.org", length: 6, format: "json" },
    ],
    name: "random-emails",
  }),
  "email-address-list-generator": list({
    extra: [domainOpt(), sel("style", ["name", "random"], "name")],
    locale: true,
    what: ["a list of email addresses", "បញ្ជីអាសយដ្ឋានអ៊ីមែល"],
    gen: () => "",
    finish: (_v, run) => {
      const dom = run.o.str("domain", "example.com") ?? "example.com";
      if (run.o.str("style", "name") === "random")
        return Array.from({ length: run.count }, () => `${run.rng.chars(10, CHARSETS.lower + CHARSETS.digits)}@${dom}`);
      return makeRows(run, "e:email").map((r) => String(r.e).replace(/@.*$/, `@${dom}`));
    },
    refs: ["rfc2606"],
    related: ["fake-email-generator", "random-email-generator", "contact-list-generator"],
    samples: [
      { count: 5, seed: "demo", domain: "example.com", style: "name" },
      { count: 5, seed: "khmer", locale: "kh", domain: "example.org", style: "name", format: "csv" },
    ],
    name: "email-list",
  }),
  "phone-number-generator": fieldList("phone", {
    what: ["phone numbers", "លេខទូរស័ព្ទ"],
    related: ["mobile-number-generator", "international-phone-number-generator", "cambodia-phone-number-generator"],
    name: "phones",
  }),
  "mobile-number-generator": fieldList("mobile", {
    what: ["mobile numbers", "លេខទូរស័ព្ទចល័ត"],
    related: ["phone-number-generator", "cambodia-phone-number-generator", "telephone-number-generator"],
    name: "mobiles",
  }),
  "telephone-number-generator": fieldList("landline", {
    what: ["landline numbers", "លេខទូរស័ព្ទផ្ទះ"],
    related: ["phone-number-generator", "fax-number-generator", "mobile-number-generator"],
    name: "landlines",
  }),
  "fax-number-generator": fieldList("fax", {
    what: ["fax numbers", "លេខទូរសារ"],
    related: ["telephone-number-generator", "phone-number-generator", "company-profile-generator"],
    name: "faxes",
  }),
  "international-phone-number-generator": fieldList("intlPhone", {
    what: ["international phone numbers", "លេខទូរស័ព្ទអន្តរជាតិ"],
    related: ["phone-number-generator", "country-code-generator", "invalid-phone-number-generator"],
    name: "intl-phones",
  }),
  "cambodia-phone-number-generator": records({
    fields: "mobile:khMobile,international:khPhone,landline:landline",
    forceLoc: "kh",
    what: ["Cambodian phone numbers", "លេខទូរស័ព្ទកម្ពុជា"],
    related: ["mobile-number-generator", "phone-number-generator", "cambodia-address-generator"],
    name: "cambodia-phones",
    synthetic: true,
  }),
  "country-code-generator": records({
    fields: "country,countryIso2,countryIso3,countryCode",
    what: ["country calling codes", "កូដហៅប្រទេស"],
    related: ["country-calling-code-generator", "country-iso-code-generator", "international-phone-number-generator"],
    refs: ["iso3166"],
    name: "country-codes",
  }),
  "address-generator": records({
    fields: "address,city,postalCode,country",
    what: ["addresses", "អាសយដ្ឋាន"],
    related: ["street-address-generator", "cambodia-address-generator", "international-address-generator"],
    name: "addresses",
    synthetic: true,
  }),
  "street-address-generator": fieldList("streetAddress", {
    what: ["street addresses", "អាសយដ្ឋានផ្លូវ"],
    related: ["address-generator", "street-name-generator", "house-number-generator"],
    name: "street-addresses",
  }),
  "street-name-generator": fieldList("streetName", {
    what: ["street names", "ឈ្មោះផ្លូវ"],
    related: ["street-address-generator", "house-number-generator", "address-generator"],
    name: "street-names",
  }),
  "house-number-generator": fieldList("houseNumber", {
    what: ["house numbers", "លេខផ្ទះ"],
    related: ["street-address-generator", "apartment-number-generator", "address-generator"],
    name: "house-numbers",
  }),
  "apartment-number-generator": fieldList("apartment", {
    what: ["apartment numbers", "លេខបន្ទប់"],
    related: ["house-number-generator", "street-address-generator", "address-generator"],
    name: "apartments",
  }),
  "city-generator": fieldList("city", {
    what: ["cities", "ទីក្រុង"],
    related: ["province-generator", "random-city-generator", "address-generator"],
    name: "cities",
  }),
  "province-generator": fieldList("province", {
    what: ["Cambodian provinces", "ខេត្តកម្ពុជា"],
    related: ["district-generator", "commune-generator", "cambodia-address-generator"],
    name: "provinces",
  }),
  "state-generator": fieldList("state", {
    what: ["states", "រដ្ឋ"],
    related: ["province-generator", "city-generator", "zip-code-generator"],
    name: "states",
  }),
  "district-generator": fieldList("district", {
    what: ["districts", "ស្រុក/ខណ្ឌ"],
    related: ["province-generator", "commune-generator", "village-generator"],
    name: "districts",
  }),
  "commune-generator": fieldList("commune", {
    what: ["communes", "ឃុំ/សង្កាត់"],
    related: ["district-generator", "village-generator", "cambodia-address-generator"],
    name: "communes",
  }),
  "village-generator": fieldList("village", {
    what: ["villages", "ភូមិ"],
    related: ["commune-generator", "district-generator", "cambodia-location-generator"],
    name: "villages",
  }),
  "postal-code-generator": fieldList("postalCode", {
    what: ["postal codes", "លេខកូដប្រៃសណីយ៍"],
    related: ["zip-code-generator", "address-generator", "cambodia-address-generator"],
    name: "postal-codes",
  }),
  "zip-code-generator": fieldList("zip", {
    what: ["ZIP codes", "លេខកូដ ZIP"],
    related: ["postal-code-generator", "state-generator", "international-address-generator"],
    name: "zip-codes",
  }),
  "country-generator": fieldList("country", {
    what: ["countries", "ប្រទេស"],
    related: ["country-code-generator", "random-country-generator", "nationality-generator"],
    name: "countries",
  }),
  "cambodia-address-generator": records({
    fields: "address:cambodiaAddress,province,district,commune,village,postalCode",
    locale: "kh",
    what: ["Cambodian addresses", "អាសយដ្ឋានកម្ពុជា"],
    related: ["province-generator", "commune-generator", "international-address-generator"],
    name: "cambodia-addresses",
    synthetic: true,
  }),
  "international-address-generator": records({
    fields: "address:intlAddress,city,state,zip,country",
    what: ["international addresses", "អាសយដ្ឋានអន្តរជាតិ"],
    related: ["address-generator", "cambodia-address-generator", "zip-code-generator"],
    name: "intl-addresses",
    synthetic: true,
  }),
  "contact-list-generator": records({
    fields: "contactId:seq(1),fullName,email,phone,address,company",
    what: ["contact lists", "បញ្ជីទំនាក់ទំនង"],
    related: ["email-address-list-generator", "fake-customer-generator", "emergency-contact-generator"],
    name: "contacts",
    synthetic: true,
  }),
};
