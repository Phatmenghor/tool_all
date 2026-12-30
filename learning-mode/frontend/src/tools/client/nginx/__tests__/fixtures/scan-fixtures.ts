/* Golden fixtures for the analyzer, log and diagnostic tools: real-looking certificates (generated with openssl), curl output, logs and dig answers. */

/** Self-signed RSA 2048 certificate, CN test.example.com, SANs test.example.com, *.test.example.com, 192.0.2.10; valid 2026-12-23 to 2027-12-23. */
export const PEM_SELF_SIGNED = `-----BEGIN CERTIFICATE-----
MIIDWTCCAkGgAwIBAgIUMSP2BBm1FS1CGInUD0+Wmoc+U1cwDQYJKoZIhvcNAQEL
BQAwMTEZMBcGA1UEAwwQdGVzdC5leGFtcGxlLmNvbTEUMBIGA1UECgwLRXhhbXBs
ZSBPcmcwHhcNMjYxMjIzMTA0MTQ2WhcNMjcxMjIzMTA0MTQ2WjAxMRkwFwYDVQQD
DBB0ZXN0LmV4YW1wbGUuY29tMRQwEgYDVQQKDAtFeGFtcGxlIE9yZzCCASIwDQYJ
KoZIhvcNAQEBBQADggEPADCCAQoCggEBAKocP/0O+T8qzWDmQzEzS27QlSzOoqtK
/Ru79iB94jButtLw90mBaxGm+wLXCFm4BjS5i1R+yf7YNn4B+nyKaVdPeI6ymiDf
ShyHXPxFegXmMJI3fS0PCF2r1AaEPL8PJpkc7cFWlbkI6IrEy16Sk61eqmzGrXRI
nU0zA4E5NJb+pOwAUUj7QxTGfCHpI1Py8f7PSYOcVC/ezUWUyAuxwlMWpwbppsZR
C5mqJllgZG95p+J7yQAcAgwr5s8UYsITdoL16t1+UghFXwigB0S3vosnweooU6sn
oIaB3nYGm382TXppqGDFUY8qENu0B2GcJ33Pn46N01Ag/HqSXOAmnlkCAwEAAaNp
MGcwHQYDVR0OBBYEFHLO30hnKfo8jj2DX49bDeAY0UBTMA8GA1UdEwEB/wQFMAMB
Af8wNQYDVR0RBC4wLIIQdGVzdC5leGFtcGxlLmNvbYISKi50ZXN0LmV4YW1wbGUu
Y29thwTAAAIKMA0GCSqGSIb3DQEBCwUAA4IBAQAF/V4+oXBIznY9WxgIMVvOuUDI
AEGChc8lhzjZnNXSM1BLg4maIT3UPnOoH8fcOBz419E/9rlQ1aj4zuACuUxSYdYb
4l3DQQT/76eY/7DyBBai5pO5jg+2Rcy2rwu3KSCc3UL8utNUxLpCy+8Mj3TRTgkJ
7JRhFer1RUhzuO8FWcoZOjJHBbIuwdPRzBxKadAvBIFCNiXt71bYWismblgXsW32
aJUlDha/Th6X2C1W20psoLJbEyyJiZ4HDcGvyl2yKUrioMGgx5a150cdYm33HSJo
syUw6cExAQ9CTgJc/U7HMJcyIkT687f94WO1H3QXkPqCFDYDbr8vMyZcNpRb
-----END CERTIFICATE-----
`;

