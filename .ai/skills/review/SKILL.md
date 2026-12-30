---
name: review
description: Review a diff before it is called done or committed.
---

- Correctness and edge cases; does a test assert it independently?
- Reuse: no duplicate component, endpoint, utility or translation.
- Security and privacy (`standards/rules.md`); nothing private in a public repository.
- Both languages, both themes, accessibility.
- Unrelated changes, dead code, leftover files; `git diff --stat`, `bash scripts/check-no-binaries.sh`.
