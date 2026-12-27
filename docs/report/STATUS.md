# ShadowTools status report, 2026-12-27 (evening)

Pushed: `d87a98b0` on `development`. 6,018 public tools.

## Verified

| Check | Result |
|---|---|
| Frontend tests | 11,103 passed, 3 skipped |
| Backend tests | passed |
| Type check, lint, translation key check | passed |
| Production build, migrations through V87 | passed |
| Browser spot checks, 40 pages (320, 390, 768, 1440 px; English and Khmer; light and dark) | no overflow or raw keys |

## Browser run: does each tool's sample run without an error

This does not show that the output is correct.

Earlier run, on builds made during the day (not the final one):

| Variant | Checked | Pass | Fail | Blocked | Not tested |
|---|---|---|---|---|---|
| Desktop, English, light | 6,018 | 5,921 | 10 | 0 | 87 |
| Desktop, Khmer, dark | 6,018 | 5,916 | 14 | 4 | 84 |
| Phone, English, dark | 6,018 | 5,917 | 10 | 4 | 87 |
| Phone, Khmer, light | 3,511 (stopped) | 3,464 | 9 | 0 | 38 |

Fresh run on the final build: in progress. 400 of 6,018 done in the first variant: 378 pass, 4 fail, 18 not tested.
The 4 failures are network tools whose sample points to the placeholder host `api.example.com`.

## Output correctness (engine tests against independent answers)

| Result | Tools |
|---|---|
| Pass | 1,325 |
| Fail | 0 |
| Not tested | 4,693 |

A pass means at least one output was checked, not that every input was. The screens were not part of these tests.

## Fixed in this push

- Missing tool and category pages return 404; moved categories 308.
- File detectors show their result on screen; forms with a note field show all fields.
- "Try a sample" fills the QR and barcode forms; the expiring short link sample works.
- Wrong output corrected: age, BMI, SSH keys, ECDSA signatures, colours, SQL formatter, YAML, URL tools, cron, Java from JSON.
- Passwords over 72 bytes are rejected instead of failing; server metrics are admin only; unpublished tools cannot be favourited.
- Duplicate tool names renamed; a passphrase field that did nothing was removed.
- Keyboard and focus fixes; home page no longer repeats a tool lookup endlessly; unused modules removed.

## Not done

- UI review tool by tool.
- Visual review findings: long lines clipped, result scrolled out of view after Run (`docs/parallel/reports/A1.md`).
- Khmer: many labels and most dropdown choices still English (many are codes); no native speaker review.
- Email uniqueness is case-sensitive in the database.
- Unused files listed for the Movie project were left alone (`docs/parallel/reports/C2.md`).
- Security: code review and tests only, no penetration test.

## Before deploying elsewhere

Back up the database first: migration V84 drops the old unused tables and columns.

## Files

- `docs/report/ShadowTools_Full_Project_Verification_Report.xlsx` (per tool)
- `docs/report/bugs.csv`, `docs/report/security.csv`
- `docs/parallel/reports/` (worker reports)
