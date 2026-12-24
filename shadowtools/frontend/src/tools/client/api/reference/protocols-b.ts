/* Reference data: WebSocket, Server-Sent Events, gRPC, Protocol Buffers, MQTT. */
import { sec, table, type RefSection } from "./core";

export const websocketSections: RefSection[] = [
  sec(
    "handshake",
    "Opening handshake (RFC 6455)",
    "ការចាប់ដៃបើក (RFC 6455)",
    table(`
Upgrade request|GET with Upgrade: websocket, Connection: Upgrade, Sec-WebSocket-Key (16 random bytes, Base64), Sec-WebSocket-Version: 13, optional Origin, Sec-WebSocket-Protocol and Sec-WebSocket-Extensions.|GET ជាមួយ Upgrade: websocket, Connection: Upgrade, Sec-WebSocket-Key (16 បៃចៃដន្យ Base64) Sec-WebSocket-Version: 13, Origin, Sec-WebSocket-Protocol និង Sec-WebSocket-Extensions ស្រេចចិត្ត។|GET /chat HTTP/1.1|rfc6455#section-4.1
Upgrade response|101 Switching Protocols with Sec-WebSocket-Accept = Base64(SHA-1(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")).|101 Switching Protocols ជាមួយ Sec-WebSocket-Accept = Base64(SHA-1(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))។|Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=|rfc6455#section-4.2.2
Spec example|Key dGhlIHNhbXBsZSBub25jZQ== yields Accept s3pPLMBiTxaQ9kYGzzhZRbK+xOo=.|key dGhlIHNhbXBsZSBub25jZQ== ផ្តល់ Accept s3pPLMBiTxaQ9kYGzzhZRbK+xOo=។|Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==|rfc6455#section-1.3
Subprotocols|Sec-WebSocket-Protocol negotiates an application protocol (graphql-transport-ws, mqtt, wamp); the server picks one.|Sec-WebSocket-Protocol ចរចាពិធីការកម្មវិធី (graphql-transport-ws, mqtt, wamp) ម៉ាស៊ីនមេជ្រើសមួយ។|Sec-WebSocket-Protocol: graphql-transport-ws|rfc6455#section-1.9
Origin check|Browsers send Origin on the handshake but do not apply CORS: the server must validate it (cross-site WebSocket hijacking).|កម្មវិធីរុករកផ្ញើ Origin ក្នុងការចាប់ដៃ ប៉ុន្តែមិនអនុវត្ត CORS ទេ៖ ម៉ាស៊ីនមេត្រូវតែផ្ទៀងផ្ទាត់វា (cross-site WebSocket hijacking)។|Origin: https://app.example.com|rfc6455#section-10.2
URIs|ws:// (port 80) and wss:// (TLS, port 443); always use wss in production. Over HTTP/2 use RFC 8441 extended CONNECT.|ws:// (ច្រក 80) និង wss:// (TLS ច្រក 443) ប្រើ wss ក្នុងផលិតកម្មជានិច្ច។ លើ HTTP/2 ប្រើ extended CONNECT RFC 8441។|wss://api.example.com/socket|rfc8441
Browser API|new WebSocket(url, protocols): events open, message, error, close; send(string or binary); no custom headers, so authenticate by cookie, a short-lived ticket in the URL or the first message.|new WebSocket(url, protocols)៖ event open, message, error, close; send(string ឬគោលពីរ) គ្មាន header ផ្ទាល់ខ្លួន ដូច្នេះផ្ទៀងផ្ទាត់ដោយ cookie ticket អាយុខ្លីក្នុង URL ឬសារដំបូង។|new WebSocket("wss://x/s", ["v1"])|https://websockets.spec.whatwg.org/
`),
  ),
  sec(
    "frames",
    "Frames and opcodes",
    "frame និង opcode",
    table(`
Frame layout|FIN bit, 3 RSV bits, 4-bit opcode, MASK bit, 7-bit length (126 = next 16 bits, 127 = next 64 bits), optional 4-byte masking key, payload.|ប៊ីត FIN, ប៊ីត RSV 3, opcode 4 ប៊ីត, ប៊ីត MASK, ប្រវែង 7 ប៊ីត (126 = 16 ប៊ីតបន្ទាប់ 127 = 64 ប៊ីតបន្ទាប់) សោ mask 4 បៃស្រេចចិត្ត payload។||rfc6455#section-5.2
Masking|Client-to-server frames must be masked with a random 4-byte key (XOR) to defeat proxy cache poisoning; server frames are not masked.|frame client-to-server ត្រូវតែ mask ដោយសោ 4 បៃចៃដន្យ (XOR) ដើម្បីទប់ទល់ proxy cache poisoning frame ម៉ាស៊ីនមេមិន mask។||rfc6455#section-5.3
0x0 continuation|Continues a fragmented message.|បន្ត message ដែលបំបែក។||rfc6455#section-5.4
0x1 text|UTF-8 text message (invalid UTF-8 closes with 1007).|សារអត្ថបទ UTF-8 (UTF-8 មិនត្រឹមត្រូវបិទដោយ 1007)។||rfc6455#section-5.6
0x2 binary|Binary message.|សារគោលពីរ។||rfc6455#section-5.6
0x8 close|Close frame: 2-byte status code plus optional UTF-8 reason; the receiver echoes a close.|frame បិទ៖ កូដស្ថានភាព 2 បៃ បូកហេតុផល UTF-8 ស្រេចចិត្ត អ្នកទទួលឆ្លុះការបិទ។||rfc6455#section-5.5.1
0x9 ping / 0xA pong|Keep-alive and liveness; control frames up to 125 bytes and never fragmented. Receiver answers ping with pong.|រក្សាការតភ្ជាប់ និងការរស់នៅ frame control រហូតដល់ 125 បៃ និងមិនបំបែក។ អ្នកទទួលឆ្លើយ ping ដោយ pong។||rfc6455#section-5.5.2
Fragmentation|A message may be split into frames: first frame has the opcode and FIN=0, later ones opcode 0, the last FIN=1. Control frames may interleave.|សារអាចត្រូវបានបំបែកជា frame៖ frame ដំបូងមាន opcode និង FIN=0 frame បន្តបន្ទាប់ opcode 0 ចុងក្រោយ FIN=1។ frame control អាចអន្តរក្រាស់។||rfc6455#section-5.4
permessage-deflate|Compression extension (RFC 7692); watch memory use per connection and compression-oracle risks.|ផ្នែកបន្ថែមការបង្រួម (RFC 7692) ប្រយ័ត្នការប្រើអង្គចងចាំក្នុងមួយការតភ្ជាប់ និងហានិភ័យ compression-oracle។|Sec-WebSocket-Extensions: permessage-deflate|rfc7692
`),
  ),
  sec(
    "close",
    "Close codes",
    "កូដបិទ",
    table(`
1000 Normal Closure|The purpose of the connection was fulfilled.|គោលបំណងនៃការតភ្ជាប់ត្រូវបានបំពេញ។||rfc6455#section-7.4.1
1001 Going Away|Endpoint is going away (server shutdown or page navigation).|ចំណុចចុងកំពុងចាកចេញ (ម៉ាស៊ីនមេបិទ ឬទំព័របង្វែរ)។||rfc6455#section-7.4.1
1002 Protocol Error|Endpoint terminated due to a protocol error.|ចំណុចចុងបញ្ចប់ដោយសារកំហុសពិធីការ។||rfc6455#section-7.4.1
1003 Unsupported Data|Received a data type it cannot accept (text-only endpoint got binary).|ទទួលប្រភេទទិន្នន័យដែលមិនអាចទទួលយក (ចំណុចចុងអត្ថបទទទួលគោលពីរ)។||rfc6455#section-7.4.1
1005 No Status Received|Reserved: never sent on the wire; reported when no code was present.|រក្សាទុក៖ មិនដែលផ្ញើលើខ្សែ រាយការណ៍ពេលគ្មានកូដ។||rfc6455#section-7.4.1
1006 Abnormal Closure|Reserved: connection dropped without a close frame.|រក្សាទុក៖ ការតភ្ជាប់ដាច់ដោយគ្មាន frame បិទ។||rfc6455#section-7.4.1
1007 Invalid Payload Data|Message data inconsistent with its type (non-UTF-8 text).|ទិន្នន័យសារមិនស៊ីសង្វាក់នឹងប្រភេទរបស់វា (អត្ថបទមិនមែន UTF-8)។||rfc6455#section-7.4.1
1008 Policy Violation|Generic policy violation (also used for authentication failures).|ការបំពានគោលនយោបាយទូទៅ (ក៏ប្រើសម្រាប់ការផ្ទៀងផ្ទាត់បរាជ័យ)។||rfc6455#section-7.4.1
1009 Message Too Big|Message too large to process.|សារធំពេកដើម្បីដំណើរការ។||rfc6455#section-7.4.1
1010 Mandatory Extension|Client expected an extension the server did not negotiate.|client រំពឹងផ្នែកបន្ថែមដែលម៉ាស៊ីនមេមិនបានចរចា។||rfc6455#section-7.4.1
1011 Internal Error|Server hit an unexpected condition.|ម៉ាស៊ីនមេជួបស្ថានភាពមិនរំពឹងទុក។||rfc6455#section-7.4.1
1012 Service Restart|Server is restarting; reconnect after a delay.|ម៉ាស៊ីនមេកំពុងចាប់ផ្តើមឡើងវិញ តភ្ជាប់ឡើងវិញបន្ទាប់ពីពន្យារ។||https://www.iana.org/assignments/websocket/websocket.xhtml
1013 Try Again Later|Temporary overload; reconnect with backoff.|ផ្ទុកលើសបណ្តោះអាសន្ន តភ្ជាប់ឡើងវិញជាមួយ backoff។||https://www.iana.org/assignments/websocket/websocket.xhtml
1014 Bad Gateway|A gateway or proxy got an invalid upstream response.|gateway ឬ proxy ទទួលការឆ្លើយតប upstream មិនត្រឹមត្រូវ។||https://www.iana.org/assignments/websocket/websocket.xhtml
1015 TLS Handshake|Reserved: TLS handshake failure; never sent on the wire.|រក្សាទុក៖ ការចាប់ដៃ TLS បរាជ័យ មិនដែលផ្ញើលើខ្សែ។||rfc6455#section-7.4.1
3000-3999|Registered with IANA for libraries and frameworks.|ចុះបញ្ជីជាមួយ IANA សម្រាប់បណ្ណាល័យ និង framework។||rfc6455#section-7.4.2
4000-4999|Private use for applications (for example 4401 unauthenticated, 4403 forbidden).|ប្រើឯកជនសម្រាប់កម្មវិធី (ឧទាហរណ៍ 4401 មិនបានផ្ទៀងផ្ទាត់ 4403 ត្រូវបានហាមឃាត់)។||rfc6455#section-7.4.2
`),
  ),
  sec(
    "practice",
    "Practice",
    "ការអនុវត្ត",
    table(`
Heartbeats|Send ping every 20-30 s and drop on missing pongs; idle proxies close silent connections after about 60 s.|ផ្ញើ ping រាល់ 20-30 វិនាទី ហើយទម្លាក់ពេលបាត់ pong proxy ទំនេរបិទការតភ្ជាប់ស្ងាត់បន្ទាប់ពីប្រហែល 60 វិនាទី។||
Reconnect|Reconnect with exponential backoff and jitter, resume from a last-event id or sequence number, and re-subscribe.|តភ្ជាប់ឡើងវិញជាមួយ exponential backoff និង jitter បន្តពី last-event id ឬលេខលំដាប់ និង subscribe ឡើងវិញ។||
Backpressure|Check bufferedAmount in browsers and use bounded queues server-side; slow consumers must be dropped.|ពិនិត្យ bufferedAmount ក្នុងកម្មវិធីរុករក និងប្រើជួរមានព្រំដែនខាងម៉ាស៊ីនមេ អ្នកប្រើប្រាស់យឺតត្រូវបានទម្លាក់។||
Limits|Cap message size, connections per user and messages per second; validate every message like an HTTP request.|កំណត់ទំហំសារ ការតភ្ជាប់ក្នុងមួយអ្នកប្រើ និងសារក្នុងមួយវិនាទី ផ្ទៀងផ្ទាត់រាល់សារដូចសំណើ HTTP។||
Testing|websocat wss://echo.example.com, wscat -c, browser DevTools Network > WS. Only test endpoints you own.|websocat wss://echo.example.com, wscat -c, DevTools Network > WS។ សាកល្បងតែ endpoint ដែលអ្នកជាម្ចាស់។|websocat wss://echo.websocket.events|https://github.com/vi/websocat
`),
  ),
];

