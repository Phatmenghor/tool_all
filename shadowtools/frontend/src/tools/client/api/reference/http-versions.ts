/* Reference data: HTTP/1.1, HTTP/2, HTTP/3 and the cURL command line. */
import { sec, table, type RefSection } from "./core";

export const http11Sections: RefSection[] = [
  sec(
    "messages",
    "Message format (RFC 9112)",
    "ទម្រង់សារ (RFC 9112)",
    table(`
Request line|METHOD SP request-target SP HTTP-version CRLF. Targets: origin-form (/path?q), absolute-form (proxies), authority-form (CONNECT), asterisk-form (OPTIONS *).|METHOD SP request-target SP HTTP-version CRLF។ គោលដៅ៖ origin-form (/path?q) absolute-form (proxy) authority-form (CONNECT) asterisk-form (OPTIONS *)។|GET /search?q=km HTTP/1.1|rfc9112#section-3
Status line|HTTP-version SP status-code SP reason-phrase CRLF. The reason phrase is optional text and carries no meaning.|HTTP-version SP status-code SP reason-phrase CRLF។ reason phrase ជាអត្ថបទស្រេចចិត្ត ហើយគ្មានអត្ថន័យ។|HTTP/1.1 200 OK|rfc9112#section-4
Header fields|Name: value lines, names case-insensitive, ended by an empty line (CRLF CRLF). Line folding (obs-fold) is forbidden.|បន្ទាត់ Name: value ឈ្មោះមិនប្រកាន់អក្សរតូចធំ បញ្ចប់ដោយបន្ទាត់ទទេ (CRLF CRLF)។ ហាមការបត់បន្ទាត់ (obs-fold)។|Host: example.com|rfc9112#section-5
Message body framing|Length comes from Transfer-Encoding: chunked, else Content-Length, else connection close (responses only). Both headers together is a smuggling risk.|ប្រវែងមកពី Transfer-Encoding: chunked បើមិនដូច្នោះ Content-Length បើមិនដូច្នោះបិទការតភ្ជាប់ (ការឆ្លើយតបប៉ុណ្ណោះ)។ header ទាំងពីរជាមួយគ្នាជាហានិភ័យ smuggling។|Content-Length: 12|rfc9112#section-6
Chunked transfer coding|Each chunk: hex size CRLF data CRLF, ended by 0 CRLF, optional trailers, CRLF. Lets servers stream without knowing the length.|chunk នីមួយៗ៖ ទំហំ hex CRLF ទិន្នន័យ CRLF បញ្ចប់ដោយ 0 CRLF trailer ស្រេចចិត្ត CRLF។ អនុញ្ញាតឲ្យម៉ាស៊ីនមេស្ទ្រីមដោយមិនដឹងប្រវែង។|5\\r\\nhello\\r\\n0\\r\\n\\r\\n|rfc9112#section-7.1
Host header is mandatory|A request without Host (or with several) must be answered with 400. It enables name-based virtual hosting.|សំណើគ្មាន Host (ឬមានច្រើន) ត្រូវតែឆ្លើយ 400។ វាអនុញ្ញាត virtual hosting តាមឈ្មោះ។|Host: api.example.com|rfc9112#section-3.2
`),
  ),
  sec(
    "connections",
    "Connections and pipelining",
    "ការតភ្ជាប់ និង pipelining",
    table(`
Persistent connections|Default in HTTP/1.1: connections stay open for more requests; Connection: close ends it after the response. HTTP/1.0 needed Connection: keep-alive.|លំនាំដើមក្នុង HTTP/1.1៖ ការតភ្ជាប់នៅបើកសម្រាប់សំណើបន្ថែម Connection: close បញ្ចប់បន្ទាប់ពីការឆ្លើយតប។ HTTP/1.0 ត្រូវការ Connection: keep-alive។|Connection: keep-alive|rfc9112#section-9.3
Pipelining|Several requests may be sent without waiting; responses return in order. Head-of-line blocking and broken intermediaries made browsers disable it.|អាចផ្ញើសំណើច្រើនដោយមិនរង់ចាំ ការឆ្លើយតបត្រឡប់តាមលំដាប់។ head-of-line blocking និង intermediary ខូចធ្វើឲ្យកម្មវិធីរុករកបិទវា។||rfc9112#section-9.3.2
Six connections per host|Browsers open about 6 parallel TCP connections per origin to work around head-of-line blocking; HTTP/2 removes the need.|កម្មវិធីរុករកបើកការតភ្ជាប់ TCP ស្របគ្នាប្រហែល 6 ក្នុងមួយ origin ដើម្បីជៀស head-of-line blocking HTTP/2 លុបតម្រូវការនេះ។||
Upgrade mechanism|Upgrade: websocket (with Connection: Upgrade) switches protocol after 101 Switching Protocols.|Upgrade: websocket (ជាមួយ Connection: Upgrade) ប្តូរពិធីការបន្ទាប់ពី 101 Switching Protocols។|Connection: Upgrade|rfc9110#section-7.8
100-continue|Send headers with Expect: 100-continue, wait for 100 (or final status) before uploading a large body.|ផ្ញើ header ជាមួយ Expect: 100-continue រង់ចាំ 100 (ឬស្ថានភាពចុងក្រោយ) មុនផ្ទុកឡើង body ធំ។|Expect: 100-continue|rfc9110#section-10.1.1
Request smuggling|Disagreement between front and back end about message length (CL.TE, TE.CL). Reject ambiguous requests and normalise at the edge.|ភាពមិនស្របគ្នារវាងផ្នែកមុខ និងក្រោយអំពីប្រវែងសារ (CL.TE, TE.CL)។ បដិសេធសំណើមិនច្បាស់លាស់ និងធ្វើឲ្យធម្មតានៅ edge។||rfc9112#section-11.2
Text protocol|HTTP/1.1 is human-readable text over TCP, easy to debug with curl -v or netcat, but headers are repeated uncompressed on every request.|HTTP/1.1 ជាអត្ថបទអានបានលើ TCP ងាយ debug ជាមួយ curl -v ឬ netcat ប៉ុន្តែ header ត្រូវបានធ្វើម្តងទៀតមិនបង្រួមលើគ្រប់សំណើ។|nc example.com 80|
`),
  ),
];

