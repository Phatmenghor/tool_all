# Khmer Report Views — Calculators, Unit Converters & Data Formats (Antigravity Worker)

Date: 2026-12-28
Worker: `antigravity` (read/search/edit only; no terminal commands or scripts executed)

## Files Edited

1. `learning-mode/frontend/src/i18n/messages/parts/option-terms.en.json` (+139 keys under `categoryText`: 90 heading/engine-term keys + 49 `report_*` sentence keys)
2. `learning-mode/frontend/src/i18n/messages/parts/option-terms.kh.json` (+139 matching Khmer entries under `categoryText`)
3. `learning-mode/frontend/src/components/tools/report-text.ts` (+49 sentence patterns in `SENTENCES`, plus `SPAN("months")`)
4. `docs/parallel/reports/A-khmer-antigravity.md` (this report)

Scope audited: all **49 tools** across the three subcategories defined in `V56__category_hierarchy.sql`, `V60__yaml_tools.sql`, and `docs/report/inventory.jsonl`:
- **Calculators** (`calculators`): 10 tools (`src/tools/client/calculator/*.ts`)
- **Unit Converters** (`unit-converters`): 8 tools (`src/tools/client/units/index.ts` + `unit-data.json`)
- **Data Formats** (`data-formats`): 29 primary tools (`src/tools/client/dev/data.ts`, `src/tools/client/json/convert.ts`) + 2 linked YAML tools (`src/tools/client/yaml/tools/convert/structured.ts`)

---

## 1. Calculators (10 tools)

Engine directory: `learning-mode/frontend/src/tools/client/calculator/`. All 10 have `reportStyleFor(slug).friendly === true`.

### 1.1 `scientific-calculator` (`calculator/math.ts`)
- **Report keys**: `expression` (existing in `en.json`/`kh.json`), `angleUnit` (**added** `angle_unit`), `answer` (existing in `option-terms`), `isWholeNumber` (**added** `is_whole_number`).
- **Fixed values/sentences**: `"degrees"` (**added** `report_degrees`), `"radians"` (**added** `report_radians`).

### 1.2 `percentage-calculator` (`calculator/math.ts`)
- **Report keys**: `question`, `answer`, `resultValue`, `difference`, `direction` (all existing in `option-terms`).
- **Fixed values/sentences**:
  - Existing in `report-text.ts`: `report_percent_of`, `report_what_percent`, `report_percent_change`, `report_percent_increase`, `report_percent_decrease`, `report_percent_whole`, `report_no_change`.
  - **Added**: `"increase"` (`report_increase`), `"decrease"` (`report_decrease`).

### 1.3 `loan-emi-calculator` (`calculator/finance.ts`)
- **Report keys (top-level)**: `loanAmount` (existing in `en.json`/`kh.json`), `schedule` (existing in `en.json`/`kh.json`); **added**: `monthly_payment`, `total_interest`, `total_payment`, `interest_share`, `months_to_pay`, `payoff_time`, `extra_payment`, `interest_saved`, `months_saved`.
- **Table columns (`schedule`)**: `year`, `month`, `principal` (existing in `option-terms` — see caveat below); **added**: `payment`, `interest`, `balance`.
- **Fixed sentences (`payoffTime` via `yearsText`)**:
  - Existing: `SPAN("years")` (`N years`).
  - **Added**: `report_span_year_one` (`"1 year"`), `report_span_month_one` (`"1 month"`), `SPAN("months")` / `report_span_months` (`"{{n}} months"`), `report_year_month_1_1` (`"1 year 1 month"`), `report_year_months_1` (`"1 year {{m}} months"`), `report_years_month_1` (`"{{y}} years 1 month"`), `report_years_months` (`"{{y}} years {{m}} months"`).