export const sseSections: RefSection[] = [
  sec(
    "format",
    "Stream format (WHATWG)",
    "ទម្រង់ស្ទ្រីម (WHATWG)",
    table(`
Response|Content-Type: text/event-stream; charset=utf-8, Cache-Control: no-cache, connection stays open (HTTP/2 or chunked). UTF-8 only.|Content-Type: text/event-stream; charset=utf-8, Cache-Control: no-cache ការតភ្ជាប់នៅបើក (HTTP/2 ឬ chunked)។ UTF-8 តែប៉ុណ្ណោះ។|Content-Type: text/event-stream|https://html.spec.whatwg.org/multipage/server-sent-events.html#the-event-stream-format
data|Payload line(s); several data lines are joined with newlines. An event ends at a blank line.|បន្ទាត់ payload បន្ទាត់ data ច្រើនត្រូវបានភ្ជាប់ដោយបន្ទាត់ថ្មី។ event បញ្ចប់នៅបន្ទាត់ទទេ។|data: {"price":42}|https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation
event|Names the event type so clients use addEventListener("price", ...); default type is message.|ដាក់ឈ្មោះប្រភេទ event ដូច្នេះ client ប្រើ addEventListener("price", ...)៖ ប្រភេទលំនាំដើមគឺ message។|event: price|https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation
id|Sets the last event id; on reconnect the browser sends it in Last-Event-ID so the server can resume.|កំណត់ last event id ពេលតភ្ជាប់ឡើងវិញ កម្មវិធីរុករកផ្ញើវាក្នុង Last-Event-ID ដើម្បីឲ្យម៉ាស៊ីនមេបន្ត។|id: 1042|https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation
retry|Reconnection delay in milliseconds.|ការពន្យារតភ្ជាប់ឡើងវិញគិតជាមិល្លីវិនាទី។|retry: 5000|https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation
Comment|Lines starting with a colon are ignored: use them as keep-alive heartbeats every 15-30 s.|បន្ទាត់ចាប់ផ្ដើមដោយចុចពីរត្រូវបានមិនអើពើ៖ ប្រើជា heartbeat រក្សាការតភ្ជាប់រាល់ 15-30 វិនាទី។|: keep-alive|https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation
Complete event|id: 7\\nevent: price\\ndata: {"p":42}\\n\\n|id: 7\\nevent: price\\ndata: {"p":42}\\n\\n||https://html.spec.whatwg.org/multipage/server-sent-events.html
`),
  ),
  sec(
    "client",
    "Client and operations",
    "client និងប្រតិបត្តិការ",
    table(`
EventSource|new EventSource(url, {withCredentials: true}); auto-reconnects; readyState 0 connecting, 1 open, 2 closed; GET only, no custom headers.|new EventSource(url, {withCredentials: true})៖ តភ្ជាប់ឡើងវិញដោយស្វ័យប្រវត្តិ readyState 0 កំពុងតភ្ជាប់ 1 បើក 2 បិទ GET តែប៉ុណ្ណោះ គ្មាន header ផ្ទាល់ខ្លួន។|new EventSource("/stream")|https://developer.mozilla.org/en-US/docs/Web/API/EventSource
POST or auth headers|Use fetch() with a streaming reader (or libraries such as @microsoft/fetch-event-source) when you need POST bodies or Authorization headers; LLM APIs stream this way.|ប្រើ fetch() ជាមួយ reader ស្ទ្រីម (ឬបណ្ណាល័យដូច @microsoft/fetch-event-source) ពេលត្រូវការ body POST ឬ header Authorization API LLM ស្ទ្រីមបែបនេះ។||
Connection limit|Browsers allow 6 HTTP/1.1 connections per origin: several tabs with SSE can starve a site; HTTP/2 allows about 100 streams.|កម្មវិធីរុករកអនុញ្ញាតការតភ្ជាប់ HTTP/1.1 6 ក្នុងមួយ origin៖ tab ច្រើនជាមួយ SSE អាចធ្វើឲ្យគេហទំព័រអត់ HTTP/2 អនុញ្ញាតប្រហែល 100 stream។||
Proxies and buffering|Disable response buffering (nginx proxy_buffering off or X-Accel-Buffering: no) and compression; flush after every event.|បិទ buffer ការឆ្លើយតប (nginx proxy_buffering off ឬ X-Accel-Buffering: no) និងការបង្រួម flush បន្ទាប់ពីរាល់ event។|X-Accel-Buffering: no|https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffering
CORS|Cross-origin SSE needs Access-Control-Allow-Origin; cookies need credentials and an explicit origin.|SSE cross-origin ត្រូវការ Access-Control-Allow-Origin cookie ត្រូវការ credentials និង origin ច្បាស់លាស់។||https://fetch.spec.whatwg.org/#http-cors-protocol
Spring|Return SseEmitter or Flux<ServerSentEvent<T>> from a controller producing text/event-stream.|ត្រឡប់ SseEmitter ឬ Flux<ServerSentEvent<T>> ពី controller ដែលផលិត text/event-stream។||https://docs.spring.io/spring-framework/reference/web/webflux/reactive-spring.html
Resume|Store events with monotonic ids so Last-Event-ID can replay missed events for a bounded window.|រក្សាទុក event ជាមួយ id កើនឡើង ដូច្នេះ Last-Event-ID អាចលេងឡើងវិញ event ដែលខកខានក្នុងបង្អួចមានព្រំដែន។||
Test with curl|curl -N -H "Accept: text/event-stream" https://api.example.com/stream (-N disables buffering).|curl -N -H "Accept: text/event-stream" https://api.example.com/stream (-N បិទ buffer)។|curl -N https://api.example.com/stream|https://curl.se/docs/manpage.html#-N
`),
  ),
];

