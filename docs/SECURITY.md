# Security

## Controls in place

- **Accounts:** BCrypt passwords, lockout after repeated failed logins, single-use refresh tokens with server-side
  sessions; password changes revoke sessions.
- **Access:** administrator authority required for `/api/v1/admin/**` and for actuator endpoints other than health and
  info. CORS is limited to configured origins.
- **Limits:** per-route and per-address rate limits; upload size limits and image signature checks.
- **Proxies:** `X-Forwarded-*` is accepted only from `TRUSTED_PROXIES`.
- **Website scanner:** only public `http`/`https` targets on allowed ports; private, loopback, link-local and metadata
  addresses are blocked, every resolved address and redirect hop is checked and the connection is pinned
  (details in [Scanner API](api/scan.md)).
- **Privacy:** tool inputs and files stay in the browser; usage logs hold no input and no IP address (guests are a
  salted hash).
- **Frontend:** tool guide HTML is sanitised by the backend; generated shell commands and configuration are quoted or
  rejected; the regex tester stops slow patterns after a time limit.
- **Media:** an uploaded image can be deleted only when unused, checked against its owner.

## Known gaps

- The regular-expression guard in the Nginx testers does not detect every slow pattern.
- Public category responses include internal status and planned-tool counts.
- Search wildcards (`%`, `_`) are not escaped.

No independent penetration test has been performed.

## Secrets

- Never commit `.env`, database dumps, data bundles, keys or tokens.
- Passwords in the `local` and `dev` profile files and in example files are development placeholders that are visible
  to anyone with the repository. Do not use them anywhere else, and replace all secrets before any deployment.
- If a secret was ever committed, change it: deleting the file does not remove it from history.

Report a suspected vulnerability privately to the repository owner, not in a public issue.