### 1.4 `mortgage-calculator` (`calculator/finance.ts`)
- **Report keys (top-level)**: `homePrice`, `downPayment`, `loanAmount`, `schedule` (existing in `en.json`/`kh.json`); **added**: `down_payment_percent`, `loan_to_value_percent`, `principal_and_interest`, `property_tax_monthly`, `insurance_monthly`, `hoa_monthly`, `pmi_monthly`, `total_monthly_payment`, `total_of_payments` (plus shared `total_interest`, `payoff_time` above).
- **Table columns (`schedule`)**: `year`, `payment`, `principal`, `interest`, `balance` (shared with `loan-emi-calculator`).
- **Fixed sentences**: `payoffTime` via `yearsText` (shared with `loan-emi-calculator`).

### 1.5 `compound-interest-calculator` (`calculator/finance.ts`)
- **Report keys (top-level)**: `startingAmount`, `months`, `yearByYear` (existing in `en.json`/`kh.json`); **added**: `future_value`, `total_contributions`, `effective_annual_rate_percent`, `compounding` (plus shared `total_interest`).
- **Table columns (`yearByYear`)**: `year` (existing); **added**: `start_balance`, `contributions`, `end_balance` (plus shared `interest`).
- **Fixed values (`compounding`)**: **added** `report_freq_daily`, `report_freq_weekly`, `report_freq_monthly`, `report_freq_quarterly`, `report_freq_semiannually`, `report_freq_annually`.

### 1.6 `discount-calculator` (`calculator/finance.ts`)
- **Report keys**: `originalPrice` (existing in `en.json`/`kh.json`); **added**: `price_after_discount`, `you_save`, `total_discount_percent`, `tax_amount`, `final_price_with_tax`.
- **Fixed sentences**: none.

### 1.7 `sales-tax-vat-calculator` (`calculator/finance.ts`)
- **Report keys**: `mode` (existing in `en.json`/`kh.json`); **added**: `price_before_tax`, `price_with_tax`, `rate_percent` (plus shared `tax_amount`).
- **Fixed sentences (`mode`)**: **added** `"tax added to the price"` (`report_tax_added`), `"tax taken out of the price"` (`report_tax_removed`).

### 1.8 `tip-bill-split-calculator` (`calculator/finance.ts`)
- **Report keys**: `people` (existing in `option-terms`); **added**: `bill`, `tip_percent`, `tip_amount`, `total_with_tip`, `each_person_pays`, `tip_per_person`, `total_paid_after_rounding`, `extra_tip_from_rounding`.
- **Fixed sentences**: none.

### 1.9 `age-calculator` (`calculator/date-edu.ts`)
- **Report keys**: `years`, `months`, `weeks`, `days`, `hours`, `minutes` (existing in `en.json`/`kh.json`); **added**: `birth_date`, `on_date`, `age`, `born_on_a`, `next_birthday`, `days_until_next_birthday`, `next_birthday_weekday`.
- **Fixed sentences**:
  - **Added**: `report_age_ymd` (`"{{y}} years, {{m}} months, {{d}} days"`).
  - Existing: weekdays (`Monday`–`Sunday`) via `engineText` weekday check + `option-terms`.

### 1.10 `bmi-calculator` (`calculator/health.ts`)
- **Report keys (top-level)**: `standard`, `note` (existing in `en.json`/`kh.json`); **added**: `bmi`, `category`, `healthy_weight_range`, `healthy_bmi_range`, `to_reach_healthy`, `ranges`.
- **Table columns (`ranges`)**: **added** `category`, `bmi_from`, `bmi_to`.
- **Fixed values/sentences**:
  - **Added**: `report_bmi_underweight` (`"Underweight"`), `report_bmi_healthy` (`"Healthy weight"`), `report_bmi_overweight` (`"Overweight"`), `report_bmi_obese_1` (`"Obese class I"`), `report_bmi_obese_2` (`"Obese class II"`), `report_bmi_obese_3` (`"Obese class III"`), `report_bmi_asian_pacific` (`"Asian-Pacific"`), `report_weight_range` (`"{{a}} {{ua}} to {{b}} {{ub}}"`), `report_number_range` (`"{{a}} to {{b}}"`), `report_gain_weight` (`"gain about {{n}} {{u}}"`), `report_lose_weight` (`"lose about {{n}} {{u}}"`), `report_bmi_already_healthy` (`"you are already in the healthy range"`), `report_above` (`"above"`), `report_bmi_note` (`"BMI is a screening number only. It does not measure body fat, muscle or health. Ask a doctor for advice."`).
  - Kept as technical acronym: `"WHO"`.

