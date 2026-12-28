# Visual FAIL fixes (Claude, 2026-12-28)

Open FAIL rows: 358 (277 tools). No verdict row was changed: nothing here is retested in a rebuilt UI.
The screenshots used to confirm come from the running build, which is older than parts of the source.
"Already fixed" means the code or migration is in the source now; it still needs a screenshot after a rebuild.

## Untouched form shows "fill in a name" error (vCard)
Status: FIXED now (use-tool-runner; test untouched-form-error). Picture part was fixed earlier..
Retest (1): vcard-qr-generator

## Connection-string safety notice stays English; long URI broken mid-word
Status: Notice FIXED now (report-text); long-value block already in source.
Retest (1): database-connection-string-generator

## Khmer title of Broken External Link Checker half English
Status: FIXED now (V90, needs backend rebuild; NOT TESTED against a database).
Retest (1): broken-external-link-checker

## Khmer titles of colour tools word for word
Status: Already fixed: V89 covers every listed slug.
Retest (66): accessible-color-generator, accessible-color-palette-generator, alpha-compositing-calculator, animated-gradient-generator, bulk-color-generator, color-blindness-simulator, color-contrast-fixer, color-duplicate-finder, color-harmony-analyzer, color-harmony-generator, color-interpolation-tool, color-list-sorter, color-mixer, color-palette-comparison, color-palette-editor, color-palette-exporter, color-palette-generator, color-palette-importer, color-palette-merger, color-palette-randomizer, color-palette-sorter, color-palette-to-design-tokens, color-palette-to-json, color-palette-to-png, color-palette-to-sketch-palette, color-palette-to-tailwind-css, color-ramp-generator, color-scale-generator, color-shade-generator, color-similarity-checker, color-space-converter, color-temperature-to-rgb, complementary-color-finder, conic-gradient-generator, css-color-converter, css-color-formatter, css-color-function-converter, css-color-parser, css-color-variable-generator, css-gradient-generator, custom-color-palette-builder, design-token-color-generator, gradient-color-extractor, gradient-color-stop-generator, gradient-editor, gradient-preview-tool, gradient-reverser, gradient-to-css-converter, gradient-to-image-converter, gradient-to-svg-converter, hex-color-chart, hex-to-nearest-color-name, html-color-names-chart, image-average-color-calculator, image-color-comparison, image-color-distribution-analyzer, image-color-frequency-analyzer, image-color-inverter, image-color-palette-extractor, image-color-profile-inspector, image-color-replacement, image-color-space-converter, image-color-temperature-adjuster, image-color-tint-tool, image-duotone-generator, image-tritone-generator

## Report labels/headings English in Khmer; average colour floats
Status: Already fixed in source (option-terms; CSS output rounds to 5 decimals). "Image Size" Khmer wording improved now.
Retest (15): aes-encryption-decryption, aes-gcm-text-encryptor, api-documentation-to-pdf, json-validator, jwks-key-rotation-simulator, loan-emi-calculator, password-entropy-crack-time-calculator, percentage-calculator, sql-to-excel, ssh-keypair-generator, temperature-converter, timezone-converter, url-list-statistics-analyzer, working-days-calculator, xml-to-excel

## Sample ends in LINK_NOT_FOUND
Status: NOT FIXED: the sample needs a short link that exists on the server; the message (with Khmer) says how to make one. Needs a product decision.
Retest (3): short-url-click-analytics, short-url-expiration-checker, short-url-management

## Sample hits RATE_LIMITED / DNS_FAILED / scan limit
Status: NOT FIXED: network or sweep load on the test host; retest one at a time.
Retest (5): nginx-cors-header-tester, nginx-security-headers-scanner, temporary-redirect-checker, url-redirect-checker, url-response-size-checker

## Cron format=table shows raw HTML
Status: Already fixed in source (preview tab for cron HTML); the screenshot is from an older build.
Retest (1): cron-expression-test-case-generator

