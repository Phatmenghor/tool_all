# cPhone report
Cause: form-result tools with <=6 options (all datagen generators) put every field in the form pane (SMALL_FORM), no optionFields, so no Options button. On phone the short pane showed 3 fields; Fields/Format/Table sat below the fold with no cue. Geo tools have >6 options so got the button.
Fix: layouts/form-result.tsx phoneShape(): on phone, forms with >4 fields keep 3 (required first) inline and move the rest to the Options sheet (button visible); screens with custom input panels or explicit formFields untouched.
Toggle: highlight and pane both derive from one mobilePane state; removed the tab colour transition (transition-none) so a capture right after the auto-switch cannot show the old highlight. Could not reproduce a state mismatch in code; test locks the invariant.
Tests: src/workspace/layouts/phone-shape.test.ts, workspace-shell.test.tsx (phone sync). vitest src/workspace src/components: 53 files, 630 passed. tsc run through lock.
Recapture (phone, en+kh): gpa-data-generator hibernate hospital html-table http-request-test iban-test-data-generator grade grpc go-fake gamma gender fixed-delay kubernetes systemd formatter json-to-tsv json-to-xml tsv-to-json database-fixture-reference exam-data-generator
RESULT: done
