# Scanner API (public website diagnostics)

Real network checks run by the backend against a public website: an HTTP request (with redirect chain and timing), a TLS inspection, and DNS lookups. Nothing is simulated, stored or logged beyond aggregate counters (no URLs, hosts or addresses are kept).

All calls are `POST` with a JSON body, no path variables, no query parameters, no token needed. Every response uses the usual envelope:

```json
{ "success": true, "message": "…", "data": { }, "timestamp": "2026-12-23T00:50:00.000+07:00" }
```

Code: `learning-mode/backend/src/main/java/com/shadowtools/features/scanner`.

**Localhost, private networks and internal hosts can never be scanned** (SSRF protection, section 4). For those the UI must show copyable local commands (`curl -I`, `openssl s_client`, `dig`) and never fake a result.

## 1. Errors (request level)

A scan that ran but found the target down, slow, untrusted, etc. is **HTTP 200** with an `outcome` field (section 2.4). Only these are real errors; `data.errorCode` carries the code:

| HTTP | `errorCode` | when |
|---|---|---|
| 400 | `VALIDATION_ERROR` | bad body: missing field, bad method, `maxRedirects` > 5, header not allowed, port out of range. `data.fieldErrors` lists fields (values are never echoed) |
| 400 | `INVALID_TARGET` | URL/host cannot be parsed or normalised (empty, spaces, bad IDN, odd number forms, over-long) |
| 403 | `TARGET_NOT_ALLOWED` | blocked scheme, port, credentials in the URL, blocked hostname or a blocked address. `data.details.reason`, see below. The message is always the same sentence and never repeats the target |
| 429 | `RATE_LIMITED` | per-IP limit (Redis limiter) or the in-process per-IP / global scanner limit. Wait and retry |
| 503 | `SCAN_BUSY` | all scanner workers are in use (concurrency cap); retry shortly |
| 500 | `INTERNAL_SERVER_ERROR` | unexpected; generic text with a `traceId` |

`details.reason` values (stable, safe to map to text): `SCHEME_NOT_ALLOWED`, `PORT_NOT_ALLOWED`, `CREDENTIALS_NOT_ALLOWED`, `HOSTNAME_BLOCKED`, `ADDRESS_BLOCKED`, `ADDRESS_FORM_NOT_ALLOWED` (decimal/octal/hex IPv4, zone ids), `UNRESOLVABLE` (name does not resolve: a normal "no such host" result for HTTP/TLS is returned as `outcome: "DNS_FAILED"` instead).

A blocked **redirect hop** is not an HTTP error: the scan returns 200 with `outcome: "REDIRECT_BLOCKED"` and the last hop carries `blocked: true, blockReason`.

## 2. `POST /api/v1/public/scan/http`

Request:

| field | type | notes |
|---|---|---|
| `url` | string, required | `http://` or `https://` only, max 2048 chars, no `user:pass@`. A bare host such as `example.com` is **not** accepted; send the scheme |
| `method` | `GET` \| `HEAD`, default `GET` | |
| `followRedirects` | boolean, default `true` | |
| `maxRedirects` | int 0-5, default 5 | |
| `headers` | object, optional | allow-list only (case-insensitive): `User-Agent`, `Accept`, `Accept-Language`, `Accept-Encoding`, `Cache-Control`, `Pragma`. Max 6 entries, each value max 256 printable ASCII chars. Anything else (Cookie, Authorization, Host...) is a 400 |
| `includeBody` | boolean, default `false` | return `bodySample` |
| `bodyLimit` | int 1-4096, default 1024 | max bytes of `bodySample` |

Allowed ports: `80, 443, 8000, 8008, 8080, 8443, 8888` (default for the scheme when omitted).

Response `data`:

```json
{
  "outcome": "OK",
  "finalUrl": "https://example.com/",
  "status": 200,
  "statusText": "OK",
  "protocol": "HTTP/1.1",
  "http2Supported": true,
  "http3Advertised": false,
  "altSvc": null,
  "remoteAddress": "93.184.216.34",
  "tlsProtocol": "TLSv1.3",
  "headers": [ { "name": "Content-Type", "value": "text/html; charset=UTF-8" } ],
  "contentType": "text/html; charset=UTF-8",
  "contentEncoding": null,
  "contentLength": 1256,
  "bodyBytes": 1256,
  "bodyTruncated": false,
  "bodySample": null,
  "timing": { "dnsMs": 12, "connectMs": 30, "tlsMs": 61, "ttfbMs": 44, "totalMs": 160 },
  "redirectCount": 1,
  "hops": [
    { "index": 0, "url": "http://example.com/", "method": "GET", "status": 301, "location": "https://example.com/",
      "remoteAddress": "93.184.216.34", "tlsProtocol": null, "blocked": false, "blockReason": null,
      "timing": { "dnsMs": 12, "connectMs": 25, "tlsMs": 0, "ttfbMs": 40, "totalMs": 80 } },
    { "index": 1, "url": "https://example.com/", "method": "GET", "status": 200, "location": null,
      "remoteAddress": "93.184.216.34", "tlsProtocol": "TLSv1.3", "blocked": false, "blockReason": null,
      "timing": { "dnsMs": 3, "connectMs": 30, "tlsMs": 61, "ttfbMs": 44, "totalMs": 160 } }
  ],
  "totalMs": 245,
  "limits": { "maxBodyBytes": 1048576, "totalDeadlineMs": 12000 }
}
```