## Encoding Security Best Practices input side empty
Status: Already fixed in source (form layout with all fields).
Retest (1): encoding-security-best-practices

## Large warning block pushes inputs down
Status: Already fixed in source (one collapsed line).
Retest (31): api-collection-test-runner, api-environment-manager, api-file-download-tester, api-file-upload-tester, api-request-chain-builder, api-request-collection-manager, api-request-history, api-variable-manager, batch-api-request-tester, form-url-encoded-request-tester, graphql-playground, graphql-request-tester, graphql-subscription-tester, grpc-client, grpc-client-streaming-tester, grpc-request-tester, grpc-server-streaming-tester, grpc-unary-request-tester, http-compression-inspector, mqtt-client, mqtt-publish-tester, multipart-form-data-tester, rest-api-client, rest-api-idempotency-tester, soap-request-tester, socketio-client, stomp-client, webhook-replay-tool, websocket-client, websocket-connection-monitor, websocket-connection-tester

## Header description cut mid-word
Status: Already fixed in source (ToolHeader).
Retest (147): accessible-color-generator, accessible-color-palette-generator, alpha-compositing-calculator, animated-gradient-generator, api-data-type-validator, api-field-format-validator, api-response-data-extractor, bulk-color-generator, canonical-url-generator, color-blindness-simulator, color-contrast-fixer, color-duplicate-finder, color-harmony-analyzer, color-harmony-generator, color-interpolation-tool, color-list-sorter, color-mixer, color-palette-comparison, color-palette-editor, color-palette-exporter, color-palette-generator, color-palette-importer, color-palette-merger, color-palette-randomizer, color-palette-sorter, color-palette-to-design-tokens, color-palette-to-json, color-palette-to-png, color-palette-to-sketch-palette, color-palette-to-tailwind-css, color-ramp-generator, color-scale-generator, color-shade-generator, color-similarity-checker, color-space-converter, color-temperature-to-rgb, complementary-color-finder, conic-gradient-generator, cron-concurrent-execution-prevention-generator, css-color-converter, css-color-formatter, css-color-function-converter, css-color-parser, css-color-variable-generator, css-gradient-generator, custom-color-palette-builder, design-token-color-generator, docker-compose-environment-variable-validator, docker-container-backup-command-generator, docker-container-configuration-generator, docker-container-memory-reservation-calculator, docker-container-migration-script-generator, docker-container-restore-command-generator, docker-container-startup-script-generator, docker-image-dependency-analyzer, docker-image-history-analyzer, docker-image-metadata-viewer, docker-image-multi-architecture-build-generator, docker-image-optimization-advisor, docker-login-command-generator, docker-registry-image-retention-policy-generator, docker-registry-migration-script-generator, docker-registry-mirror-generator, dockerfile-multi-stage-build-converter, dockerfile-non-root-user-generator, git-first-time-setup-generator, git-history-secret-removal-planner, git-release-workflow-generator, git-secret-detection-hook-generator, git-windows-installation-generator, github-container-registry-configuration-generator, gradient-color-extractor, gradient-color-stop-generator, gradient-editor, gradient-preview-tool, gradient-reverser, gradient-to-css-converter, gradient-to-image-converter, gradient-to-svg-converter, graphql-mock-response-generator, graphql-query-complexity-analyzer, graphql-query-validator, graphql-response-viewer, graphql-to-typescript-converter, hex-color-chart, hex-to-nearest-color-name, html-color-names-chart, image-average-color-calculator, image-color-comparison, image-color-distribution-analyzer, image-color-frequency-analyzer, image-color-palette-extractor, image-color-profile-inspector, image-color-replacement, image-color-space-converter, image-color-temperature-adjuster, image-color-tint-tool, image-duotone-generator, image-tritone-generator, json-color-palette-importer, json-schema-to-openapi-schema, linear-gradient-generator, material-design-color-palette-generator, mesh-gradient-generator, mock-api-delay-simulator, mock-api-dynamic-response-builder, mock-api-rate-limit-simulator, mock-api-server, mock-authentication-api, monochromatic-color-palette-generator, multi-color-gradient-generator, multi-color-mixer, nearest-color-finder, nearest-css-color-finder, openapi-specification-merger, opposite-color-finder, pastel-color-palette-generator, private-docker-registry-setup-generator, radial-gradient-generator, random-color-generator, random-color-palette-generator, random-hex-color-generator, rgb-color-mixer, rgb-color-picker, rgb-to-cmyk, rgb-to-hsv, rgb-to-lab, rgba-color-picker, scss-color-variable-generator, seasonal-color-palette-generator, seed-based-color-generator, shadcn-theme-color-generator, svg-color-replacer, svg-gradient-generator, swagger-2-0-to-openapi-3-x, tailwind-css-color-scale-generator, tailwind-css-gradient-generator, text-and-background-contrast-checker, theme-color-comparison, theme-color-converter, theme-color-editor, tints-and-shades-generator, transparent-color-generator, universal-color-converter, url-batch-formatter, wcag-aa-contrast-checker, website-color-palette-generator