/** ECDSA P-256 leaf issued by PEM_ROOT, CN www.example.test, valid 2026-12-23 to 2027-01-12, OCSP URL set. */
export const PEM_LEAF = `-----BEGIN CERTIFICATE-----
MIICazCCAVOgAwIBAgIUZa3T7HvnSXNhuz0OcHy5nUSSiUQwDQYJKoZIhvcNAQEL
BQAwLTEVMBMGA1UEAwwMVGVzdCBSb290IENBMRQwEgYDVQQKDAtFeGFtcGxlIE9y
ZzAeFw0yNjEyMjMxMDQxNTRaFw0yNzAxMTIxMDQxNTRaMBsxGTAXBgNVBAMMEHd3
dy5leGFtcGxlLnRlc3QwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAASdaZ0hveXz
Onk/jl4wHscg+7mE1GG6ibvHy/V0OCYJ4bsRBx6DLumFupZoEGk1nPRpLlMqzvyz
qPC7ByRC8dD2o2AwXjAbBgNVHREEFDASghB3d3cuZXhhbXBsZS50ZXN0MAkGA1Ud
EwQCMAAwNAYIKwYBBQUHAQEEKDAmMCQGCCsGAQUFBzABhhhodHRwOi8vb2NzcC5l
eGFtcGxlLnRlc3QwDQYJKoZIhvcNAQELBQADggEBACv9Kg8c7zSHVeGGf2hC1/+j
Xkz1N8wEip0UxpRGGT7HRQ4ykAGJFo+TJzr01k1xJf4rSV6LrD+rWV7KBcREmEOj
JWgwdbv3+DDYHZEgAMDKBuMwgtaO4BULCak/jGijCmsOaCai+kmQJTZWkyZlj379
5LnZXW1YTdKGpvlQAP+75oIDrns/vlU/fJBaDhaNSv4PxyGmbY8cMmxC2/TUMrYy
lwvvH78YTOwYDDo+jDslUV/1Chzt/kXPEpH3stjyR121pgdjlO50nuu4uGw5Sido
/bpOQ6chqWw1TRBMSDl8YUC1MsYJ2ipE6gUhIGn0wkT6Rdix0qhKphFpG3E2y5w=
-----END CERTIFICATE-----
`;

/** Root CA that issued PEM_LEAF (RSA 2048, valid 10 years). */
export const PEM_ROOT = `-----BEGIN CERTIFICATE-----
MIIDGjCCAgKgAwIBAgIUOYwUlsXgmAbse0+xNjnHrYF04CMwDQYJKoZIhvcNAQEL
BQAwLTEVMBMGA1UEAwwMVGVzdCBSb290IENBMRQwEgYDVQQKDAtFeGFtcGxlIE9y
ZzAeFw0yNjEyMjMxMDQxNTRaFw0zNjEyMjAxMDQxNTRaMC0xFTATBgNVBAMMDFRl
c3QgUm9vdCBDQTEUMBIGA1UECgwLRXhhbXBsZSBPcmcwggEiMA0GCSqGSIb3DQEB
AQUAA4IBDwAwggEKAoIBAQCXY6B/90yXGU3R1fIX7gCi19yI6ykGAJ0UdZSNR58P
499jTYpo1RT0AxhBpl9c3HuQ+4rigsS6Gtb5smvwoDNxk7qGuyUvbKgobXFP5CWx
cbkygQEXb6uf6ElVCS1fXGkgDlWJsg9goN7QVhCZ4+HQsS5pvdfs25D0arw5uLgR
SLKUe3jGzghhmHaUZqSRrH2E7dCkFPBlaAH4UATdVEbM9wRulMCl1oLEfYHXYIw7
6xCxvZFpeGyM7eYnwVYWKYfIS3UUEi4SUdK8DofErpwfWeDdu85bMG8yrm9lyRLo
isK0icK8z0Zl6EMAK+0U9SUfkclrjOJYWl1FaQ9Aj05zAgMBAAGjMjAwMB0GA1Ud
DgQWBBS/mC4yKS6D5Wnfco3U86+mBrBt9TAPBgNVHRMBAf8EBTADAQH/MA0GCSqG
SIb3DQEBCwUAA4IBAQCPC7ObnIv5Q3my6f+9B0TdUeW0IiDABzteeG5B0garV7Xi
l2Mvvji4rG5aCXuvlNp9T35ddMXV0gEPadyFO3JjXpJ94sZ8TPtj1G8u1RktesBR
ezEO0Fl+/ab3x+5cP1diCv4u86l1QeO6vz+ERX5C+LD8i6cTBWKspGCMUTHblAYg
0oU5AH9tgjndAxXlHRd39yU/yzQSTWPLSsBiWBJR3g9Qv8LlqvwtnE3rnS3G9gBC
ZX/6hhOKaf7mS/1GobIRGAfIAwX2I08CU0Dvim+IESiKAo/FimXWu9y3FKeGxpLh
BgvykrQJv0M6LgcVIdkOCgww4C2Y7W42GuSwusRB
-----END CERTIFICATE-----
`;