export const http2Sections: RefSection[] = [
  sec(
    "frames",
    "Frame types (RFC 9113)",
    "ប្រភេទ frame (RFC 9113)",
    table(`
DATA (0x0)|Carries the request or response body of a stream; subject to flow control; may carry END_STREAM and padding.|ដឹក body សំណើ ឬការឆ្លើយតបនៃ stream ស្ថិតក្រោមការគ្រប់គ្រង flow ហើយអាចមាន END_STREAM និង padding។||rfc9113#section-6.1
HEADERS (0x1)|Opens a stream and carries a HPACK-compressed header block; END_HEADERS and END_STREAM flags.|បើក stream ហើយដឹកប្លុក header ដែលបង្រួមដោយ HPACK ជាមួយ flag END_HEADERS និង END_STREAM។||rfc9113#section-6.2
PRIORITY (0x2)|Deprecated stream dependency scheme; replaced by the Priority header (RFC 9218).|គ្រោងការណ៍ពឹងផ្អែក stream ដែលហួសសម័យ ជំនួសដោយ header Priority (RFC 9218)។||rfc9113#section-6.3
RST_STREAM (0x3)|Abruptly ends one stream with an error code (CANCEL, REFUSED_STREAM) without closing the connection.|បញ្ចប់ stream មួយភ្លាមៗជាមួយកូដកំហុស (CANCEL, REFUSED_STREAM) ដោយមិនបិទការតភ្ជាប់។||rfc9113#section-6.4
SETTINGS (0x4)|Connection parameters: HEADER_TABLE_SIZE, ENABLE_PUSH, MAX_CONCURRENT_STREAMS, INITIAL_WINDOW_SIZE, MAX_FRAME_SIZE, MAX_HEADER_LIST_SIZE; each side ACKs.|ប៉ារ៉ាម៉ែត្រការតភ្ជាប់៖ HEADER_TABLE_SIZE, ENABLE_PUSH, MAX_CONCURRENT_STREAMS, INITIAL_WINDOW_SIZE, MAX_FRAME_SIZE, MAX_HEADER_LIST_SIZE ភាគីនីមួយៗ ACK។||rfc9113#section-6.5
PUSH_PROMISE (0x5)|Announces a server-pushed resource. Server push is effectively removed: Chrome dropped it in 2022 and most servers disable it; use 103 Early Hints.|ប្រកាស resource ដែលម៉ាស៊ីនមេរុញ។ server push ត្រូវបានលុបជាក់ស្តែង៖ Chrome ដកវាក្នុងឆ្នាំ 2022 ហើយម៉ាស៊ីនមេភាគច្រើនបិទវា ប្រើ 103 Early Hints។||rfc9113#section-6.6
PING (0x6)|8 opaque bytes echoed with ACK; measures round-trip time and keeps connections alive.|8 បៃអាថ៌កំបាំងដែលឆ្លុះជាមួយ ACK វាស់ពេលវេលា round-trip និងរក្សាការតភ្ជាប់។||rfc9113#section-6.7
GOAWAY (0x7)|Graceful shutdown: last processed stream id plus an error code; new streams must use a new connection.|ការបិទដោយសុភាព៖ id stream ចុងក្រោយដែលបានដំណើរការ និងកូដកំហុស stream ថ្មីត្រូវប្រើការតភ្ជាប់ថ្មី។||rfc9113#section-6.8
WINDOW_UPDATE (0x8)|Increases the flow-control window of a stream or the whole connection by up to 2^31-1 bytes.|បង្កើនបង្អួច flow-control នៃ stream ឬការតភ្ជាប់ទាំងមូលរហូតដល់ 2^31-1 បៃ។||rfc9113#section-6.9
CONTINUATION (0x9)|Continues a header block that did not fit in one frame. Floods of CONTINUATION frames are an attack vector (CVE-2024-27983 class).|បន្តប្លុក header ដែលមិនដាក់ចូល frame មួយ។ ទឹកជំនន់ frame CONTINUATION ជាវ៉ិចទ័រវាយប្រហារ (ថ្នាក់ CVE-2024-27983)។||rfc9113#section-6.10
Frame layout|9-byte header: 24-bit length, 8-bit type, 8-bit flags, 1 reserved bit + 31-bit stream id, then the payload. Default max payload 16384 bytes.|header 9 បៃ៖ ប្រវែង 24 ប៊ីត ប្រភេទ 8 ប៊ីត flag 8 ប៊ីត ប៊ីតរក្សាទុក 1 + stream id 31 ប៊ីត បន្ទាប់មក payload។ payload អតិបរមាលំនាំដើម 16384 បៃ។||rfc9113#section-4.1
`),
  ),
  sec(
    "streams",
    "Streams and multiplexing",
    "stream និង multiplexing",
    table(`
Multiplexing|Many request/response exchanges (streams) interleave on one TCP connection, removing HTTP-level head-of-line blocking; TCP-level HOL remains, which HTTP/3 solves.|ការផ្លាស់ប្តូរសំណើ/ការឆ្លើយតបច្រើន (stream) ជាប់គ្នាលើការតភ្ជាប់ TCP មួយ លុប HOL ត្រឹមកម្រិត HTTP តែ HOL កម្រិត TCP នៅ ដែល HTTP/3 ដោះស្រាយ។||rfc9113#section-5
Stream ids|Client-initiated streams have odd ids, server-initiated even; ids only increase and are never reused. Stream 0 is the connection.|stream ដែល client ចាប់ផ្ដើមមាន id សេស ម៉ាស៊ីនមេគូ id កើនឡើងតែមួយ មិនត្រូវប្រើឡើងវិញ។ Stream 0 គឺជាការតភ្ជាប់។||rfc9113#section-5.1.1
Stream states|idle, open, half-closed (local/remote), closed, reserved (push). END_STREAM moves to half-closed, RST_STREAM to closed.|idle, open, half-closed (local/remote), closed, reserved (push)។ END_STREAM ទៅ half-closed RST_STREAM ទៅ closed។||rfc9113#section-5.1
Pseudo-headers|:method, :scheme, :authority, :path in requests and :status in responses; they come first, lower-case, and replace the request line and Host.|:method, :scheme, :authority, :path ក្នុងសំណើ និង :status ក្នុងការឆ្លើយតប ពួកវាមកមុន អក្សរតូច ហើយជំនួស request line និង Host។|:method: GET|rfc9113#section-8.3
Forbidden connection headers|Connection, Keep-Alive, Proxy-Connection, Transfer-Encoding and Upgrade must not appear; header names must be lower case.|Connection, Keep-Alive, Proxy-Connection, Transfer-Encoding និង Upgrade មិនត្រូវលេចឡើង ឈ្មោះ header ត្រូវតែអក្សរតូច។||rfc9113#section-8.2.2
Negotiation|Over TLS via ALPN token h2; cleartext upgrade (h2c) is deprecated, prior knowledge is used in gRPC.|លើ TLS តាម ALPN token h2 ការ upgrade cleartext (h2c) ត្រូវបានបោះបង់ចោល gRPC ប្រើ prior knowledge។|ALPN: h2, http/1.1|rfc9113#section-3.2
Connection preface|Client sends the 24-byte string PRI * HTTP/2.0 SM then a SETTINGS frame.|client ផ្ញើខ្សែ 24 បៃ PRI * HTTP/2.0 SM បន្ទាប់មក frame SETTINGS។|PRI * HTTP/2.0\\r\\n\\r\\nSM\\r\\n\\r\\n|rfc9113#section-3.4
`),
  ),
  sec(
    "compression",
    "HPACK and flow control",
    "HPACK និង flow control",
    table(`
HPACK static table|61 predefined header fields (index 2 is :method GET, 8 is :status 200) referenced by a single index byte.| វាល header 61 កំណត់ជាមុន (index 2 គឺ :method GET, 8 គឺ :status 200) យោងដោយបៃ index តែមួយ។||rfc7541#appendix-A
HPACK dynamic table|Per-connection table of recently used headers (default 4096 bytes) so repeated headers cost a few bits. Huffman coding shrinks literal strings.|តារាងក្នុងមួយការតភ្ជាប់នៃ header ដែលប្រើថ្មីៗ (លំនាំដើម 4096 បៃ) ដូច្នេះ header ដដែលៗត្រូវចំណាយប៊ីតតិចតួច។ Huffman កាត់បន្ថយខ្សែអក្សរ literal។||rfc7541#section-2.3.2
Never-indexed literals|Sensitive headers (Authorization, short Cookie values) are marked never-indexed to resist CRIME-style compression attacks.|header រសើប (Authorization, តម្លៃ Cookie ខ្លី) ត្រូវបានសម្គាល់ never-indexed ដើម្បីទប់ទល់ការវាយប្រហារបង្រួមបែប CRIME។||rfc7541#section-7.1
Flow control|Credit-based per stream and per connection; default window 65535 bytes; only DATA frames count. The receiver grants more with WINDOW_UPDATE.|ផ្អែកលើឥណទានក្នុងមួយ stream និងក្នុងមួយការតភ្ជាប់ បង្អួចលំនាំដើម 65535 បៃ មានតែ frame DATA ទេដែលរាប់។ អ្នកទទួលផ្តល់បន្ថែមដោយ WINDOW_UPDATE។||rfc9113#section-5.2
Prioritisation|The RFC 7540 tree is deprecated; use the extensible Priority header (u=urgency 0-7, i=incremental) of RFC 9218.|ដើមឈើ RFC 7540 ត្រូវបានបោះបង់ចោល ប្រើ header Priority ដែលអាចពង្រីកបាន (u=urgency 0-7, i=incremental) នៃ RFC 9218។|Priority: u=1, i|rfc9218
Error codes|NO_ERROR 0, PROTOCOL_ERROR 1, INTERNAL_ERROR 2, FLOW_CONTROL_ERROR 3, SETTINGS_TIMEOUT 4, STREAM_CLOSED 5, FRAME_SIZE_ERROR 6, REFUSED_STREAM 7, CANCEL 8, COMPRESSION_ERROR 9, CONNECT_ERROR 10, ENHANCE_YOUR_CALM 11, INADEQUATE_SECURITY 12, HTTP_1_1_REQUIRED 13.|NO_ERROR 0, PROTOCOL_ERROR 1, INTERNAL_ERROR 2, FLOW_CONTROL_ERROR 3, SETTINGS_TIMEOUT 4, STREAM_CLOSED 5, FRAME_SIZE_ERROR 6, REFUSED_STREAM 7, CANCEL 8, COMPRESSION_ERROR 9, CONNECT_ERROR 10, ENHANCE_YOUR_CALM 11, INADEQUATE_SECURITY 12, HTTP_1_1_REQUIRED 13។||rfc9113#section-7
Rapid Reset|Attackers open and instantly RST_STREAM streams to exhaust servers (CVE-2023-44487). Limit stream resets per connection.|អ្នកវាយប្រហារបើក និង RST_STREAM stream ភ្លាមៗដើម្បីបំផ្លាញម៉ាស៊ីនមេ (CVE-2023-44487)។ កំណត់ការកំណត់ stream ឡើងវិញក្នុងមួយការតភ្ជាប់។||https://www.cve.org/CVERecord?id=CVE-2023-44487
Server push removed|Browsers removed support; servers should send Link: rel=preload via 103 Early Hints instead.|កម្មវិធីរុករកបានលុបការគាំទ្រ ម៉ាស៊ីនមេគួរផ្ញើ Link: rel=preload តាម 103 Early Hints ជំនួស។|Link: </app.css>; rel=preload; as=style|rfc8297
`),
  ),
];