export const grpcSections: RefSection[] = [
  sec(
    "calls",
    "RPC types and transport",
    "ប្រភេទ RPC និងការដឹកជញ្ជូន",
    table(`
Unary|One request, one response: rpc GetUser(GetUserRequest) returns (User);|សំណើមួយ ការឆ្លើយតបមួយ៖ rpc GetUser(GetUserRequest) returns (User);|rpc GetUser(Req) returns (User);|https://grpc.io/docs/what-is-grpc/core-concepts/#unary-rpc
Server streaming|One request, a stream of responses: returns (stream Event).|សំណើមួយ ស្ទ្រីមនៃការឆ្លើយតប៖ returns (stream Event)។|rpc Watch(Req) returns (stream Event);|https://grpc.io/docs/what-is-grpc/core-concepts/#server-streaming-rpc
Client streaming|A stream of requests, one response: rpc Upload(stream Chunk) returns (Summary).|ស្ទ្រីមនៃសំណើ ការឆ្លើយតបមួយ៖ rpc Upload(stream Chunk) returns (Summary)។|rpc Upload(stream Chunk) returns (Summary);|https://grpc.io/docs/what-is-grpc/core-concepts/#client-streaming-rpc
Bidirectional streaming|Both sides stream independently over one HTTP/2 stream: chat, telemetry.|ភាគីទាំងពីរស្ទ្រីមដោយឯករាជ្យលើ HTTP/2 stream មួយ៖ chat, telemetry។|rpc Chat(stream Msg) returns (stream Msg);|https://grpc.io/docs/what-is-grpc/core-concepts/#bidirectional-streaming-rpc
HTTP/2 mapping|POST /package.Service/Method, Content-Type: application/grpc, TE: trailers; messages are length-prefixed (1 byte compressed flag + 4 byte length); status is sent in trailers (grpc-status, grpc-message).|POST /package.Service/Method, Content-Type: application/grpc, TE: trailers; សារមានបុព្វបទប្រវែង (flag បង្រួម 1 បៃ + ប្រវែង 4 បៃ) ស្ថានភាពផ្ញើក្នុង trailer (grpc-status, grpc-message)។|POST /shop.Orders/Get|https://github.com/grpc/grpc/blob/master/doc/PROTOCOL-HTTP2.md
Deadlines|The client sets a deadline (grpc-timeout header); the server sees DEADLINE_EXCEEDED and should stop work; propagate the remaining time to downstream calls.|client កំណត់ deadline (header grpc-timeout) ម៉ាស៊ីនមេឃើញ DEADLINE_EXCEEDED ហើយគួរបញ្ឈប់ការងារ ផ្សព្វផ្សាយពេលវេលាដែលនៅសល់ទៅការហៅ downstream។|grpc-timeout: 5S|https://grpc.io/docs/guides/deadlines/
Metadata|Key-value headers and trailers (lower-case keys; binary values end in -bin). Used for auth (authorization: Bearer ...) and tracing.|header និង trailer key-value (key អក្សរតូច តម្លៃគោលពីរបញ្ចប់ដោយ -bin)។ ប្រើសម្រាប់ auth (authorization: Bearer ...) និង tracing។|authorization: Bearer <token>|https://grpc.io/docs/guides/metadata/
Cancellation|Either side can cancel; the other gets CANCELLED. Always release resources in finally blocks.|ភាគីណាក៏អាចលុបចោល ភាគីម្ខាងទៀតទទួល CANCELLED។ ដោះលែងធនធានក្នុងប្លុក finally ជានិច្ច។||https://grpc.io/docs/guides/cancellation/
Interceptors|Client and server middleware for auth, logging, metrics, retries.|middleware client និងម៉ាស៊ីនមេសម្រាប់ auth, logging, metrics, retry។||https://grpc.io/docs/guides/interceptors/
Health and reflection|grpc.health.v1.Health (Check, Watch) and server reflection enable grpcurl and load-balancer probes; disable reflection in production if not needed.|grpc.health.v1.Health (Check, Watch) និង server reflection អនុញ្ញាត grpcurl និង probe load-balancer បិទ reflection ក្នុងផលិតកម្មបើមិនត្រូវការ។|grpcurl -plaintext localhost:9090 list|https://github.com/grpc/grpc/blob/master/doc/health-checking.md
gRPC-Web|Browsers cannot speak native gRPC; use gRPC-Web with a proxy (Envoy) or Connect, which supports unary and server streaming only.|កម្មវិធីរុករកមិនអាចនិយាយ gRPC ដើមទេ ប្រើ gRPC-Web ជាមួយ proxy (Envoy) ឬ Connect ដែលគាំទ្រតែ unary និង server streaming។||https://github.com/grpc/grpc-web
`),
  ),
  sec(
    "status",
    "Status codes",
    "កូដស្ថានភាព",
    table(`
0 OK|Success.|ជោគជ័យ។|HTTP 200|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
1 CANCELLED|The operation was cancelled, typically by the caller.|ប្រតិបត្តិការត្រូវបានលុបចោល ជាធម្មតាដោយអ្នកហៅ។|HTTP 499|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
2 UNKNOWN|Unknown error, for example an unmapped exception.|កំហុសមិនស្គាល់ ឧទាហរណ៍ exception មិនបានគូស។|HTTP 500|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
3 INVALID_ARGUMENT|Client specified an invalid argument regardless of state.|client បញ្ជាក់អាគុយម៉ង់មិនត្រឹមត្រូវ មិនថាស្ថានភាព។|HTTP 400|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
4 DEADLINE_EXCEEDED|Deadline expired before completion.|deadline ផុតមុនបញ្ចប់។|HTTP 504|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
5 NOT_FOUND|Requested entity was not found.|រកមិនឃើញ entity ដែលបានស្នើ។|HTTP 404|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
6 ALREADY_EXISTS|The entity a client tried to create already exists.|entity ដែល client ព្យាយាមបង្កើតមានរួចហើយ។|HTTP 409|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
7 PERMISSION_DENIED|Authenticated caller lacks permission.|អ្នកហៅដែលបានផ្ទៀងផ្ទាត់ខ្វះការអនុញ្ញាត។|HTTP 403|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
8 RESOURCE_EXHAUSTED|A quota, rate limit or disk is exhausted.|quota ដែនកំណត់អត្រា ឬ disk អស់។|HTTP 429|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
9 FAILED_PRECONDITION|System is not in the state the operation requires (retrying without a state change will not help).|ប្រព័ន្ធមិនស្ថិតក្នុងស្ថានភាពដែលប្រតិបត្តិការតម្រូវ (ការសាកល្បងឡើងវិញដោយគ្មានការផ្លាស់ប្តូរស្ថានភាពមិនជួយ)។|HTTP 400|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
10 ABORTED|Concurrency conflict such as a failed transaction; retry the whole sequence.|ជម្លោះ concurrency ដូចប្រតិបត្តិការបរាជ័យ សាកល្បងលំដាប់ទាំងមូលឡើងវិញ។|HTTP 409|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
11 OUT_OF_RANGE|Operation attempted past a valid range (offset beyond end).|ប្រតិបត្តិការព្យាយាមហួសជួរត្រឹមត្រូវ (offset ហួសចុង)។|HTTP 400|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
12 UNIMPLEMENTED|Method not implemented or supported.|method មិនត្រូវបានអនុវត្ត ឬគាំទ្រ។|HTTP 501|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
13 INTERNAL|Internal invariant broken.|invariant ខាងក្នុងខូច។|HTTP 500|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
14 UNAVAILABLE|Service currently unavailable; transient, retry with backoff.|សេវាកម្មមិនអាចប្រើបានបច្ចុប្បន្ន បណ្តោះអាសន្ន សាកល្បងឡើងវិញជាមួយ backoff។|HTTP 503|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
15 DATA_LOSS|Unrecoverable data loss or corruption.|ការបាត់បង់ ឬខូចទិន្នន័យដែលមិនអាចស្តារ។|HTTP 500|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
16 UNAUTHENTICATED|No valid authentication credentials.|គ្មានព័ត៌មានសម្គាល់ត្រឹមត្រូវ។|HTTP 401|https://grpc.github.io/grpc/core/md_doc_statuscodes.html
Rich errors|google.rpc.Status with details (ErrorInfo, BadRequest, RetryInfo) in the grpc-status-details-bin trailer.|google.rpc.Status ជាមួយ details (ErrorInfo, BadRequest, RetryInfo) ក្នុង trailer grpc-status-details-bin។||https://grpc.io/docs/guides/error/
`),
  ),
];