Notes:
- `protocol` is the protocol the scanner spoke on the wire (`HTTP/1.1`). `http2Supported` comes from a separate TLS ALPN probe of the final host (`h2` offered; true when the server picks it); it is `null` for plain `http://`. `http3Advertised` is true when the response `Alt-Svc` header contains an `h3` token (HTTP/3 itself is not probed).
- `headers` keeps order and duplicates; at most 100 headers, 16 KB in total (more -> `outcome: "RESPONSE_INVALID"`).
- `timing` at the top level is the final hop's phases; `totalMs` is the whole chain. `dnsMs` is our own resolution. `tlsMs` is 0 for http.
- The body is read up to 1 MiB only to count `bodyBytes`; if larger, reading stops and `bodyTruncated: true`. `bodySample` is only set when `includeBody` is true and the response is not compressed (`contentEncoding` empty or `identity`), UTF-8 decoded with replacement characters.
- With `followRedirects: false` the first response (even 301) is the final one.
- `HEAD` responses have `bodyBytes: 0`.
- `outcome`: `OK`, `REDIRECT_BLOCKED`, `TOO_MANY_REDIRECTS`, `REDIRECT_INVALID` (missing/unparseable Location), `DNS_FAILED`, `CONNECT_FAILED`, `TLS_FAILED`, `TIMEOUT`, `RESPONSE_INVALID`. For anything but `OK`, `status` may be `null` and `hops` holds what was reached; `hops[last].error` is a fixed code, never raw exception text.

## 3. `POST /api/v1/public/scan/tls`

Request:

| field | type | notes |
|---|---|---|
| `host` | string, required | hostname or public IP literal, no scheme/path |
| `port` | int, default `443` | allowed: `443, 8443, 465, 636, 853, 993, 995` (implicit TLS only, no STARTTLS) |
| `checkProtocols` | boolean, default `true` | probe TLS 1.0/1.1/1.2/1.3 with separate real handshakes |
| `checkCiphers` | boolean, default `true` | enumerate accepted suites for 1.2 and 1.3 |
| `checkHsts` | boolean, default `true` | one `HEAD /` over HTTPS (only on ports 443, 8443) |

Response `data`:

```json
{
  "outcome": "OK",
  "host": "example.com", "port": 443, "remoteAddress": "93.184.216.34",
  "negotiated": { "protocol": "TLSv1.3", "cipherSuite": "TLS_AES_256_GCM_SHA384", "alpn": "h2" },
  "alpn": { "offered": ["h2", "http/1.1"], "negotiated": "h2", "http2": true },
  "certificates": [
    { "index": 0, "role": "LEAF", "subject": "CN=example.com", "issuer": "CN=DigiCert ...",
      "serialNumber": "0A1B...", "notBefore": "2026-01-01T00:00:00Z", "notAfter": "2027-02-01T23:59:59Z",
      "daysToExpiry": 40, "expired": false, "selfSigned": false, "isCa": false,
      "sans": [ { "type": "DNS", "value": "example.com" } ],
      "keyAlgorithm": "EC", "keySize": 256, "signatureAlgorithm": "SHA384withECDSA",
      "sha256Fingerprint": "AB:CD:...", "ocspUrls": ["http://ocsp.example"], "crlUrls": ["http://crl.example/x.crl"],
      "caIssuerUrls": ["http://ca.example/issuer.crt"] }
  ],
  "daysToExpiry": 40,
  "chainComplete": true,
  "trust": { "trusted": true, "errorCode": null, "hostnameMatches": true },
  "protocols": { "TLSv1.0": false, "TLSv1.1": false, "TLSv1.2": true, "TLSv1.3": true },
  "ciphers": {
    "TLSv1.3": [ { "name": "TLS_AES_256_GCM_SHA384", "forwardSecrecy": true } ],
    "TLSv1.2": [ { "name": "TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384", "forwardSecrecy": true } ]
  },
  "hsts": { "checked": true, "present": true, "header": "max-age=31536000; includeSubDomains", "maxAgeSeconds": 31536000, "includeSubDomains": true, "preload": false },
  "partial": false,
  "timing": { "dnsMs": 5, "connectMs": 30, "tlsMs": 60, "totalMs": 2300 }
}
```