---

## 2. Unit Converters (8 tools)

Engine file: `learning-mode/frontend/src/tools/client/units/index.ts` + `unit-data.json`. All 8 have `reportStyleFor(slug).friendly === true`.

### Shared keys across all 8 unit converters
- **Existing**: `answer`, `summary`, `from`, `to`, `factor` (`option-terms`); `value`, `note` (`en.json`/`kh.json`); `allUnits` columns `unit`, `symbol` (`option-terms`), `value` (`en.json`/`kh.json`).
- **Added**: `quantity`, `converted`, `formula`, `base_unit`, `in_base_unit`, `all_units`.
- **Unit names (`unitName(u)`) & base units**: verified all 104 units across all 8 tools in `unit-data.json` are already present in `en.json`/`kh.json` under `categoryText` (consumed by `tx(...)` inside `units/index.ts`).

### 2.1 `length-distance-converter`
- **Quantity**: `"Length"` (existing in `en.json`/`kh.json`).
- **Extra keys/sentences**: none beyond shared unit keys.

### 2.2 `weight-mass-converter`
- **Quantity**: `"Mass"` (**added** `mass`, used by `tx(...)` in `units/index.ts`).
- **Fixed sentence (`note`)**: **added** `report_unit_mass_note`.

### 2.3 `temperature-converter`
- **Quantity**: `"Temperature"` (existing in `en.json`/`kh.json`).
- **Extra keys**: **added** `landmarks`, plus table columns `point`, `celsius`, `fahrenheit`, `kelvin`.
- **Landmark labels (passed to `tx(...)` in `units/index.ts`)**: **added** `absolute_zero`, `water_freezes`, `room_temperature`, `human_body`, `water_boils_sea_level`.
- **Fixed sentences**: **added** `report_temp_factor` (`factor` text) and `report_formula_then` (`"K = ..., then ..."`).

### 2.4 `area-converter`
- **Quantity**: `"Area"` (existing in `en.json`/`kh.json`).
- **Extra keys/sentences**: none beyond shared unit keys.

### 2.5 `volume-capacity-converter`
- **Quantity**: `"Volume"` (intentionally bypassed in `units/index.ts` `quantityName()` because `en.json` `volume` means loudness; **added** `report_quantity_volume` -> `"មាឌ"` in `report-text.ts` for `KeyValueReport`).
- **Fixed sentence (`note`)**: **added** `report_unit_volume_note`.

### 2.6 `speed-velocity-converter`
- **Quantity**: `"Speed"` (existing in `en.json`/`kh.json`).
- **Fixed sentence (`note`)**: **added** `report_unit_speed_note`.

### 2.7 `data-storage-converter`
- **Quantity**: `"Data size"` (existing in `en.json`/`kh.json`).
- **Extra keys**: `bits` (existing in `option-terms`); **added** `from_standard`, `to_standard`.
- **Standard labels (passed to `tx(...)` in `units/index.ts`)**: **added** `basic_unit`, `iec_binary_powers_of_1_024`, `si_decimal_powers_of_1_000`.
- **Fixed sentence (`note`)**: **added** `report_unit_storage_note`.

### 2.8 `css-typography-unit-converter`
- **Quantity**: `"CSS length"` (**added** `css_length`, used by `tx(...)` in `units/index.ts`).
- **Extra keys**: `context` (existing in `option-terms`).
- **Fixed sentences**: **added** `report_css_context` (`"rem = {{rem}} px, em and % = {{em}} px, viewport = {{vw}} × {{vh}} px"`) and `report_unit_css_note`.

---

## 3. Data Formats (29 primary tools + 2 linked YAML tools)