export const http3Sections: RefSection[] = [
  sec(
    "quic",
    "QUIC transport (RFC 9000)",
    "ដឹកជញ្ជូន QUIC (RFC 9000)",
    table(`
QUIC over UDP|HTTP/3 runs on QUIC, a multiplexed, encrypted transport over UDP port 443 with TLS 1.3 built in (RFC 9001).|HTTP/3 ដំណើរការលើ QUIC ជាការដឹកជញ្ជូន multiplexed អ៊ិនគ្រីបលើ UDP ច្រក 443 ជាមួយ TLS 1.3 ភ្ជាប់មកស្រាប់ (RFC 9001)។||rfc9000
No TCP head-of-line blocking|Loss on one QUIC stream stalls only that stream; other streams keep flowing, unlike HTTP/2 over TCP.|ការបាត់បង់លើ QUIC stream មួយបន្ថយតែ stream នោះ stream ផ្សេងបន្តហូរ មិនដូច HTTP/2 លើ TCP។||rfc9000#section-2
Faster handshake|1 RTT to establish transport and TLS together; 0-RTT resumption can send data immediately, but 0-RTT data is replayable (only idempotent requests, see 425 Too Early).|1 RTT ដើម្បីបង្កើតការដឹកជញ្ជូន និង TLS ជាមួយគ្នា 0-RTT resumption អាចផ្ញើទិន្នន័យភ្លាមៗ ប៉ុន្តែទិន្នន័យ 0-RTT អាច replay បាន (តែសំណើ idempotent មើល 425 Too Early)។||rfc9001#section-4.6
Connection migration|Connections are identified by connection IDs, not the IP/port 4-tuple, so a phone moving from Wi-Fi to cellular keeps its connection.|ការតភ្ជាប់ត្រូវបានកំណត់អត្តសញ្ញាណដោយ connection ID មិនមែន 4-tuple IP/port ដូច្នេះទូរស័ព្ទប្តូរពី Wi-Fi ទៅ cellular រក្សាការតភ្ជាប់។||rfc9000#section-9
Encrypted headers|Almost the whole transport header is encrypted, which makes middlebox ossification harder but needs QUIC-aware monitoring.|ស្ទើរតែទាំងមូលនៃ header ដឹកជញ្ជូនត្រូវបានអ៊ិនគ្រីប ធ្វើឲ្យ middlebox ossification លំបាក ប៉ុន្តែត្រូវការការត្រួតពិនិត្យដែលស្គាល់ QUIC។||rfc9000#section-12
Stream types|Bidirectional streams carry requests; unidirectional streams carry control (type 0x00), QPACK encoder (0x02) and decoder (0x03) data.|stream ទ្វេទិសដឹកសំណើ stream ឯកទិសដឹកទិន្នន័យ control (ប្រភេទ 0x00) QPACK encoder (0x02) និង decoder (0x03)។||rfc9114#section-6
`),
  ),
  sec(
    "http3",
    "HTTP/3 mapping (RFC 9114)",
    "ការគូសផែនទី HTTP/3 (RFC 9114)",
    table(`
Same semantics|Methods, status codes, headers and caching work exactly as in RFC 9110; only the wire format changes.|method កូដស្ថានភាព header និង cache ដំណើរការដូចក្នុង RFC 9110 ទាំងស្រុង មានតែទម្រង់លើខ្សែប្តូរ។||rfc9114
Frames|DATA 0x00, HEADERS 0x01, CANCEL_PUSH 0x03, SETTINGS 0x04, PUSH_PROMISE 0x05, GOAWAY 0x07, MAX_PUSH_ID 0x0d. No per-frame flow control (QUIC handles it).|DATA 0x00, HEADERS 0x01, CANCEL_PUSH 0x03, SETTINGS 0x04, PUSH_PROMISE 0x05, GOAWAY 0x07, MAX_PUSH_ID 0x0d។ គ្មាន flow control ក្នុងមួយ frame (QUIC គ្រប់គ្រង)។||rfc9114#section-7.2
QPACK|Header compression adapted from HPACK (RFC 9204): an encoder stream and decoder stream keep the dynamic table in sync without blocking, with a bounded number of blocked streams.|ការបង្រួម header ដែលកែពី HPACK (RFC 9204)៖ encoder stream និង decoder stream រក្សាតារាងថាមវន្តឲ្យសមកាលដោយមិនរារាំង ជាមួយចំនួន stream ត្រូវបានរារាំងមានកំណត់។||rfc9204
Discovery with Alt-Svc|A server announces HTTP/3 on an HTTP/1.1 or 2 response; the browser then races QUIC. DNS HTTPS records can advertise h3 directly.|ម៉ាស៊ីនមេប្រកាស HTTP/3 លើការឆ្លើយតប HTTP/1.1 ឬ 2 បន្ទាប់មកកម្មវិធីរុករកប្រកួត QUIC។ កំណត់ត្រា DNS HTTPS អាចប្រកាស h3 ដោយផ្ទាល់។|Alt-Svc: h3=":443"; ma=86400|rfc7838
ALPN|The ALPN token is h3 (h3-29 etc. were drafts).|ALPN token គឺ h3 (h3-29 ជាដើមជាសេចក្តីព្រាង)។|ALPN: h3|rfc9114#section-3.1
Fallback|UDP may be blocked by firewalls; clients must fall back to HTTP/2 or 1.1 over TCP, so keep both enabled.|firewall អាចរារាំង UDP client ត្រូវថយទៅ HTTP/2 ឬ 1.1 លើ TCP ដូច្នេះបើកទាំងពីរ។||rfc9114#section-3.3
Testing|curl --http3 https://example.com (needs a QUIC-enabled build); check chrome://net-export or the Alt-Svc header.|curl --http3 https://example.com (ត្រូវការ build ដែលគាំទ្រ QUIC) ពិនិត្យ chrome://net-export ឬ header Alt-Svc។|curl --http3 -I https://example.com|
Error codes|H3_NO_ERROR 0x0100, H3_GENERAL_PROTOCOL_ERROR 0x0101, H3_INTERNAL_ERROR 0x0102, H3_REQUEST_REJECTED 0x010b, H3_REQUEST_CANCELLED 0x010c, H3_VERSION_FALLBACK 0x0110.|H3_NO_ERROR 0x0100, H3_GENERAL_PROTOCOL_ERROR 0x0101, H3_INTERNAL_ERROR 0x0102, H3_REQUEST_REJECTED 0x010b, H3_REQUEST_CANCELLED 0x010c, H3_VERSION_FALLBACK 0x0110។||rfc9114#section-8.1
Datagrams and WebTransport|HTTP Datagrams (RFC 9297) and WebTransport build unreliable and multi-stream messaging on HTTP/3.|HTTP Datagrams (RFC 9297) និង WebTransport បង្កើតសារមិនអាចទុកចិត្តបាន និងច្រើន stream លើ HTTP/3។||rfc9297
`),
  ),
];

