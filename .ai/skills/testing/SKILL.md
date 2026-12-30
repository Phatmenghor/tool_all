---
name: testing
description: Choose and run the right checks and record the result.
---

1. Changed files: `npx vitest run <paths>`. Linux container: `bash scripts/test-frontend.sh <paths>`.
2. Full: `npm run typecheck && npm run lint && npm run format:check && npm run i18n:check && npm test && npm run build`
   through `bash scripts/with-lock.sh`.
3. Java: not on Windows. On the Mac: `bash scripts/verify-mac.sh`.
4. Record: `bash scripts/checkpoint.sh verified <name> "<result>"`.