export const protobufSections: RefSection[] = [
  sec(
    "scalars",
    "Scalar types (proto3)",
    "ប្រភេទ scalar (proto3)",
    table(`
double / float|64-bit and 32-bit IEEE 754 floating point. Wire type I64 / I32. Java double/float, Python float, Go float64/float32.|floating point IEEE 754 64-bit និង 32-bit។ wire type I64 / I32។ Java double/float, Python float, Go float64/float32។|double price = 1;|https://protobuf.dev/programming-guides/proto3/#scalar
int32 / int64|Variable-length; negative numbers always take 10 bytes, so prefer sint for values that are often negative. Wire type VARINT.|ប្រវែងអថេរ លេខអវិជ្ជមានប្រើ 10 បៃជានិច្ច ដូច្នេះចូលចិត្ត sint សម្រាប់តម្លៃដែលច្រើនអវិជ្ជមាន។ wire type VARINT។|int64 id = 2;|https://protobuf.dev/programming-guides/proto3/#scalar
uint32 / uint64|Unsigned variable-length integers (VARINT).|ចំនួនគត់ប្រវែងអថេរគ្មានសញ្ញា (VARINT)។|uint32 count = 3;|https://protobuf.dev/programming-guides/proto3/#scalar
sint32 / sint64|ZigZag-encoded signed integers: efficient for negatives (VARINT).|ចំនួនគត់មានសញ្ញាអ៊ិនកូដ ZigZag៖ មានប្រសិទ្ធភាពសម្រាប់អវិជ្ជមាន (VARINT)។|sint32 delta = 4;|https://protobuf.dev/programming-guides/encoding/#signed-ints
fixed32 / fixed64|Always 4 / 8 bytes; faster than varint for values often above 2^28 / 2^56 (I32 / I64).|តែងតែ 4 / 8 បៃ លឿនជាង varint សម្រាប់តម្លៃច្រើនជាង 2^28 / 2^56 (I32 / I64)។|fixed64 hash = 5;|https://protobuf.dev/programming-guides/proto3/#scalar
sfixed32 / sfixed64|Always 4 / 8 bytes, signed.|តែងតែ 4 / 8 បៃ មានសញ្ញា។|sfixed32 x = 6;|https://protobuf.dev/programming-guides/proto3/#scalar
bool|true or false, one byte VARINT.|true ឬ false VARINT មួយបៃ។|bool active = 7;|https://protobuf.dev/programming-guides/proto3/#scalar
string|UTF-8 or 7-bit ASCII text, at most 2^32 bytes (LEN).|អត្ថបទ UTF-8 ឬ ASCII 7-bit យ៉ាងច្រើន 2^32 បៃ (LEN)។|string name = 8;|https://protobuf.dev/programming-guides/proto3/#scalar
bytes|Arbitrary byte sequence (LEN); JSON mapping uses Base64.|លំដាប់បៃតាមអំពើចិត្ត (LEN) ការគូសផែនទី JSON ប្រើ Base64។|bytes blob = 9;|https://protobuf.dev/programming-guides/proto3/#scalar
Default values|Unset scalars read as 0, false, empty string/bytes, first enum value; the first enum value must be 0.|scalar ដែលមិនកំណត់អានជា 0, false, string/bytes ទទេ តម្លៃ enum ដំបូង តម្លៃ enum ដំបូងត្រូវតែ 0។||https://protobuf.dev/programming-guides/proto3/#default
`),
  ),
  sec(
    "wire",
    "Wire format and field rules",
    "wire format និងច្បាប់វាល",
    table(`
Wire types|0 VARINT, 1 I64, 2 LEN, 5 I32 (3 and 4 are deprecated groups). Each field is key = (field_number << 3) | wire_type, then the value.|0 VARINT, 1 I64, 2 LEN, 5 I32 (3 និង 4 ជា group ដែលហួសសម័យ)។ វាលនីមួយៗគឺ key = (field_number << 3) or wire_type បន្ទាប់មកតម្លៃ។||https://protobuf.dev/programming-guides/encoding/#structure
Field numbers|1 to 536,870,911; 1-15 take one byte for the tag, so give them to frequent fields; 19000-19999 are reserved by the implementation. Never reuse or change a number.|1 ដល់ 536,870,911; 1-15 ប្រើមួយបៃសម្រាប់ tag ដូច្នេះផ្តល់ឲ្យវាលញឹកញាប់ 19000-19999 ត្រូវបានរក្សាទុកដោយការអនុវត្ត។ កុំប្រើឡើងវិញ ឬផ្លាស់ប្តូរលេខ។||https://protobuf.dev/programming-guides/proto3/#assigning
Example encoding|message { int32 a = 1; } with a = 150 encodes as 08 96 01.|message { int32 a = 1; } ជាមួយ a = 150 អ៊ិនកូដជា 08 96 01។|08 96 01|https://protobuf.dev/programming-guides/encoding/#simple
reserved|Reserve removed field numbers and names so they are never reused: reserved 2, 15, 9 to 11; reserved "old_name";.|រក្សាទុកលេខ និងឈ្មោះវាលដែលបានលុប ដើម្បីកុំឲ្យប្រើឡើងវិញ៖ reserved 2, 15, 9 to 11; reserved "old_name";។|reserved 2, 15, 9 to 11;|https://protobuf.dev/programming-guides/proto3/#reserved
repeated|Zero or more values; scalar numeric repeated fields are packed by default in proto3 (one LEN record).|សូន្យ ឬច្រើនតម្លៃ វាល repeated លេខ scalar ត្រូវបាន packed តាមលំនាំដើមក្នុង proto3 (កំណត់ត្រា LEN មួយ)។|repeated string tags = 10;|https://protobuf.dev/programming-guides/proto3/#specifying-rules
optional|proto3 optional tracks explicit presence (hasX()); without it a scalar cannot distinguish unset from default.|proto3 optional តាមដានវត្តមានច្បាស់លាស់ (hasX()) បើគ្មានវា scalar មិនអាចបែងចែក unset ពីលំនាំដើម។|optional int32 age = 11;|https://protobuf.dev/programming-guides/field_presence/
map|map<string, int32> counts = 12; keys are integral or string (not float, bytes or enum); order is undefined; on the wire it is repeated entries.|map<string, int32> counts = 12; key ជាចំនួនគត់ ឬ string (មិនមែន float, bytes ឬ enum) លំដាប់មិនកំណត់ លើខ្សែវាជា entry repeated។|map<string, int32> counts = 12;|https://protobuf.dev/programming-guides/proto3/#maps
oneof|At most one of the fields is set; setting one clears the others; cannot be repeated or map.|វាលមួយក្នុងចំណោមវាលត្រូវបានកំណត់យ៉ាងច្រើន ការកំណត់មួយលុបផ្សេងទៀត មិនអាច repeated ឬ map។|oneof payload { string text = 1; bytes data = 2; }|https://protobuf.dev/programming-guides/proto3/#oneof
enum|Open in proto3: unknown numeric values are preserved. First value must be zero (usually *_UNSPECIFIED).|បើកក្នុង proto3៖ តម្លៃលេខមិនស្គាល់ត្រូវបានរក្សា។ តម្លៃដំបូងត្រូវតែសូន្យ (ជាធម្មតា *_UNSPECIFIED)។|enum Color { COLOR_UNSPECIFIED = 0; RED = 1; }|https://protobuf.dev/programming-guides/proto3/#enum
`),
  ),
  sec(
    "evolution",
    "proto3 vs proto2, evolution and well-known types",
    "proto3 ធៀប proto2 ការវិវត្ត និងប្រភេទល្បីៗ",
    table(`
proto2 vs proto3|proto2 has required/optional with explicit presence, custom defaults and extensions; proto3 removed required and custom defaults, uses implicit presence (until optional was re-added) and an open enum. Editions (2023+) replace both syntaxes with feature flags.|proto2 មាន required/optional ជាមួយវត្តមានច្បាស់លាស់ លំនាំដើមផ្ទាល់ខ្លួន និង extension proto3 លុប required និងលំនាំដើមផ្ទាល់ខ្លួន ប្រើវត្តមាននិយាយបញ្ចូល (រហូតដល់ optional ត្រូវបានបន្ថែមឡើងវិញ) និង enum បើក។ Editions (2023+) ជំនួសទាំងពីរដោយ feature flag។|syntax = "proto3";|https://protobuf.dev/editions/overview/
Safe changes|Add new fields with new numbers; delete fields and reserve them; rename fields (JSON names change); widen int32 to int64 is wire-compatible for varints.|បន្ថែមវាលថ្មីជាមួយលេខថ្មី លុបវាល និង reserve វា ប្តូរឈ្មោះវាល (ឈ្មោះ JSON ផ្លាស់ប្តូរ) ពង្រីក int32 ទៅ int64 ឆបគ្នា wire សម្រាប់ varint។||https://protobuf.dev/programming-guides/proto3/#updating
Breaking changes|Changing a field number or wire type, reusing a number, changing repeated to scalar, moving fields into/out of a oneof (partially).|ការផ្លាស់ប្តូរលេខវាល ឬ wire type ការប្រើលេខឡើងវិញ ការប្តូរ repeated ទៅ scalar ការផ្លាស់វាលចូល/ចេញ oneof (មួយផ្នែក)។||https://protobuf.dev/programming-guides/proto3/#updating
Detect breaking changes|buf breaking --against .git#branch=main in CI.|buf breaking --against .git#branch=main ក្នុង CI។|buf breaking --against ".git#branch=main"|https://buf.build/docs/breaking/overview
Timestamp / Duration|google.protobuf.Timestamp (seconds + nanos since epoch, JSON RFC 3339) and Duration (JSON "3.5s").|google.protobuf.Timestamp (វិនាទី + nanos ចាប់ពី epoch JSON RFC 3339) និង Duration (JSON "3.5s")។|google.protobuf.Timestamp created_at = 1;|https://protobuf.dev/reference/protobuf/google.protobuf/
Wrappers and Empty|google.protobuf.StringValue etc. give nullable scalars; Empty is a request/response with no fields.|google.protobuf.StringValue ជាដើមផ្តល់ scalar nullable Empty ជាសំណើ/ការឆ្លើយតបគ្មានវាល។|import "google/protobuf/empty.proto";|https://protobuf.dev/reference/protobuf/google.protobuf/
Struct / Value / Any|Struct, Value and ListValue carry dynamic JSON; Any wraps any message with its type URL; FieldMask selects fields for partial updates.|Struct, Value និង ListValue ដឹក JSON ថាមវន្ត Any ហ៊ុំសារណាមួយជាមួយ type URL FieldMask ជ្រើសវាលសម្រាប់ការធ្វើបច្ចុប្បន្នភាពមួយផ្នែក។|google.protobuf.FieldMask update_mask = 2;|https://protobuf.dev/reference/protobuf/google.protobuf/
JSON mapping|Canonical proto3 JSON: lowerCamelCase names, int64 as strings, bytes as Base64, enums as names, default values omitted. Content type application/json.|proto3 JSON ស្តង់ដារ៖ ឈ្មោះ lowerCamelCase int64 ជា string bytes ជា Base64 enum ជាឈ្មោះ តម្លៃលំនាំដើមត្រូវបានលុប។ content type application/json។||https://protobuf.dev/programming-guides/json/
Style|Messages in PascalCase, fields in lower_snake_case, enums in UPPER_SNAKE_CASE with a type prefix, services in PascalCase; one package per directory.|message PascalCase វាល lower_snake_case enum UPPER_SNAKE_CASE ជាមួយ prefix ប្រភេទ service PascalCase package មួយក្នុងមួយថត។||https://protobuf.dev/programming-guides/style/
Tools|protoc and plugins, buf (lint, breaking, generate), protobufjs for JavaScript, grpcurl for calling services.|protoc និង plugin, buf (lint, breaking, generate), protobufjs សម្រាប់ JavaScript, grpcurl សម្រាប់ហៅសេវាកម្ម។||https://buf.build/docs/
`),
  ),
];