export const curlSections: RefSection[] = [
  sec(
    "request",
    "Request and method",
    "សំណើ និង method",
    table(`
-X, --request|Set the request method. Not needed for GET or when -d implies POST; with -I use HEAD.|កំណត់ method សំណើ។ មិនត្រូវការសម្រាប់ GET ឬពេល -d បង្កប់ POST ជាមួយ -I ប្រើ HEAD។|curl -X DELETE https://api.example.com/users/42|https://curl.se/docs/manpage.html#-X
-H, --header|Add or replace a header; repeat it. A header with an empty value ("Name;") sends an empty header, "Name:" removes one.|បន្ថែម ឬជំនួស header ធ្វើម្តងទៀតបាន។ header មានតម្លៃទទេ ("Name;") ផ្ញើ header ទទេ "Name:" លុបមួយ។|curl -H "Accept: application/json" -H "X-Id: 7" https://api.example.com|https://curl.se/docs/manpage.html#-H
-d, --data|POST body as application/x-www-form-urlencoded (sets POST). @file reads a file; newlines are stripped, use --data-binary to keep them.|body POST ជា application/x-www-form-urlencoded (កំណត់ POST)។ @file អានឯកសារ បន្ទាត់ថ្មីត្រូវបានដក ប្រើ --data-binary ដើម្បីរក្សា។|curl -d "a=1&b=2" https://api.example.com/form|https://curl.se/docs/manpage.html#-d
--data-raw|Like -d but no @ interpretation: safe for literal values starting with @.|ដូច -d ប៉ុន្តែគ្មានការបកស្រាយ @៖ សុវត្ថិភាពសម្រាប់តម្លៃ literal ដែលចាប់ផ្ដើមដោយ @។|curl --data-raw '@not-a-file' https://api.example.com|https://curl.se/docs/manpage.html#--data-raw
--data-binary|Send the body exactly as is (no newline stripping), also from @file.|ផ្ញើ body ដូចដើម (គ្មានការដកបន្ទាត់ថ្មី) ក៏ពី @file។|curl --data-binary @payload.bin https://api.example.com|https://curl.se/docs/manpage.html#--data-binary
--data-urlencode|URL-encode the value for you (name=content or =content).|អ៊ិនកូដ URL តម្លៃឲ្យអ្នក (name=content ឬ =content)។|curl --data-urlencode "q=a b&c" https://api.example.com/s|https://curl.se/docs/manpage.html#--data-urlencode
--json|Send JSON: sets Content-Type and Accept to application/json and implies POST (curl 7.82+).|ផ្ញើ JSON៖ កំណត់ Content-Type និង Accept ជា application/json ហើយបង្កប់ POST (curl 7.82+)។|curl --json '{"name":"Sok"}' https://api.example.com/users|https://curl.se/docs/manpage.html#--json
-F, --form|multipart/form-data field; name=@file uploads a file, name=<file inserts its text, ;type= sets the part type.|ផ្នែក multipart/form-data name=@file ផ្ទុកឯកសារឡើង name=<file បញ្ចូលអត្ថបទ ;type= កំណត់ប្រភេទផ្នែក។|curl -F "file=@a.png;type=image/png" -F "t=hi" https://api.example.com/up|https://curl.se/docs/manpage.html#-F
-G, --get|Put -d data into the query string and use GET.|ដាក់ទិន្នន័យ -d ក្នុង query string ហើយប្រើ GET។|curl -G -d "q=km" https://api.example.com/search|https://curl.se/docs/manpage.html#-G
-T, --upload-file|PUT a file (or stdin with -); streams large files without memory cost.|PUT ឯកសារ (ឬ stdin ជាមួយ -) ស្ទ្រីមឯកសារធំដោយគ្មានតម្លៃអង្គចងចាំ។|curl -T big.iso https://files.example.com/big.iso|https://curl.se/docs/manpage.html#-T
-I, --head|Fetch headers only with HEAD.|ទាញយកតែ header ដោយ HEAD។|curl -I https://example.com|https://curl.se/docs/manpage.html#-I
-A, --user-agent|Set the User-Agent header.|កំណត់ header User-Agent។|curl -A "mybot/1.0" https://example.com|https://curl.se/docs/manpage.html#-A
-e, --referer|Set the Referer header.|កំណត់ header Referer។|curl -e https://example.com/a https://example.com/b|https://curl.se/docs/manpage.html#-e
-b, --cookie|Send cookies from a string or read them from a file; -c --cookie-jar writes received cookies to a file.|ផ្ញើ cookie ពីខ្សែអក្សរ ឬអានពីឯកសារ -c --cookie-jar សរសេរ cookie ដែលបានទទួលទៅឯកសារ។|curl -b jar.txt -c jar.txt https://example.com|https://curl.se/docs/manpage.html#-b
`),
  ),
  sec(
    "auth",
    "Authentication and TLS",
    "ការផ្ទៀងផ្ទាត់ និង TLS",
    table(`
-u, --user|user:password for Basic (or the scheme chosen with --digest, --ntlm, --negotiate). Omit the password to be prompted.|user:password សម្រាប់ Basic (ឬ scheme ជ្រើសដោយ --digest, --ntlm, --negotiate)។ លុបពាក្យសម្ងាត់ដើម្បីត្រូវបានសួរ។|curl -u alice https://api.example.com|https://curl.se/docs/manpage.html#-u
--oauth2-bearer|Send Authorization: Bearer with the given token (avoid it in shell history, prefer an env var).|ផ្ញើ Authorization: Bearer ជាមួយ token ដែលផ្តល់ (ជៀសវាងក្នុងប្រវត្តិ shell ប្រើ env var)។|curl --oauth2-bearer "$TOKEN" https://api.example.com|https://curl.se/docs/manpage.html#--oauth2-bearer
-k, --insecure|Skip TLS certificate verification. Only for local tests; never in production scripts.|រំលងការផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ TLS។ សម្រាប់តែការសាកល្បងក្នុងម៉ាស៊ីន កុំប្រើក្នុងស្គ្រីបផលិតកម្ម។|curl -k https://localhost:8443|https://curl.se/docs/manpage.html#-k
--cacert / --capath|Trust a specific CA bundle or directory.|ទុកចិត្តបណ្តុំ CA ឬថតជាក់លាក់។|curl --cacert ca.pem https://internal.example.com|https://curl.se/docs/manpage.html#--cacert
-E, --cert / --key|Client certificate and private key for mutual TLS.|វិញ្ញាបនបត្រ client និងសោឯកជនសម្រាប់ mutual TLS។|curl --cert c.pem --key c.key https://mtls.example.com|https://curl.se/docs/manpage.html#-E
--tlsv1.2 / --tlsv1.3|Require at least that TLS version.|តម្រូវកំណែ TLS យ៉ាងតិចនោះ។|curl --tlsv1.3 https://example.com|https://curl.se/docs/manpage.html#--tlsv1.3
--resolve|Pin host:port to an address without touching DNS; handy to test a new origin behind a CDN.|ចងភ្ជាប់ host:port ទៅអាសយដ្ឋានដោយមិនប៉ះ DNS ងាយស្រួលសាកល្បង origin ថ្មីក្រោយ CDN។|curl --resolve example.com:443:203.0.113.5 https://example.com|https://curl.se/docs/manpage.html#--resolve
-x, --proxy|Use an HTTP, HTTPS or SOCKS5 proxy.|ប្រើ proxy HTTP, HTTPS ឬ SOCKS5។|curl -x socks5h://127.0.0.1:1080 https://example.com|https://curl.se/docs/manpage.html#-x
`),
  ),
  sec(
    "output",
    "Output and diagnostics",
    "លទ្ធផល និងការវិនិច្ឆ័យ",
    table(`
-v, --verbose|Print the request and response headers and TLS details to stderr.|បោះពុម្ព header សំណើ និងការឆ្លើយតប និងព័ត៌មាន TLS ទៅ stderr។|curl -v https://example.com|https://curl.se/docs/manpage.html#-v
-i, --include|Include response headers in the output.|រួមបញ្ចូល header ឆ្លើយតបក្នុងលទ្ធផល។|curl -i https://example.com|https://curl.se/docs/manpage.html#-i
-s, --silent / -S|-s hides progress and errors; add -S to still show errors.|-s លាក់ការរីកចម្រើន និងកំហុស បន្ថែម -S ដើម្បីនៅតែបង្ហាញកំហុស។|curl -sS https://example.com|https://curl.se/docs/manpage.html#-s
-o, --output / -O|-o writes to a named file, -O keeps the remote file name; -J uses Content-Disposition.|-o សរសេរទៅឯកសារដែលមានឈ្មោះ -O រក្សាឈ្មោះឯកសារពីចម្ងាយ -J ប្រើ Content-Disposition។|curl -o out.json https://api.example.com/x|https://curl.se/docs/manpage.html#-o
-w, --write-out|Print variables after the transfer: %{http_code}, %{time_total}, %{time_starttransfer}, %{size_download}, %{url_effective}, %{redirect_url}.|បោះពុម្ពអថេរបន្ទាប់ពីការផ្ទេរ៖ %{http_code}, %{time_total}, %{time_starttransfer}, %{size_download}, %{url_effective}, %{redirect_url}។|curl -s -o /dev/null -w "%{http_code} %{time_total}\\n" https://example.com|https://curl.se/docs/manpage.html#-w
-f, --fail|Return exit code 22 and no body on HTTP 4xx/5xx; --fail-with-body keeps the body.|ត្រឡប់ exit code 22 និងគ្មាន body លើ HTTP 4xx/5xx --fail-with-body រក្សា body។|curl -f https://api.example.com/x|https://curl.se/docs/manpage.html#-f
--trace / --trace-ascii|Full hex or ASCII dump of the transfer to a file; may include secrets.|ចម្លង hex ឬ ASCII ពេញលេញនៃការផ្ទេរទៅឯកសារ អាចមានសម្ងាត់។|curl --trace-ascii - https://example.com|https://curl.se/docs/manpage.html#--trace-ascii
-D, --dump-header|Write response headers to a file (- for stdout).|សរសេរ header ឆ្លើយតបទៅឯកសារ (- សម្រាប់ stdout)។|curl -D h.txt https://example.com|https://curl.se/docs/manpage.html#-D
--compressed|Ask for gzip/br/zstd and decompress automatically.|ស្នើ gzip/br/zstd ហើយពង្រីកដោយស្វ័យប្រវត្តិ។|curl --compressed https://example.com|https://curl.se/docs/manpage.html#--compressed
`),
  ),
  sec(
    "control",
    "Redirects, retries and limits",
    "ការបញ្ជូនបន្ត ការសាកល្បងឡើងវិញ និងដែនកំណត់",
    table(`
-L, --location|Follow redirects (up to --max-redirs, default 50). Credentials are not sent to other hosts unless --location-trusted.|តាមការបញ្ជូនបន្ត (រហូតដល់ --max-redirs លំនាំដើម 50)។ ព័ត៌មានសម្គាល់មិនត្រូវបានផ្ញើទៅ host ផ្សេងលើកលែងតែ --location-trusted។|curl -L https://example.com/old|https://curl.se/docs/manpage.html#-L
--max-time / -m|Maximum total time in seconds; --connect-timeout limits the connection phase only.|ពេលវេលាសរុបអតិបរមាជាវិនាទី --connect-timeout កំណត់តែដំណាក់កាលតភ្ជាប់។|curl -m 10 --connect-timeout 3 https://example.com|https://curl.se/docs/manpage.html#-m
--retry|Retry transient errors (timeouts, 408, 429, 5xx) N times with backoff; add --retry-all-errors and --retry-delay.|សាកល្បងកំហុសបណ្តោះអាសន្នឡើងវិញ N ដង (timeout, 408, 429, 5xx) ជាមួយ backoff បន្ថែម --retry-all-errors និង --retry-delay។|curl --retry 3 --retry-delay 2 https://example.com|https://curl.se/docs/manpage.html#--retry
--limit-rate|Throttle transfer speed (for example 200k).|កំណត់ល្បឿនផ្ទេរ (ឧទាហរណ៍ 200k)។|curl --limit-rate 200k -O https://example.com/big|https://curl.se/docs/manpage.html#--limit-rate
-r, --range|Request a byte range.|ស្នើជួរបៃ។|curl -r 0-99 https://example.com/f|https://curl.se/docs/manpage.html#-r
-C, --continue-at|Resume a download (- to find the offset automatically).|បន្តការទាញយក (- ដើម្បីរកអុហ្វសិតដោយស្វ័យប្រវត្តិ)។|curl -C - -O https://example.com/big|https://curl.se/docs/manpage.html#-C
-Z, --parallel|Run several transfers at once; --parallel-max sets the count.|ដំណើរការការផ្ទេរច្រើនក្នុងពេលតែមួយ --parallel-max កំណត់ចំនួន។|curl -Z -O https://a/1 -O https://a/2|https://curl.se/docs/manpage.html#-Z
-K, --config|Read options from a file; keep secrets there instead of the command line.|អានជម្រើសពីឯកសារ រក្សាសម្ងាត់នៅទីនោះជំនួសបន្ទាត់ពាក្យបញ្ជា។|curl -K request.conf|https://curl.se/docs/manpage.html#-K
--http1.1 / --http2 / --http3|Force the HTTP version.|បង្ខំកំណែ HTTP។|curl --http2 -I https://example.com|https://curl.se/docs/manpage.html#--http2
-g, --globoff|Disable [] and {} URL globbing; needed when the URL contains brackets (JSON in query).|បិទ URL globbing [] និង {} ត្រូវការពេល URL មានវង់ក្រចក (JSON ក្នុង query)។|curl -g "https://x/?a[]=1"|https://curl.se/docs/manpage.html#-g
`),
  ),
  sec(
    "exit",
    "Common exit codes",
    "exit code ទូទៅ",
    table(`
6|Could not resolve host (DNS).|មិនអាចដោះស្រាយ host (DNS)។|curl: (6) Could not resolve host|https://curl.se/libcurl/c/libcurl-errors.html
7|Failed to connect to host or proxy.|បរាជ័យក្នុងការតភ្ជាប់ទៅ host ឬ proxy។|curl: (7) Failed to connect|https://curl.se/libcurl/c/libcurl-errors.html
22|HTTP error with --fail (status 400 or above).|កំហុស HTTP ជាមួយ --fail (ស្ថានភាព 400 ឬលើសនេះ)។|curl: (22) The requested URL returned error: 404|https://curl.se/libcurl/c/libcurl-errors.html
28|Operation timed out.|ប្រតិបត្តិការអស់ពេល។|curl: (28) Operation timed out|https://curl.se/libcurl/c/libcurl-errors.html
35|TLS handshake failed.|ការចាប់ដៃ TLS បរាជ័យ។|curl: (35) SSL connect error|https://curl.se/libcurl/c/libcurl-errors.html
60|Peer certificate cannot be authenticated with the known CA certificates.|មិនអាចផ្ទៀងផ្ទាត់វិញ្ញាបនបត្រ peer ជាមួយវិញ្ញាបនបត្រ CA ដែលស្គាល់។|curl: (60) SSL certificate problem|https://curl.se/libcurl/c/libcurl-errors.html
`),
  ),
];
