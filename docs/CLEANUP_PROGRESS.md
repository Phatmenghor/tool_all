# Repository cleanup (done)

Removed: backups/, root catalog/, stale root reports and prompts, docs/reports, docs/implementation, docs/research, docs/specs, docs/pdf-tools, test-suite harness and its generated reports, the catalog/seed generator scripts that fed the removed root catalog, empty data/jdk-uds.
Moved: scripts/{dev,deploy,git,pdf}, testing/{images,pdfs,fixtures}, docs/prompts/ (AI task prompts).
Kept: data/ (live Docker volumes, git-ignored), database/, docs/ADD_NEW_TOOL.md, DEPLOYMENT.md, WINDOWS_SETUP.md.
Paths updated in the frontend (admin test-file picker and tests), scripts, compose comments and docs.
