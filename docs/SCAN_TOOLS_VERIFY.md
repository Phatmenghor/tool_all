# Scan tools verification

Run: 2026-12-23T11:05:01.618Z - backend http://localhost:8081 - site https://example.com/ - 33 checks, 0 failed. (paced at 7s per check to stay under the per-minute scan rate limits)

| Check | Result | Detail |
|---|---|---|
| http scan returns a real response | ok | 200 HTTP/1.1 in 544 ms, 12 headers |
| tls scan returns the certificate chain | ok | TLSv1.3, 4 certs, 61 days left |
| dns scan returns A records | ok | A records found |
| blocked: http://localhost/ | ok | 403 TARGET_NOT_ALLOWED HOSTNAME_BLOCKED |
| blocked: http://127.0.0.1/ | ok | 403 TARGET_NOT_ALLOWED ADDRESS_BLOCKED |
| blocked: http://2130706433/ | ok | 403 TARGET_NOT_ALLOWED ADDRESS_FORM_NOT_ALLOWED |
| blocked: http://169.254.169.254/latest/meta-data/ | ok | 403 TARGET_NOT_ALLOWED ADDRESS_BLOCKED |
| blocked: http://10.0.0.1/ | ok | 403 TARGET_NOT_ALLOWED ADDRESS_BLOCKED |
| blocked: http://[::1]/ | ok | 403 TARGET_NOT_ALLOWED ADDRESS_BLOCKED |
| blocked: http://metadata.google.internal/ | ok | 403 TARGET_NOT_ALLOWED HOSTNAME_BLOCKED |
| tls and dns refuse internal names | ok |  |
| validation error on a bad body | ok |  |
| nginx-security-headers-scanner (public) | ok | bad F 38/100, 9 findings |
| nginx-content-security-policy-validator (public) | ok | bad B 82/100, 1 findings |
| nginx-cookie-security-checker (public) | ok | good A+ 100/100, 1 findings |
| nginx-ssl-certificate-checker (public) | ok | good A+ 100/100, 4 findings |
| nginx-ssl-certificate-expiry-checker (public) | ok | good A+ 100/100, 1 findings |
| nginx-ssl-chain-checker (public) | ok | good A+ 100/100, 1 findings |
| nginx-tls-protocol-checker (public) | ok | bad F 0/100, 13 findings |
| nginx-website-availability-checker (public) | ok | good A+ 100/100, 2 findings |
| nginx-http-header-checker (public) | ok | good A+ 100/100, 1 findings |
| nginx-http-response-checker (public) | ok | good A+ 100/100, 1 findings |
| nginx-http-redirect-checker (public) | ok | good A+ 100/100, 1 findings |
| nginx-http-protocol-checker (public) | ok | good A+ 100/100, 3 findings |
| nginx-dns-lookup (public) | ok | warn A+ 96/100, 2 findings |
| nginx-version-checker (public) | ok | good A+ 100/100, 1 findings |
| nginx-mime-type-checker (public) | ok | warn A+ 96/100, 2 findings |
| nginx-compression-checker (public) | ok | warn A 91/100, 3 findings |
| nginx-cache-header-checker (public) | ok | warn A 91/100, 2 findings |
| nginx-cors-header-tester (public) | ok | good A+ 100/100, 1 findings |
| nginx-localhost-header-analyzer (public) | ok | bad D 56/100, 8 findings |
| TARGET_NOT_ALLOWED is shown as a report, not a fake result | ok |  |
| nginx-status-analyzer public mode refuses a private URL | ok |  |