Notes:
- `trust.errorCode`: `null` when trusted, else one of `EXPIRED`, `NOT_YET_VALID`, `UNTRUSTED_ROOT`, `INCOMPLETE_CHAIN`, `SELF_SIGNED`, `HOSTNAME_MISMATCH`, `REVOKED`, `INVALID`. Trust is validated against the JVM's default CA store; the handshake still completes so the chain can always be shown.
- `chainComplete`: the sent certificates link up (each signed by the next) and reach a trusted root (a certificate that is a trust anchor or is issued by one). A missing intermediate gives `false`; extra cross-signed certificates after the root do not matter.
- `protocols` values: `true` accepted, `false` refused. TLS 1.0/1.1 are probed with a raw ClientHello (the JVM refuses to speak them), the others with a normal handshake limited to that protocol. `null` means the probe could not be completed (timeout/deadline).
- `ciphers` are found by repeatedly offering the JVM-supported suites (without NULL/anon/export) and removing the one the server picks; suites that the JVM itself disables (3DES, RC4, ...) are never offered, so "not listed" does not prove "not supported" for those. Legacy suites on TLS 1.0/1.1 are not enumerated.
- `partial: true` when the 25 s deadline stopped optional probes. `outcome`: `OK`, `DNS_FAILED`, `CONNECT_FAILED`, `TLS_FAILED` (handshake refused; then no certificates), `TIMEOUT`.
- `hsts.checked` is false when disabled or the port is not 443/8443.

## 4. `POST /api/v1/public/scan/dns`

Request:

| field | type | notes |
|---|---|---|
| `name` | string, required | hostname (IDN accepted, trailing dot ok). For `PTR` an IPv4/IPv6 address or an `in-addr.arpa`/`ip6.arpa` name |
| `types` | array, default `["A","AAAA","CNAME","MX","TXT","NS"]` | any of `A, AAAA, CNAME, MX, TXT, NS, SOA, CAA, PTR`; max 9 |

Queries go to public recursive resolvers (default `1.1.1.1`, `8.8.8.8`), never to the host's internal DNS. Internal names (`localhost`, `*.local`, `*.internal`, single labels) and private addresses for PTR are refused with `403 TARGET_NOT_ALLOWED`.

Response `data`:

```json
{
  "name": "example.com",
  "results": [
    { "type": "A", "status": "OK", "records": [ { "name": "example.com", "ttl": 300, "data": "93.184.216.34", "fields": {} } ] },
    { "type": "MX", "status": "OK", "records": [ { "name": "example.com", "ttl": 300, "data": "10 mail.example.com", "fields": { "priority": 10, "exchange": "mail.example.com" } } ] },
    { "type": "CAA", "status": "NODATA", "records": [] }
  ],
  "totalMs": 85
}
```

`status`: `OK`, `NODATA` (name exists, no such record), `NXDOMAIN`, `SERVFAIL`, `REFUSED`, `TIMEOUT`, `ERROR`. `fields` per type: MX `{priority, exchange}`, SOA `{mname, rname, serial, refresh, retry, expire, minimum}`, CAA `{flags, tag, value}`, TXT `{strings: [...]}` (`data` is the strings joined), others empty. CNAME chains seen in the answer to an `A`/`AAAA` query are included in the `A`/`AAAA` records list with type shown in `fields.recordType`.

## 5. Security rules (what the scanner enforces)