export const mqttSections: RefSection[] = [
  sec(
    "packets",
    "Control packets (MQTT 3.1.1 / 5.0)",
    "control packet (MQTT 3.1.1 / 5.0)",
    table(`
CONNECT / CONNACK|Client opens a session with client id, keep-alive, clean start, optional credentials and a will; the broker answers with a return/reason code.|client បើក session ជាមួយ client id keep-alive clean start ព័ត៌មានសម្គាល់ស្រេចចិត្ត និង will ឯ broker ឆ្លើយជាមួយកូដ return/reason។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901033
PUBLISH|Delivers an application message to a topic with QoS, retain flag and DUP flag; MQTT 5 adds properties (content type, response topic, user properties, message expiry).|ផ្តល់សារកម្មវិធីទៅ topic ជាមួយ QoS, retain flag និង DUP flag MQTT 5 បន្ថែម property (content type, response topic, user properties, message expiry)។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901100
PUBACK / PUBREC / PUBREL / PUBCOMP|Acknowledgements: QoS 1 uses PUBACK; QoS 2 uses the four-step PUBREC, PUBREL, PUBCOMP handshake.|ការទទួលស្គាល់៖ QoS 1 ប្រើ PUBACK QoS 2 ប្រើការចាប់ដៃបួនជំហាន PUBREC, PUBREL, PUBCOMP។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901121
SUBSCRIBE / SUBACK|Subscribe to topic filters with a requested max QoS; SUBACK returns the granted QoS or a failure.|subscribe ទៅតម្រង topic ជាមួយ QoS អតិបរមាដែលបានស្នើ SUBACK ត្រឡប់ QoS ដែលបានផ្តល់ ឬការបរាជ័យ។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901161
UNSUBSCRIBE / UNSUBACK|Remove subscriptions.|លុបការ subscribe។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901179
PINGREQ / PINGRESP|Keep-alive: the client must send something within 1.5 x keep-alive seconds or the broker closes the connection.|រក្សាការតភ្ជាប់៖ client ត្រូវផ្ញើអ្វីមួយក្នុង 1.5 x keep-alive វិនាទី បើមិនដូច្នោះ broker បិទការតភ្ជាប់។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901195
DISCONNECT|Clean close (MQTT 5: both sides, with a reason code). A clean DISCONNECT suppresses the will.|ការបិទស្អាត (MQTT 5៖ ភាគីទាំងពីរ ជាមួយកូដហេតុផល)។ DISCONNECT ស្អាតបង្ក្រាប will។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901205
AUTH|MQTT 5 only: enhanced authentication (SCRAM, Kerberos) challenge/response.|MQTT 5 តែប៉ុណ្ណោះ៖ ការផ្ទៀងផ្ទាត់កម្រិតខ្ពស់ (SCRAM, Kerberos) challenge/response។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901217
`),
  ),
  sec(
    "semantics",
    "QoS, retained messages, will and topics",
    "QoS សារ retained will និង topic",
    table(`
QoS 0|At most once: fire and forget, no ack, may be lost.|យ៉ាងច្រើនម្តង៖ បាញ់ហើយភ្លេច គ្មាន ack អាចបាត់។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901234
QoS 1|At least once: acknowledged with PUBACK, retransmitted with DUP until acked, duplicates possible so make consumers idempotent.|យ៉ាងហោចណាស់ម្តង៖ ទទួលស្គាល់ដោយ PUBACK បញ្ជូនឡើងវិញជាមួយ DUP រហូតដល់ ack អាចស្ទួន ដូច្នេះធ្វើឲ្យអ្នកប្រើ idempotent។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901236
QoS 2|Exactly once: four-packet handshake, highest overhead; the guarantee applies per hop (broker to subscriber uses the lower of the publish and subscribe QoS).|ពិតប្រាកដម្តង៖ ការចាប់ដៃបួន packet ចំណាយខ្ពស់បំផុត ការធានាអនុវត្តក្នុងមួយ hop (broker ទៅ subscriber ប្រើទាបជាងនៃ QoS publish និង subscribe)។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901237
Retained messages|The broker stores the last retained message per topic and delivers it to new subscribers at once; publish an empty retained payload to delete it. Good for current state (online, config).|broker រក្សាទុកសារ retained ចុងក្រោយក្នុងមួយ topic ហើយបញ្ជូនវាទៅអ្នក subscribe ថ្មីភ្លាមៗ ផ្ញើ payload retained ទទេដើម្បីលុប។ ល្អសម្រាប់ស្ថានភាពបច្ចុប្បន្ន (online, config)។|mosquitto_pub -t home/door -m open -r|https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901104
Last Will and Testament|A will message the broker publishes if the client disconnects ungracefully (network loss, keep-alive timeout); combine with a retained "online" status.|សារ will ដែល broker ផ្សព្វផ្សាយបើ client ផ្តាច់មិនសមរម្យ (បាត់បណ្តាញ keep-alive timeout) ផ្សំជាមួយស្ថានភាព "online" retained។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901060
Sessions|Clean session (3.1.1) / Clean Start + Session Expiry Interval (5): persistent sessions keep subscriptions and queued QoS 1/2 messages while the client is offline.|Clean session (3.1.1) / Clean Start + Session Expiry Interval (5)៖ session អចិន្ត្រៃយ៍រក្សាការ subscribe និងសារ QoS 1/2 ដែលរង់ចាំខណៈ client ក្រៅបណ្តាញ។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901230
Topic rules|Case-sensitive, UTF-8, "/" separates levels, no empty topic, no wildcards or NUL in publish topics; topics starting with $ (like $SYS) are reserved for the broker.|ប្រកាន់អក្សរតូចធំ UTF-8 "/" បំបែកកម្រិត គ្មាន topic ទទេ គ្មាន wildcard ឬ NUL ក្នុង topic publish topic ចាប់ផ្ដើមដោយ $ (ដូច $SYS) រក្សាទុកសម្រាប់ broker។|home/livingroom/temperature|https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901241
Wildcards|+ matches exactly one level (home/+/temperature); # matches all remaining levels and must be last (home/#). Wildcards are for subscriptions only; # does not match $-topics.|+ ផ្គូផ្គងកម្រិតមួយពិតប្រាកដ (home/+/temperature) # ផ្គូផ្គងកម្រិតដែលនៅសល់ទាំងអស់ ហើយត្រូវនៅចុង (home/#)។ wildcard សម្រាប់តែការ subscribe # មិនផ្គូផ្គង topic $។|home/+/temperature|https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901243
Shared subscriptions|$share/group/topic load-balances messages across the group's consumers (MQTT 5).|$share/group/topic ចែកចាយសារទៅអ្នកប្រើក្នុងក្រុម (MQTT 5)។|$share/workers/jobs/#|https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901250
Transport and security|TCP 1883, TLS 8883, WebSocket subprotocol "mqtt" (ws/wss). Use TLS, unique client ids, per-topic ACLs and short-lived credentials; browsers can only use MQTT over WebSocket.|TCP 1883, TLS 8883, WebSocket subprotocol "mqtt" (ws/wss)។ ប្រើ TLS client id តែមួយ ACL ក្នុងមួយ topic និងព័ត៌មានសម្គាល់អាយុខ្លី កម្មវិធីរុករកអាចប្រើតែ MQTT លើ WebSocket។||https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html#_Toc3901259
Tools|mosquitto_pub / mosquitto_sub, MQTTX, MQTT Explorer; brokers: Mosquitto, EMQX, HiveMQ, VerneMQ.|mosquitto_pub / mosquitto_sub, MQTTX, MQTT Explorer; broker៖ Mosquitto, EMQX, HiveMQ, VerneMQ។|mosquitto_sub -t "home/#" -v|https://mosquitto.org/man/mosquitto_sub-1.html
`),
  ),
];