All 31 have `reportStyleFor(slug).friendly === false`. Only `FileOut` tools (`json-to-excel`, `json-to-pdf`, `json-to-bson`, `json-to-messagepack`) produce `output.json` rendered by `KeyValueReport`; the remaining 27 return `TextOut` (`output.meta` / `output.stats`). Missing `meta` keys and fixed warning sentences were added for completeness.

### 3.1 `FileOut` tools (rendered via `KeyValueReport`)
1. `json-to-excel` (`json/convert.ts`): summary keys `rows`, `columns` (both existing in `option-terms`). No fixed sentences.
2. `json-to-pdf` (`json/convert.ts`): summary keys `pages`, `note` (both existing in `en.json`/`kh.json`). **Added** sentence `report_json_pdf_latin_note`.
3. `json-to-bson` (`json/convert.ts`): summary keys `bytes` (existing in `option-terms`), `hex` (existing in `en.json`/`kh.json`, technical term). No fixed sentences.
4. `json-to-messagepack` (`json/convert.ts`): summary keys `bytes`, `hex` (both existing). No fixed sentences.

### 3.2 `TextOut` tools in `dev/data.ts`
5. `json-to-csv`: meta keys `rows`, `columns` (both existing). No fixed sentences.
6. `csv-to-json`: meta keys `rows`, `columns` (both existing). No fixed sentences.

### 3.3 `TextOut` tools in `json/convert.ts`
7. `json-to-xml`: meta keys `size` (existing), `warnings` (**added** `warnings`). **Added** warning sentence `report_json_xml_warn`.
8. `xml-to-json`: meta key `warnings` (**added**). **Added** warning sentence `report_xml_json_warn`.
9. `excel-to-json`: meta keys `rows`, `sheets` (existing), `sheet` (**added** `sheet`). No fixed sentences.
10. `json-to-html-table`: meta key `rows` (existing). No fixed sentences.
11. `html-table-to-json`: meta keys `rows`, `tables` (both existing in `option-terms`). No fixed sentences.
12. `json-to-markdown`: meta key `rows` (existing). No fixed sentences.
13. `markdown-table-to-json`: meta key `rows` (existing). No fixed sentences.
14. `json-to-toml`: empty meta `{}`. No report keys/sentences.
15. `toml-to-json`: empty meta `{}`. No report keys/sentences.
16. `bson-to-json`: empty meta `{}`. No report keys/sentences.
17. `json-to-jsonl`: meta key `lines` (existing in `option-terms`). No fixed sentences.
18. `jsonl-to-json`: meta keys `items` (**added** `items`), `skipped` (**added** `skipped`). No fixed sentences.
19. `json-to-properties`: meta keys `entries` (**added** `entries`), `warnings` (**added**). **Added** warning sentence `report_json_props_warn`.
20. `properties-to-json`: meta key `entries` (**added**). No fixed sentences.
21. `json-to-env`: meta keys `variables` (existing in `option-terms`), `warnings` (**added**). **Added** warning sentence `report_json_env_warn`.
22. `env-to-json`: meta key `variables` (existing). No fixed sentences.
23. `json-to-text`: meta key `lines` (existing). No fixed sentences.
24. `text-to-json`: empty meta `{}`. No report keys/sentences.
25. `json-to-tsv`: meta keys `rows`, `columns` (existing), `warnings` (**added**). **Added** warning sentence `report_spreadsheet_formula_warn`.
26. `tsv-to-json`: meta key `rows` (existing). No fixed sentences.
27. `json-to-json5`: empty meta `{}`. No report keys/sentences.
28. `json5-to-json`: empty meta `{}`. No report keys/sentences.
29. `messagepack-to-json`: empty meta `{}`. No report keys/sentences.

### 3.4 Linked YAML tools in `data-formats` (`yaml/tools/convert/structured.ts`)
30. `json-to-yaml`: meta key `notes` (existing in `option-terms`; values already localized via `runtimeT("yamlTools.conversion.*")`).
31. `yaml-to-json`: meta keys `documents` (**added** `documents`), `notes` (existing; values already localized via `yamlTools.conversion.*`).