- Schemes `http`/`https`; port allow-lists above; `user:pass@`, backslashes, control characters, spaces rejected; fragment dropped.
- Hostname normalised (IDN -> punycode, lower case, trailing dot removed). Only canonical dotted IPv4 or a bracketed IPv6 literal count as IP literals; decimal (`2130706433`), octal (`0177.0.0.1`), hex (`0x7f.1`), short (`127.1`) and zone-id forms are refused.
- Blocked names: `localhost`, `*.localhost`, `*.local`, `*.localdomain`, `*.internal`, `*.lan`, `*.home.arpa`, `metadata.google.internal`, single labels, `*.in-addr.arpa`/`*.ip6.arpa` for HTTP/TLS.
- We resolve the name ourselves, **every** returned address must be public; one bad address blocks the target (rebinding mixes). Blocked ranges: IPv4 `0/8`, `10/8`, `100.64/10` (CGNAT, includes `100.100.100.200`), `127/8`, `169.254/16` (includes `169.254.169.254`, `169.254.170.2`), `172.16/12`, `192.0.0/24`, `192.0.2/24`, `192.88.99/24`, `192.168/16`, `198.18/15`, `198.51.100/24`, `203.0.113/24`, `224/4`, `240/4`, `168.63.129.16`; IPv6 `::/8` (unspecified, loopback, IPv4-compatible), `fc00::/7` (includes `fd00:ec2::254`), `fe80::/10`, `fec0::/10`, `ff00::/8`, `2001::/32` (Teredo), `2001:db8::/32`, `2002::/16` (6to4), `64:ff9b::/96`, `64:ff9b:1::/48`, `100::/64`; IPv4-mapped IPv6 is checked as IPv4.
- The connection goes only to the validated address (pinned); the original name is sent as `Host` and SNI. No re-resolution, so no DNS-rebinding window. Every redirect hop repeats all checks. No proxy, no cookies, no authorization forwarded; only allow-listed request headers.
- Limits: name lookup 3 s (then `DNS_FAILED`), connect 5 s, TLS handshake 5 s, read 5 s per read, total 12 s (http) / 25 s (tls) / 10 s (dns); response body counted up to 1 MiB; headers max 100 / 16 KB; 5 redirects; 16 concurrent scans (queue 16, then `SCAN_BUSY`); per IP `http` 20/min, `tls` 10/min, `dns` 30/min (Redis, `RATE_LIMITED`) and an in-process per-IP guard of 40 scans/min across all three plus a global cap of 600/min.
- Only aggregate Micrometer counters (`shadowtools.scanner.requests{type,outcome}`) are kept.

## 6. Manual smoke tests (against a running stack)

```bash
BASE=http://localhost:8081   # or the nginx front, e.g. https://localhost/api

# allowed
curl -s -X POST $BASE/api/v1/public/scan/http -H 'Content-Type: application/json' \
  -d '{"url":"https://example.com/","method":"GET","followRedirects":true,"maxRedirects":5}'
curl -s -X POST $BASE/api/v1/public/scan/http -H 'Content-Type: application/json' \
  -d '{"url":"http://example.com/","method":"HEAD"}'
curl -s -X POST $BASE/api/v1/public/scan/tls -H 'Content-Type: application/json' \
  -d '{"host":"example.com","port":443}'
curl -s -X POST $BASE/api/v1/public/scan/dns -H 'Content-Type: application/json' \
  -d '{"name":"example.com","types":["A","AAAA","MX","TXT","NS","SOA","CAA"]}'

# each of these must answer 403 TARGET_NOT_ALLOWED (or 400 INVALID_TARGET)
for u in http://localhost/ http://127.0.0.1/ http://2130706433/ http://0x7f.1/ 'http://[::1]/' 'http://[::ffff:127.0.0.1]/' \
         http://169.254.169.254/latest/meta-data/ http://metadata.google.internal/ http://10.0.0.1/ \
         http://192.168.1.1/ http://100.100.100.200/ 'http://user:pw@example.com/' ftp://example.com/ file:///etc/passwd \
         http://example.com:22/ http://example.com:6379/ ; do
  printf '%s -> ' "$u"
  curl -s -o /dev/null -w '%{http_code}\n' -X POST $BASE/api/v1/public/scan/http \
    -H 'Content-Type: application/json' -d "{\"url\":\"$u\"}"
done
curl -s -X POST $BASE/api/v1/public/scan/tls -H 'Content-Type: application/json' -d '{"host":"127.0.0.1"}'
curl -s -X POST $BASE/api/v1/public/scan/dns -H 'Content-Type: application/json' -d '{"name":"localhost"}'
```

Configuration (`app.scanner.*`, defaults in `ScannerProperties`): ports, timeouts, caps, `workers`/`queue-size`, `per-ip-per-minute`, `global-per-minute`, `dns-servers`. The Redis per-route limits live in `api-rate-limits.yml`. `app.scanner.test-allowed-hosts` exists only for tests (host names exempt from the address/port policy); it must stay empty and the backend refuses to start with it set in the `prod` profile.

Tests: `cd learning-mode/backend && mvn -q -B test -Dtest='*Scanner*,LegacyTlsProbeTest,TargetGuardTest,IpPolicyTest'` (no internet needed; they use loopback servers and an injected resolver).