export const CURL_I_WEAK = `HTTP/2 200
server: nginx/1.18.0
date: Tue, 23 Dec 2026 02:10:11 GMT
content-type: text/html; charset=UTF-8
x-powered-by: PHP/7.4.3
strict-transport-security: max-age=300
content-security-policy: default-src * 'unsafe-inline' 'unsafe-eval'
x-content-type-options: nosniff
set-cookie: PHPSESSID=3f9a1c; path=/
`;

export const CURL_I_GOOD = `HTTP/2 200
server: nginx
content-type: text/html; charset=UTF-8
strict-transport-security: max-age=63072000; includeSubDomains; preload
content-security-policy: default-src 'self'; script-src 'self' 'nonce-abc123'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; report-to csp
x-content-type-options: nosniff
referrer-policy: strict-origin-when-cross-origin
permissions-policy: camera=(), microphone=()
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-origin
`;

export const CURL_IL_REDIRECTS = `HTTP/1.1 301 Moved Permanently
Server: nginx
Location: http://www.example.com/
Content-Length: 169

HTTP/1.1 302 Found
Server: nginx
Location: https://www.example.com/

HTTP/2 200
content-type: text/html
`;

export const CURL_V = `*   Trying 93.184.216.34:443...
* Connected to example.com (93.184.216.34) port 443
* ALPN: curl offers h2,http/1.1
* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384 / x25519 / RSASSA-PSS
* ALPN: server accepted h2
> HEAD /api HTTP/2
> Host: example.com
> Origin: https://app.example.org
>
< HTTP/2 200
< access-control-allow-origin: *
< access-control-allow-credentials: true
< vary: Accept-Encoding
<
`;

export const DIG_ANSWER = `example.com.\t300\tIN\tA\t93.184.216.34
example.com.\t300\tIN\tMX\t10 mail.example.com.
example.com.\t300\tIN\tTXT\t"v=spf1 -all"
example.com.\t86400\tIN\tNS\ta.iana-servers.net.
`;

export const S_CLIENT = `CONNECTED(00000003)
---
Certificate chain
 0 s:CN = example.com
   i:C = US, O = Let's Encrypt, CN = R3
   a:PKEY: rsaEncryption, 2048 (bit); sigalg: RSA-SHA256
   v:NotBefore: Oct  1 00:00:00 2026 GMT; NotAfter: Dec 30 23:59:59 2026 GMT
---
New, TLSv1.2, Cipher is ECDHE-RSA-AES128-GCM-SHA256
Protocol  : TLSv1.2
Cipher    : ECDHE-RSA-AES128-GCM-SHA256
Verify return code: 21 (unable to verify the first certificate)
`;