---

## 4. What Stays Unverified / Known Gaps Outside Allowed Files

Because this worker cannot run terminal commands or scripts and may only edit the three target files plus this report, the following remain **unverified** or require follow-up by an integration/UI worker:

1. **No automated checks executed (not verified)**:
   - TypeScript (`tsc --noEmit`), ESLint, Prettier, JSON parse check, `npm run i18n:check`, and Vitest suites (`src/i18n/__tests__/parity.test.ts`, `src/components/tools/__tests__/report-text.test.tsx`, `src/i18n/__tests__/category-text.test.ts`) were **not run**.
   - Real browser rendering in Khmer (`desktop KH` / `phone KH`) was **not run**.
   - Native Khmer speaker review of the new wording has **not** been done.
2. **`KeyValueReport` `CopyBlock` bypass for strings > 90 chars (`key-value-report.tsx`, not edited)**:
   - When `friendly === true` and a string value has `v.length > 90` (for example `bmi-calculator` `note` at 105 chars, `weight-mass-converter` `note` at 106 chars, `speed-velocity-converter` `note` at 114 chars, `data-storage-converter` `note` at 157 chars, `css-typography-unit-converter` `note` at 140 chars), `KeyValueReport` routes the value to `<CopyBlock text={v} ...>` without passing `v` through `engineText(t, v)`. Patterns were still added to `report-text.ts` so `engineText` translates them directly, and shorter notes (`temperature-converter` `factor`, `volume-capacity-converter` `note`, `json-to-pdf` `note` with `friendly=false`) do pass through `engineText`.
3. **`KeyValueReport` `CellValue` table cells (`key-value-report.tsx`, not edited)**:
   - `DataTable` renders cell strings through `CellValue` without calling `engineText(t, text)`, so cell values like `"Underweight"` / `"above"` in `bmi-calculator`'s `ranges` table are not translated inside `KeyValueReport` (though `calc-datetime.tsx`'s custom screen translates them via `screens.calc.v.*`).
4. **Custom screens vs. `KeyValueReport` (`units/index.ts`, `calc-units-color-qr/*.tsx`, not edited)**:
   - In the live workspace, Calculators and Unit Converters render via `workspace/screens/calc-units-color-qr/` (`screens.calc.*` keys in `en.json`/`kh.json`) rather than `KeyValueReport`.
   - In `units/index.ts`, the 6 long notes/factors (> 48-char slug) are passed to `tx(...)` which hashes the full English text via `categoryTextKey()`'s djb2 hash; because no script could be run to compute/verify those djb2 hashes, hashed `categoryText` keys were not guessed for `tx(...)` (instead, exact patterns were added to `report-text.ts` for `engineText`).
   - `units/index.ts` `linear()` also has a reciprocal-unit `factor`/`formula` branch (`Reciprocal units: ...`, `... converted to ...`), which is unused by the 8 curated `unit-converters` tools (no unit in those 8 tools has `"inv"`).
5. **Existing `principal` key ambiguity (`option-terms.kh.json`, untouched)**:
   - `categoryText.principal` already exists in `option-terms.{en,kh}.json` as `"អត្តសញ្ញាណស្នូល (principal)"` (auth/security principal). In `loan-emi-calculator` and `mortgage-calculator` schedules, the `principal` column means loan principal (`"ប្រាក់ដើម"`). Left untouched to avoid breaking security/SQL tools that share the key.
6. **Data Formats `TextOut` meta / warnings**:
   - Most Data Formats tools (27 of 31) return `TextOut` rather than `ReportData`/`FileOut` with `summary`, so `ResultPane` displays their text output in `CodeView` rather than `KeyValueReport`. In `json/convert.ts`, multi-warning strings join individual warnings with `" "` (e.g., `json-to-xml` + `parseJson` warnings), so combined multi-warning strings will not match single-sentence `exact(...)` entries in `report-text.ts`.
