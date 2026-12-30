---
name: deployment
description: Rebuild and start the local apps, keep data safe, commit and push.
---

1. Back up data that matters: `bash scripts/db/backup.sh`. Keep existing volumes and `.env`.
2. `bash scripts/deploy/up.sh services|tools|free-api|movie|all`; new machine: `bash scripts/setup.sh`.
   On Windows an AI does not start a backend build (Java).
3. Behind an HTTPS-inspecting network: `scripts/export-extra-ca.ps1`.
4. Commit and push per `standards/rules.md`. Never production without the owner.