export const ACCESS_LOG = `203.0.113.9 - - [23/Dec/2026:02:10:11 +0000] "GET / HTTP/1.1" 200 5120 "-" "Mozilla/5.0 (X11; Linux x86_64) Firefox/121.0" request_time=0.012 upstream_response_time="0.010" upstream_addr="10.0.0.11:3000" upstream_status="200"
203.0.113.9 - - [23/Dec/2026:02:10:12 +0000] "GET /static/app.js HTTP/1.1" 200 88211 "https://example.com/" "Mozilla/5.0 (X11; Linux x86_64) Firefox/121.0" request_time=0.003 upstream_response_time="-" upstream_addr="-" upstream_status="-"
198.51.100.7 - - [23/Dec/2026:02:10:15 +0000] "GET /api/items?id=1%20UNION%20SELECT%20username,password%20FROM%20users HTTP/1.1" 500 162 "-" "sqlmap/1.7.11#stable (https://sqlmap.org)" request_time=0.250 upstream_response_time="0.248" upstream_addr="10.0.0.12:3000" upstream_status="500"
198.51.100.7 - - [23/Dec/2026:02:10:16 +0000] "GET /.env HTTP/1.1" 404 146 "-" "sqlmap/1.7.11#stable (https://sqlmap.org)" request_time=0.001 upstream_response_time="-" upstream_addr="-" upstream_status="-"
192.0.2.44 - - [23/Dec/2026:02:11:02 +0000] "POST /wp-login.php HTTP/1.1" 200 4300 "-" "Mozilla/5.0" request_time=0.402 upstream_response_time="0.400" upstream_addr="10.0.0.11:3000" upstream_status="200"
192.0.2.44 - - [23/Dec/2026:02:11:03 +0000] "POST /wp-login.php HTTP/1.1" 200 4300 "-" "Mozilla/5.0" request_time=0.380 upstream_response_time="0.379" upstream_addr="10.0.0.11:3000" upstream_status="200"
203.0.113.20 - - [23/Dec/2026:02:11:30 +0000] "GET /api/orders HTTP/1.1" 502 157 "-" "curl/8.5.0" request_time=60.001 upstream_response_time="60.000, 0.001" upstream_addr="10.0.0.12:3000, 10.0.0.11:3000" upstream_status="504, 200"
203.0.113.21 - - [23/Dec/2026:02:12:10 +0000] "GET /../../etc/passwd HTTP/1.1" 400 150 "-" "-" request_time=0.000 upstream_response_time="-" upstream_addr="-" upstream_status="-"
203.0.113.22 - - [23/Dec/2026:02:12:44 +0000] "GET /about HTTP/2.0" 200 3012 "-" "Googlebot/2.1 (+http://www.google.com/bot.html)" request_time=0.020 upstream_response_time="0.019" upstream_addr="10.0.0.11:3000" upstream_status="200"
203.0.113.22 - - [23/Dec/2026:02:12:45 +0000] "GET /missing HTTP/2.0" 404 146 "-" "Googlebot/2.1 (+http://www.google.com/bot.html)" request_time=0.004 upstream_response_time="0.004" upstream_addr="10.0.0.11:3000" upstream_status="404"
`;

export const ACCESS_LOG_JSON = [
  '{"time_iso8601":"2026-12-23T02:10:11+00:00","remote_addr":"203.0.113.9","request":"GET /a HTTP/1.1","status":200,"body_bytes_sent":512,"request_time":0.021,"http_user_agent":"curl/8.5.0","upstream_response_time":"0.020","upstream_addr":"10.0.0.5:80"}',
  '{"time_iso8601":"2026-12-23T02:10:12+00:00","remote_addr":"203.0.113.9","request":"POST /b HTTP/1.1","status":503,"body_bytes_sent":0,"request_time":1.5,"http_user_agent":"curl/8.5.0","upstream_response_time":"1.5","upstream_addr":"10.0.0.5:80"}',
].join("\n");

export const ERROR_LOG = `2026/12/23 02:10:11 [error] 1234#1234: *5 connect() failed (111: Connection refused) while connecting to upstream, client: 203.0.113.9, server: example.com, request: "GET /api/items HTTP/1.1", upstream: "http://127.0.0.1:3000/api/items", host: "example.com"
2026/12/23 02:10:12 [error] 1234#1234: *6 connect() failed (111: Connection refused) while connecting to upstream, client: 203.0.113.10, server: example.com, request: "GET /api/orders HTTP/1.1", upstream: "http://127.0.0.1:3000/api/orders", host: "example.com"
2026/12/23 02:10:15 [error] 1234#1234: *9 open() "/var/www/html/wp-login.php" failed (2: No such file or directory), client: 198.51.100.7, server: example.com, request: "GET /wp-login.php HTTP/1.1", host: "example.com"
2026/12/23 02:14:00 [emerg] 1#1: bind() to 0.0.0.0:80 failed (98: Address already in use)
`;

export const STUB_DROPPING = `Active connections: 1020
server accepts handled requests
 1000 990 1200
Reading: 3 Writing: 17 Waiting: 1000
`;

export const NGX_PLUS_JSON = JSON.stringify({
  connections: { accepted: 100, dropped: 4, active: 10, idle: 5 },
  http: {
    server_zones: { main: { requests: 1000, processing: 2, responses: { "2xx": 900, "4xx": 40, "5xx": 60 }, discarded: 0 } },
    upstreams: {
      app: {
        peers: [
          { server: "10.0.0.1:80", state: "up", fails: 0, responses: { "5xx": 0 } },
          { server: "10.0.0.2:80", state: "unhealthy", fails: 12 },
        ],
      },
    },
  },
});
