# XML Tools verification

## Engines and formats

Run this command from `shadowtools/frontend`.

```sh
node --import tsx scripts/verify-xml-tools.mjs --full --native
```

The runner executes both examples for each of the 106 tools, including both linked converters. It compares complete text and report outputs exactly. XLSX checks compare the filename, sheet name and cell values. Signing and encryption checks compare verified or authenticated results because the raw output varies. Vitest separately compares the same engine results to the outputs shown in the guides.

| Family                  | Tool entries | Example comparisons |
| ----------------------- | -----------: | ------------------: |
| Formatting & Editing    |           10 |                  20 |
| Validation & Analysis   |           10 |                  20 |
| Conversion              |           21 |                  42 |
| Query & Transformation  |           12 |                  24 |
| Generation              |           12 |                  24 |
| Comparison & Processing |           11 |                  22 |
| Security                |            8 |                  16 |
| API & Integration       |           12 |                  24 |
| Learning & References   |           10 |                  20 |
| **Total**               |      **106** |             **212** |

Local `xmllint --nonet` accepted 86 complete XML results and validated the generated XSD and DTD on their source document. Canonical XML matched `xmllint --c14n`. The XSLT fixture matched `xsltproc --nonet --novalid --nowrite`.

| Model output        | Verification                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------ |
| Java                | Compiled with `javac`                                                                      |
| TypeScript          | Compiled with `tsc --noEmit --strict`                                                      |
| Python              | Compiled with Python's `compile()`                                                         |
| C#, Kotlin, Go, PHP | Sample output checked by the engine runner. Compilers or syntax checkers were unavailable. |

Regression coverage includes exact parser coordinates, namespace and CDATA handling, comments and processing instructions, input budgets, conversion round trips and documented losses, safe generator output, Canonical XML vectors and explicit unsupported-profile diagnostics. Signature tests exercise RSA and ECDSA with ephemeral keys and detect document edits. Encryption tests check a ciphertext fixture and wrong-key rejection.

| XML test area                                                         | Tests passed |
| --------------------------------------------------------------------- | -----------: |
| Engine fixtures, parser boundaries, round trips, cryptographic checks |          123 |
| Guide content, option and output parity                               |          110 |
| Parser diagnostics and Canonical XML vectors                          |           17 |
| Conversion round trips and loss rules                                 |            6 |
| Generator boundaries and escaping                                     |           24 |
| Unsupported profile diagnostics and DTD validation                    |           19 |

## Coordinator verification

Run from `shadowtools/frontend` with a site and the toolchain images already available.

```sh
node --import tsx scripts/verify-xml-tools.mjs --full --docker
node --import tsx scripts/verify-xml-ui.mjs --url http://localhost:3300
```

The Docker runner prints pass, fail, and skip counts and skips uncached images. The browser runner uses system Chrome and Playwright Core. It runs one example per tool across the four configured desktop/phone, English/Khmer, and light/dark combinations and checks for a visible result and browser errors. Docker reported eight skipped checks because the sandbox denied the daemon socket. The browser runner's command-line and syntax checks passed. Live Chrome and Docker toolchain execution remain unverified.

## Frontend gates

- `npx tsc --noEmit` passed after regenerating Next route types.
- `npx eslint src --max-warnings 0` passed.
- Prettier checked the touched frontend source and scripts.
- `npx vitest run --maxWorkers=2` passed 2,254 tests across 157 files. The XML suite passed 299 tests across six files.

## Backend and environment

Flyway applied V59 in the H2 integration test database. The seed integrity test checks the 104 tool definitions, 208 tool translations, all nine groups, readiness against the client manifest, and both links to existing converters. The category API tests check XML totals and Khmer category labels. The review rerun passed all 39 scoped tests across CategoryApiTest, CategoryHierarchyApiTest, PdfPlatformSecurityTest and XmlSeedApiTest. Family totals use applied migration names and their corresponding manifests.

The normal Maven command could not lock the sandboxed Maven cache. Verification used an offline cache copied under `backups/` and a Mockito startup agent to avoid JVM self-attachment. The earlier full Maven suite had 435 tests. The sandbox denied the sockets needed by 83 scanner tests. After updating the XML category counts, all 352 remaining backend tests passed in a rerun that excluded only the six socket-dependent test classes. Elevation requests for sockets and Docker failed.

The Next.js server could not bind port 3300, so headless browser checks at desktop and phone widths, light and dark, in English and Khmer remain unverified. The local verification used installed `xmllint` and `xsltproc` because the Docker socket was unavailable.

The development PostgreSQL database was left untouched. The coordinator needs to take the requested `pg_dump` backup into `backups/`, confirm the `xml-security` route choice, apply V59, and rebuild the frontend and backend. The existing schema already reserves `security` for Nginx.

The review corrections remain in the working tree on `development`.

## Lead verification (run by the reviewer on a rebuilt stack, 2026-12-23)
- Stack rebuilt from a snapshot of the working tree: V59 applied, 104 XML tools in `xml-tools`, all READY; dev DB backed up before (`backups/pre_V59_xml_*.sql`).
- `scripts/verify-xml-ui.mjs` (real Chrome, 4 variants: desktop EN light, desktop KH dark, phone EN dark, phone KH light, 106 tools): **408 passed, 16 failed**. The 16 failures are 4 tools x 4 variants: `xml-namespace-editor`, `xml-search-and-replace`, `xml-digital-signature-generator`, `excel-to-xml`. They have required options or need a file, which the script's "populate the sample" step cannot fill. `xml-namespace-editor` was then driven by hand in the browser and works (adds `xmlns` to the root). The other three are covered by engine tests only and are NOT browser-verified.
- `scripts/verify-xml-tools.mjs`: 106/106 engine samples, 106 second samples, 86 outputs accepted by `xmllint`.
- `scripts/verify-xml-tools.mjs --docker` with real images: C# (dotnet sdk 8), Kotlin, Go 1.23, PHP 8.3 syntax, generated XSD, generated DTD, XSLT and C14N all PASS: 8 passed, 0 failed.
