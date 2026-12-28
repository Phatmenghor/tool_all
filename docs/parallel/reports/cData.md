# cData report (datagen data defects, V026-V030)

Owner: Claude worker cData. Files: src/tools/client/datagen/** (fields.ts, rows.ts, banks.ts, new geo-data.ts, tools/*.ts), json/convert.ts (properties-to-json), datagen tests.

## Fixed
- Shared per-row country memo: country, calling code (intlPhone/phone), currency (new countryCurrency, ISO 4217 from the country table), city+region (new core/geo-data.ts, tz-capital fallback), address and zip now agree. Khmer-locale rows are Cambodian (country KH, province = city). Covers country-iso-code (Cambodia KHR), address, international-address, customer-order, company-address, clinic, hospital, delivery, emergency-contact, fake-company/customer, jest-mock/hibernate/EF/flyway fixtures, bank-branch (Cambodian province, +855, same-province address).
- Country sampling without replacement (seeded shuffle, cycles only past the 23-country pool).
- bank-statement: Refund/Salary/Transfer in credit; debits never overdraw; balance = opening +/- amounts.
- properties-to-json: Spring Boot indexed keys app.tags[0] become arrays (same as .0). Writer unchanged.
- company-email support address, assignment maxPoints / exam durationMinutes+maxScore numbers, bank-product deposit rate 0.25-6, api-response and http-response 3xx: Location header and no body, 204/304 no body, http-request-log 204/304 0 bytes, c-bogus and javascript-faker blank lines, go-fake field ID, business-day (no table option, samples carry addDays/from/to), date-sequence month clamp (Jan 31 + 1 month = Feb 28), empty-value raw values (no double encoding), education/student birth dates, employee/directory/job-position department vs title (new DEPT_TITLES), employee currency, exchange-rate cross rates from a USD reference table, fake-profile bio vs occupation and city, file-metadata path without repeated directories, java-exception message matches type, ipv4/ipv6 no Locale option, geojson feature names neutral (Site N), EF seed dates as DateTime.
- Tests: __tests__/data-coherence.test.ts (new, independent invariants); updated a06-records (rate/maxPoints/Location/null body rules), a06-logs (java messages), f009 go ID (Go initialism convention).

## Not fixed
- inventory-data-generator product vs category (no product-to-category table yet).
- dependency-based "Asia" timezone: tz derived from country table; test asserts every zone is valid Intl, but description clipping is UI (shared), not datagen.
- "Enter from/Enter to" placeholders and Result-toggle contrast: workspace/shared files (not owned).
- flyway SQL keeps dates as quoted literals (valid SQL).
- Writer json-to-properties still emits .0 not [0].

## Recapture slugs
All datagen slugs were recaptured by scripts/capture-data-generators-outputs.mjs. Screenshots to recapture: country-iso-code-generator, bank-statement-test-data-generator, bank-branch-data-generator, address-generator, international-address-generator, customer-order-generator, company-address-generator, company-email-generator, clinic-test-data-generator, hospital-test-data-generator, fake-company-generator, fake-customer-generator, fake-profile-generator, emergency-contact-generator, delivery-data-generator, employee-generator, employee-directory-generator, job-position-generator, assignment-data-generator, exam-data-generator, bank-product-data-generator, api-response-data-generator, http-response-test-data-generator, http-request-log-generator, java-exception-log-generator, c-bogus-code-generator, javascript-faker-code-generator, go-fake-data-code-generator, entity-framework-seed-generator, business-day-generator, date-sequence-generator, empty-value-generator, education-dataset-generator, student-data-generator, exchange-rate-test-data-generator, file-metadata-generator, geojson-generator, ipv4-address-generator, ipv6-address-generator, random-country-generator, country-code-generator, country-calling-code-generator, dependency-based-data-generator, properties-to-json.

RESULT: done