## Long keys/tokens/URLs in a narrow column
Status: Already fixed in source (full-width copy block).
Retest (41): aes-encryption-decryption, diffie-hellman-key-exchange, ecc-key-pair-generator, ecdh-key-exchange, ecdsa-signature-generator, ecies-encryption-decryption, file-signature-generator, gpg-key-pair-generator, jks-keystore-generator, jks-to-pkcs12-converter, jwe-aes-key-wrap-encryption-decryption, jwe-compact-serialization-converter, jwe-ecdh-es-encryption-decryption, jwe-encryption-decryption, jwe-generator, jwe-nested-jwt-generator, jwe-pbes2-encryption-decryption, jwe-rsa-oaep-encryption-decryption, jwt-access-token-generator, jwt-curl-request-generator, jwt-id-token-generator, jwt-playground, jwt-postman-request-generator, jwt-refresh-token-generator, jwt-signing-playground, jwt-token-editor, oauth-authorization-request-builder, oauth-authorization-url-generator, oauth-token-introspection-request-generator, oauth-token-request-builder, pgp-message-encryption-decryption, pgp-signature-generator, pkcs12-generator, pkcs12-to-pem-converter, rsa-encryption-decryption, rsa-key-pair-generator, rsa-pss-signature-generator, rsa-public-key-extractor, rsa-signature-generator, s3-presigned-url-generator, soap-api-tester

## Image result without picture
Status: Already fixed in source (ResultPane).
Retest (9): avatar-generator, barcode-generator, identicon-generator, image-color-inverter, initials-avatar-generator, placeholder-image-generator, random-svg-generator, test-gif-generator, wifi-qr-generator

## Other layout defects (export buttons on title, second editor "not valid JSON", select off view, wide table, result tabs, raw JSON label)
Status: Already fixed in source, per the original notes.
Retest (25): api-request-schema-validator, api-required-field-checker, api-response-transformation-tool, java-jwt-code-generator, json-redactor, json-schema-editor, json-to-protocol-buffers, jwt-error-troubleshooter, jwt-hs256-generator-validator, jwt-ps256-generator-validator, loan-emi-calculator, nginx-access-log-analyzer, nginx-cache-header-checker, nginx-error-log-analyzer, nginx-http-response-checker, nginx-request-traffic-analyzer, nginx-response-time-analyzer, nginx-security-headers-scanner, nginx-tls-protocol-checker, postman-collection-editor, spring-security-oauth2-resource-server-generator, sql-diff-checker, sql-er-diagram-generator, temperature-converter, xml-rpc-request-tester

Checks: tsc, eslint on changed files and check-i18n passed. Full vitest: 17864 passed, 1 failed, 9 skipped; the failure was workspace/__tests__/host.test.tsx (result not found after 5s under load), which passes when run alone. Backend/migration V90 and real UI: NOT TESTED.
