/* The nginx directive database: contexts, argument shapes, defaults, first version, module, edition and a one-line description.
 * Rows are written as text (one directive per line) and parsed once. Khmer descriptions live in directives-kh.ts. */
import { cmpVersion } from "./target";

/** Where a directive may appear. `i` = inside any `if` block, `il` = only inside an `if` in a location; `x` = limit_except; stream contexts are st/ss/su. */
export type Ctx = "m" | "ev" | "h" | "s" | "l" | "u" | "x" | "st" | "ss" | "su" | "i" | "il";

export const CTX_LABEL: Record<Ctx, string> = {
  m: "main",
  ev: "events",
  h: "http",
  s: "server",
  l: "location",
  u: "upstream",
  x: "limit_except",
  st: "stream",
  ss: "stream server",
  su: "stream upstream",
  i: "if",
  il: "if in location",
};

/** Names of block directives that open each context, used by the parser/validator. */
export const BLOCK_CTX: Record<string, Ctx> = {
  events: "ev",
  http: "h",
  location: "l",
  limit_except: "x",
  if: "i",
};

export type ArgType = "any" | "onoff" | "num" | "size" | "time" | `enum:${string}`;

export interface ArgSpec {
  min: number;
  max: number;
  types: ArgType[];
}

export interface DirectiveDef {
  name: string;
  contexts: Ctx[];
  args: ArgSpec;
  since: string;
  module: string;
  default: string;
  repeatable: boolean;
  block: boolean;
  plus: boolean;
  /** Version in which the directive was deprecated / removed (empty when not). */
  deprecated: string;
  removed: string;
  description: string;
  descriptionKh: string;
  /** Directives people use every day (docs and Khmer coverage focus on these). */
  common: boolean;
}

/* name|contexts|args|since|module|default|flags|description. flags: R repeatable, B block, P Plus only, C common, dep=ver, rem=ver. */
const TABLE = `
daemon|m|1:onoff|1.0|core|on|C|Run nginx in the background (off in containers)
master_process|m|1:onoff|1.0|core|on||Run a master process with workers
worker_processes|m|1|1.0|core|1|C|Number of worker processes (auto = one per CPU core)
worker_rlimit_nofile|m|1:num|1.0|core|-|C|Maximum open files per worker
worker_priority|m|1:num|1.0|core|0||Scheduling priority of workers
worker_cpu_affinity|m|1+|1.0|core|-||Bind workers to CPU cores (auto since 1.9.10)
worker_shutdown_timeout|m|1:time|1.11.11|core|-||Time to wait before closing connections on reload
worker_rlimit_core|m|1:size|1.0|core|-||Maximum core file size
user|m|1-2|1.0|core|nobody nobody|C|User and group that workers run as
pid|m|1|1.0|core|logs/nginx.pid||File that stores the master process id
pcre_jit|m|1:onoff|1.1.12|core|off||Compile regular expressions with JIT
thread_pool|m|2+|1.7.11|core|default threads=32 max_queue=65536||Define a thread pool for async IO
timer_resolution|m|1:time|1.0|core|-||Timer resolution to reduce gettimeofday calls
working_directory|m|1|1.0|core|-||Working directory for core files
lock_file|m|1|1.0|core|-||Lock file for accept mutex
env|m|1|1.0|core|TZ|R|Keep or set an environment variable
load_module|m|1|1.9.11|core|-|R,C|Load a dynamic module
include|m,h,s,l,u,x,st,ss,su,ev,i|1|1.0|core|-|R,C|Include another file or glob
error_log|m,h,s,l,st,ss|1-2|1.0|core|logs/error.log error|R,C|Error log file and minimum level
events|m|0|1.0|core|-|B,C|Connection processing settings
use|ev|1|1.0|core|-||Connection method (epoll, kqueue)
multi_accept|ev|1:onoff|1.0|core|off||Accept all new connections at once
accept_mutex|ev|1:onoff|1.0|core|off||Serialise accepting new connections
accept_mutex_delay|ev|1:time|1.0|core|500ms||Delay before retrying accept mutex
worker_connections|ev|1:num|1.0|core|512|C|Maximum simultaneous connections per worker
worker_aio_requests|ev|1:num|1.1.4|core|32||Maximum outstanding async IO requests
debug_connection|ev|1|1.0|core|-|R|Debug log for selected clients
http|m|0|1.0|core|-|B,C|HTTP server block
server|h,st|0|1.0|core|-|B,C|Virtual server block
location|s,l|1-2|1.0|core|-|B,C|Configuration for a URI prefix, exact match or regex
if|s,l|1+|1.0|rewrite|-|B|Conditional configuration (use sparingly)
limit_except|l|1+|1.0|core|-|B|Limit HTTP methods inside a location
upstream|h,st|1|1.0|upstream|-|B,C|Group of backend servers
map|h,st|2|0.9.4|map|-|B,C|Create a variable from the value of another
geo|h,st|1-2|0.1.1|geo|-|B|Create a variable from the client IP address
split_clients|h,st|2|0.8.37|split_clients|-|B|Split traffic by hash for A/B tests
types|h,s,l|0|1.0|core|-|B|MIME types by file extension
charset_map|h|2|1.0|charset|-|B,R|Character conversion table
stream|m|0|1.9.0|stream|-|B,C|TCP/UDP proxy block
map_hash_max_size|h,st|1:num|1.0|map|2048||Hash size of map variables
map_hash_bucket_size|h,st|1:size|1.0|map|32/64/128||Bucket size of map hash tables
listen|s|1+|1.0|core|*:80|R,C|Address, port and parameters of a server
listen|ss|1+|1.9.0|stream|*:0|R,C|Address, port and parameters of a stream server
server_name|s|1+|1.0|core|""|R,C|Host names of a virtual server
server_name|ss|1+|1.25.0|stream|-|R|Host names for ssl_preread routing
server_names_hash_bucket_size|h|1:size|1.0|core|32/64/128||Bucket size of the server names hash
server_names_hash_max_size|h|1:num|1.0|core|512||Maximum size of the server names hash
server_name_in_redirect|h,s,l|1:onoff|1.0|core|off||Use server_name in absolute redirects
port_in_redirect|h,s,l|1:onoff|1.0|core|on||Include the port in absolute redirects
absolute_redirect|h,s,l|1:onoff|1.11.8|core|on||Emit absolute URLs in redirects
root|h,s,l,il|1|1.0|core|html|C|Document root for requests
alias|l|1|1.0|core|-|C|Replace the matched location prefix with a path
index|h,s,l|1+|1.0|index|index.html|C|Index files to try for a directory
try_files|s,l|2+|0.7.27|core|-|C|Try files in order, last argument is the fallback
autoindex|h,s,l|1:onoff|1.0|autoindex|off|C|Directory listing
autoindex_exact_size|h,s,l|1:onoff|1.0|autoindex|on||Show exact file sizes in listings
autoindex_localtime|h,s,l|1:onoff|1.0|autoindex|off||Show listing times in local time
autoindex_format|h,s,l|1:enum:html|xml|json|jsonp|1.7.9|autoindex|html||Listing format
error_page|h,s,l,il|2+|1.0|core|-|R,C|Page or URL shown for an HTTP error status
internal|l|0|1.0|core|-||Only reachable from internal redirects
return|s,l,i|1-2|1.0|rewrite|-|R,C|Return a status code or redirect immediately
rewrite|s,l,i|2-3|1.0|rewrite|-|R,C|Rewrite the URI with a regular expression
set|s,l,i|2|1.0|rewrite|-|R|Set a variable
break|s,l,i|0|1.0|rewrite|-||Stop processing rewrite directives
rewrite_log|h,s,l,i|1:onoff|1.0|rewrite|off||Log rewrite processing at notice level
uninitialized_variable_warn|h,s,l,i|1:onoff|1.0|rewrite|on||Warn about uninitialised variables
default_type|h,s,l|1|1.0|core|text/plain|C|Default MIME type
charset|h,s,l,il|1|1.0|charset|off||Add charset to the Content-Type header
source_charset|h,s,l,il|1|1.0|charset|-||Source charset for conversion
charset_types|h,s,l|1+|1.0|charset|text/html text/xml text/plain||MIME types charset is added to
sendfile|h,s,l,il|1:onoff|1.0|core|off|C|Use sendfile() for static files
sendfile_max_chunk|h,s,l|1:size|1.0|core|2m (1.21.4)||Limit data per sendfile call
tcp_nopush|h,s,l|1:onoff|1.0|core|off|C|Send headers and file start in one packet
tcp_nodelay|h,s,l|1:onoff|1.0|core|on|C|Disable Nagle for keep-alive connections
keepalive_timeout|h,s,l|1-2:time|1.0|core|75s|C|Keep-alive connection timeout
keepalive_requests|h,s,l|1:num|1.0|core|1000 (1.19.10)|C|Requests per keep-alive connection
keepalive_time|h,s,l|1:time|1.19.10|core|1h||Maximum lifetime of a keep-alive connection
send_timeout|h,s,l|1:time|1.0|core|60s|C|Timeout between two writes to the client
client_body_timeout|h,s,l|1:time|1.0|core|60s||Timeout for reading the request body
client_header_timeout|h,s|1:time|1.0|core|60s||Timeout for reading the request header
client_max_body_size|h,s,l|1:size|1.0|core|1m|C|Maximum allowed request body (uploads)
client_body_buffer_size|h,s,l|1:size|1.0|core|8k/16k||Buffer for the request body
client_header_buffer_size|h,s|1:size|1.0|core|1k||Buffer for the request header
large_client_header_buffers|h,s|2|1.0|core|4 8k||Buffers for large request headers
client_body_temp_path|h,s,l|1-4|1.0|core|client_body_temp||Temporary files for request bodies
client_body_in_file_only|h,s,l|1:enum:on|off|clean|1.0|core|off||Always store the request body in a file
client_body_in_single_buffer|h,s,l|1:onoff|1.0|core|off||Keep the request body in one buffer
types_hash_max_size|h,s,l|1:num|1.0|core|1024||Maximum size of the types hash
types_hash_bucket_size|h,s,l|1:size|1.0|core|64||Bucket size of the types hash
variables_hash_max_size|h|1:num|1.0|core|1024||Maximum size of the variables hash
variables_hash_bucket_size|h|1:size|1.0|core|64||Bucket size of the variables hash
server_tokens|h,s,l|1|1.0|core|on|C|Show or hide the nginx version (off, build)
ignore_invalid_headers|h,s|1:onoff|1.0|core|on||Ignore invalid request header names
underscores_in_headers|h,s|1:onoff|1.0|core|off||Allow underscores in header names
merge_slashes|h,s|1:onoff|1.0|core|on||Collapse repeated slashes in the URI
msie_padding|h,s,l|1:onoff|1.0|core|on||Pad small error pages for old MSIE
chunked_transfer_encoding|h,s,l|1:onoff|1.0|core|on||Allow chunked responses to HTTP/1.1 clients
log_not_found|h,s,l|1:onoff|1.0|core|on||Log missing files to error_log
log_subrequest|h,s,l|1:onoff|1.0|core|off||Log subrequests in the access log
recursive_error_pages|h,s,l|1:onoff|1.0|core|off||Allow chained error_page redirects
resolver|h,s,l,u|1+|1.0|core|-|C|DNS servers used to resolve names at runtime
resolver_timeout|h,s,l,u|1:time|1.0|core|30s||DNS lookup timeout
lingering_close|h,s,l|1:enum:on|off|always|1.0|core|on||Wait for more client data before closing
lingering_time|h,s,l|1:time|1.0|core|30s||Maximum time to read client data when closing
lingering_timeout|h,s,l|1:time|1.0|core|5s||Wait between lingering reads
reset_timedout_connection|h,s,l|1:onoff|1.0|core|off||Reset timed out connections
limit_rate|h,s,l,il|1:size|1.0|core|0|C|Limit response speed per connection
limit_rate_after|h,s,l,il|1:size|1.0|core|0||Start rate limiting after N bytes
satisfy|h,s,l|1:enum:all|any|1.0|core|all||Combine access and auth rules (all or any)
max_ranges|h,s,l|1:num|1.1.2|core|-||Maximum byte ranges served
etag|h,s,l|1:onoff|1.3.3|core|on||Generate the ETag header
if_modified_since|h,s,l|1:enum:off|exact|before|1.0|core|exact||How If-Modified-Since is compared
disable_symlinks|h,s,l|1+|1.1.15|core|off||Refuse to follow symbolic links
open_file_cache|h,s,l|1-4|1.0|core|off|C|Cache open file descriptors and metadata
open_file_cache_valid|h,s,l|1:time|1.0|core|60s||Revalidate cached entries after
open_file_cache_min_uses|h,s,l|1:num|1.0|core|1||Minimum uses to stay cached
open_file_cache_errors|h,s,l|1:onoff|1.0|core|off||Cache file lookup errors
directio|h,s,l|1|1.0|core|off||Use direct IO for big files
directio_alignment|h,s,l|1:size|1.0|core|512||Direct IO alignment
aio|h,s,l|1|1.0|core|off||Asynchronous file IO (threads)
output_buffers|h,s,l|2|1.0|core|2 32k||Buffers for reading from disk
postpone_output|h,s,l|1:size|1.0|core|1460||Postpone sending small chunks
read_ahead|h,s,l|1:size|1.0|core|0||Read-ahead size
send_lowat|h,s,l|1:size|1.0|core|0||Send low-water mark
expires|h,s,l,il|1-2|1.0|headers|off|C|Set Expires and Cache-Control max-age
add_header|h,s,l,il|2-3|1.0|headers|-|R,C|Add a response header (always = also on errors)
add_trailer|h,s,l,il|2-3|1.13.2|headers|-|R|Add a response trailer
log_format|h|2+|1.0|log|combined|R,C|Define an access log format
access_log|h,s,l,il,x|1+|1.0|log|logs/access.log combined|R,C|Access log path, format and buffering
open_log_file_cache|h,s,l|1+|1.0|log|off||Cache descriptors of log files
allow|h,s,l,x|1|1.0|access|-|R,C|Allow an address or network
deny|h,s,l,x|1|1.0|access|-|R,C|Deny an address or network
auth_basic|h,s,l,x|1|1.0|auth_basic|off|C|Enable HTTP basic authentication with a realm
auth_basic_user_file|h,s,l,x|1|1.0|auth_basic|-|C|File with user names and password hashes
auth_request|h,s,l|1|1.5.4|auth_request|off||Authorise using a subrequest
auth_request_set|h,s,l|2|1.5.4|auth_request|-|R|Set a variable from the auth subrequest
auth_jwt|h,s,l,x|1+|1.11.3|auth_jwt_plus|off|P|Validate JSON Web Tokens
auth_jwt_key_file|h,s,l,x|1|1.11.3|auth_jwt_plus|-|P|File with JSON Web Keys
limit_req_zone|h|2+|1.1.8|limit_req|-|R,C|Shared zone for request rate limiting
limit_req|h,s,l|1+|1.1.8|limit_req|-|R,C|Apply a request rate limit
limit_req_status|h,s,l|1:num|1.3.15|limit_req|503||Status for rejected requests
limit_req_log_level|h,s,l|1:enum:info|notice|warn|error|1.1.8|limit_req|error||Log level for rejected requests
limit_req_dry_run|h,s,l|1:onoff|1.17.1|limit_req|off||Log limits without enforcing them
limit_conn_zone|h|2|1.1.8|limit_conn|-|R,C|Shared zone for connection limiting
limit_conn|h,s,l|2|1.1.8|limit_conn|-|R,C|Limit simultaneous connections per key
limit_conn_status|h,s,l|1:num|1.3.15|limit_conn|503||Status for rejected connections
limit_conn_log_level|h,s,l|1:enum:info|notice|warn|error|1.1.8|limit_conn|error||Log level for rejected connections
limit_conn_dry_run|h,s,l|1:onoff|1.17.6|limit_conn|off||Log limits without enforcing them
set_real_ip_from|h,s,l|1|1.0|realip|-|R,C|Trusted proxy address or network
real_ip_header|h,s,l|1|1.0|realip|X-Real-IP|C|Header carrying the real client address
real_ip_recursive|h,s,l|1:onoff|1.3.0|realip|off||Skip all trusted addresses in the header
stub_status|s,l|0-1|1.0|stub_status|-||Basic status page
valid_referers|s,l|1+|1.0|referer|-|C|Allowed Referer header values
referer_hash_max_size|h,s,l|1:num|1.0|referer|2048||Referer hash size
referer_hash_bucket_size|h,s,l|1:size|1.0|referer|64||Referer hash bucket size
sub_filter|h,s,l|2|1.0|sub|-|R|Replace text in the response
sub_filter_once|h,s,l|1:onoff|1.0|sub|on||Replace only the first match
sub_filter_types|h,s,l|1+|1.0|sub|text/html||MIME types for sub_filter
sub_filter_last_modified|h,s,l|1:onoff|1.5.1|sub|off||Keep Last-Modified when replacing
secure_link|h,s,l|1|1.0|secure_link|-||Expression for signed links
secure_link_md5|h,s,l|1|1.0|secure_link|-||MD5 expression for signed links
secure_link_secret|l|1|1.0|secure_link|-||Secret word for signed links
mirror|h,s,l|1|1.13.4|mirror|off|R|Mirror requests to another location
mirror_request_body|h,s,l|1:onoff|1.13.4|mirror|on||Send the body to the mirror
slice|h,s,l|1:size|1.9.8|slice|0||Split a response into byte-range slices
ssi|h,s,l,il|1:onoff|1.0|ssi|off||Server side includes
ssi_types|h,s,l|1+|1.0|ssi|text/html||MIME types for SSI
gzip|h,s,l,il|1:onoff|1.0|gzip|off|C|Compress responses with gzip
gzip_comp_level|h,s,l|1:num|1.0|gzip|1|C|gzip level (1-9)
gzip_min_length|h,s,l|1:size|1.0|gzip|20|C|Minimum response length to compress
gzip_types|h,s,l|1+|1.0|gzip|text/html|R,C|MIME types to compress
gzip_vary|h,s,l|1:onoff|1.0|gzip|off|C|Add Vary: Accept-Encoding
gzip_proxied|h,s,l|1+|1.0|gzip|off|C|Compress responses to proxied requests
gzip_disable|h,s,l|1+|1.0|gzip|-||Do not compress for matching user agents
gzip_buffers|h,s,l|2|1.0|gzip|32 4k/16 8k||Buffers for compression
gzip_http_version|h,s,l|1|1.0|gzip|1.1||Minimum HTTP version to compress for
gzip_static|h,s,l|1:enum:on|off|always|1.0|gzip_static|off||Serve precompressed .gz files
gunzip|h,s,l|1:onoff|1.3.6|gunzip|off||Decompress for clients without gzip
brotli|h,s,l,il|1:onoff|1.0|brotli|off|C|Compress responses with Brotli (third-party module)
brotli_comp_level|h,s,l|1:num|1.0|brotli|6|C|Brotli level (0-11)
brotli_min_length|h,s,l|1:size|1.0|brotli|20||Minimum length for Brotli
brotli_types|h,s,l|1+|1.0|brotli|text/html|R,C|MIME types for Brotli
brotli_static|h,s,l|1:enum:on|off|always|1.0|brotli|off||Serve precompressed .br files
brotli_buffers|h,s,l|2|1.0|brotli|32 4k||Brotli buffers
brotli_window|h,s,l|1:size|1.0|brotli|512k||Brotli window size
more_set_headers|h,s,l,il|1+|1.0|headers_more|-|R|Set or replace response headers (headers-more module)
more_clear_headers|h,s,l,il|1+|1.0|headers_more|-|R|Remove response headers (headers-more module)
more_set_input_headers|h,s,l,il|1+|1.0|headers_more|-|R|Set request headers (headers-more module)
more_clear_input_headers|h,s,l,il|1+|1.0|headers_more|-|R|Remove request headers (headers-more module)
geoip_country|h|1-2|1.0|http_geoip|-|R|GeoIP country database
geoip_city|h|1-2|1.0|http_geoip|-|R|GeoIP city database
js_import|h,s,l|1+|1.0|njs|-|R|Import an njs module
js_set|h,s,l|2+|1.0|njs|-|R|Set a variable from an njs function
js_content|l,x|1|1.0|njs|-||Handle the response in njs
server|u,su|1+|1.0|upstream|-|R,C|Backend address with weight, max_fails, backup, down
zone|u,su|1-2|1.9.0|upstream|-|C|Shared memory zone for the upstream group
least_conn|u,su|0|1.3.1|upstream|-|C|Choose the server with fewest connections
ip_hash|u|0|1.0|upstream|-|C|Stick clients to a server by IP
hash|u,su|1-2|1.7.2|upstream|-||Choose the server by a hashed key
random|u,su|0-2|1.15.1|upstream|-||Choose a random server
keepalive|u|1:num|1.1.4|upstream|-|C|Idle keep-alive connections to backends
keepalive_requests|u|1:num|1.15.3|upstream|1000||Requests per upstream connection
keepalive_timeout|u|1:time|1.15.3|upstream|60s||Upstream keep-alive timeout
keepalive_time|u|1:time|1.19.10|upstream|1h||Maximum lifetime of an upstream connection
least_time|u,su|1+|1.7.10|upstream|-|P|Choose the server with least latency (Plus)
sticky|u|1+|1.5.3|upstream|-|P|Session persistence (Plus)
queue|u|1-2|1.5.12|upstream|-|P|Queue requests when servers are busy (Plus)
ntlm|u|0|1.9.2|upstream|-|P|NTLM authentication passthrough (Plus)
state|u,su|1|1.9.7|upstream|-|P|File that persists dynamic server list (Plus)
health_check|l|0+|1.7.1|upstream|-|P|Active health checks (Plus)
match|h|1|1.7.1|upstream|-|B,P|Conditions for health checks (Plus)
status_zone|s,l|1|1.13.3|upstream|-|P|Collect statistics for a zone (Plus)
api|l|0+|1.13.3|upstream|-|P|REST API (Plus)
proxy_pass|l,il,x|1|1.0|proxy|-|C|Pass requests to a backend (http:// URL or upstream)
proxy_pass|ss|1|1.9.0|stream_proxy|-|C|Pass the connection to a backend address
proxy_set_header|h,s,l|2|1.0|proxy|Host $proxy_host|R,C|Header sent to the backend
proxy_http_version|h,s,l|1:enum:1.0|1.1|1.1.4|proxy|1.0|C|HTTP version used towards the backend
proxy_connect_timeout|h,s,l|1:time|1.0|proxy|60s|C|Timeout to connect to the backend
proxy_connect_timeout|st,ss|1:time|1.9.0|stream_proxy|10s||Timeout to connect to the backend
proxy_read_timeout|h,s,l|1:time|1.0|proxy|60s|C|Timeout between two reads from the backend
proxy_send_timeout|h,s,l|1:time|1.0|proxy|60s|C|Timeout between two writes to the backend
proxy_timeout|st,ss|1:time|1.9.0|stream_proxy|10m|C|Idle timeout of a proxied stream
proxy_buffering|h,s,l|1:onoff|1.0|proxy|on|C|Buffer backend responses
proxy_buffer_size|h,s,l|1:size|1.0|proxy|4k/8k|C|Buffer for the first part of the response
proxy_buffer_size|st,ss|1:size|1.9.0|stream_proxy|16k||Buffer for stream data
proxy_buffers|h,s,l|2|1.0|proxy|8 4k/8k|C|Number and size of response buffers
proxy_busy_buffers_size|h,s,l|1:size|1.0|proxy|8k/16k||Buffers busy sending to the client
proxy_max_temp_file_size|h,s,l|1:size|1.0|proxy|1024m||Maximum temp file size for big responses
proxy_temp_file_write_size|h,s,l|1:size|1.0|proxy|8k/16k||Data written to temp files at once
proxy_request_buffering|h,s,l|1:onoff|1.7.11|proxy|on||Buffer the request body before proxying
proxy_redirect|h,s,l|1-2|1.0|proxy|default|R|Rewrite Location headers from the backend
proxy_cookie_domain|h,s,l|1-2|1.1.15|proxy|off|R|Rewrite cookie Domain attributes
proxy_cookie_path|h,s,l|1-2|1.1.15|proxy|off|R|Rewrite cookie Path attributes
proxy_hide_header|h,s,l|1|1.0|proxy|-|R,C|Do not pass a backend header to the client
proxy_pass_header|h,s,l|1|1.0|proxy|-|R|Pass a normally hidden backend header
proxy_ignore_headers|h,s,l|1+|1.0|proxy|-|R|Ignore backend headers such as Cache-Control
proxy_next_upstream|h,s,l|1+|1.0|proxy|error timeout|C|When to try the next backend
proxy_next_upstream|st,ss|1:onoff|1.9.0|stream_proxy|on||Try the next backend on connect failure
proxy_next_upstream_timeout|h,s,l|1:time|1.7.5|proxy|0||Time limit for trying next backends
proxy_next_upstream_tries|h,s,l|1:num|1.7.5|proxy|0||Number of backends to try
proxy_intercept_errors|h,s,l|1:onoff|1.0|proxy|off||Handle backend errors with error_page
proxy_pass_request_body|h,s,l|1:onoff|1.0|proxy|on||Send the request body to the backend
proxy_pass_request_headers|h,s,l|1:onoff|1.0|proxy|on||Send request headers to the backend
proxy_set_body|h,s,l|1|1.0|proxy|-||Replace the request body
proxy_method|h,s,l|1|1.0|proxy|-||HTTP method used towards the backend
proxy_bind|h,s,l|1-2|1.0|proxy|-||Local address for outgoing connections
proxy_socket_keepalive|h,s,l|1:onoff|1.15.6|proxy|off||TCP keep-alive towards the backend
proxy_limit_rate|h,s,l|1:size|1.7.7|proxy|0||Limit backend read speed
proxy_force_ranges|h,s,l|1:onoff|1.7.7|proxy|off||Allow byte ranges for backend responses
proxy_headers_hash_max_size|h,s,l|1:num|1.0|proxy|512||Proxy header hash size
proxy_headers_hash_bucket_size|h,s,l|1:size|1.0|proxy|64||Proxy header hash bucket size
proxy_store|h,s,l|1|1.0|proxy|off||Store backend responses on disk
proxy_ssl_server_name|h,s,l|1:onoff|1.7.0|proxy|off|C|Send SNI to an HTTPS backend
proxy_ssl_name|h,s,l|1|1.7.0|proxy|$proxy_host||Server name for backend certificate check
proxy_ssl_verify|h,s,l|1:onoff|1.7.0|proxy|off||Verify the backend certificate
proxy_ssl_verify_depth|h,s,l|1:num|1.7.0|proxy|1||Certificate chain depth for the backend
proxy_ssl_trusted_certificate|h,s,l|1|1.7.0|proxy|-||CA bundle for backend verification
proxy_ssl_protocols|h,s,l|1+|1.5.6|proxy|TLSv1 TLSv1.1 TLSv1.2 (1.23.4: TLSv1.2 TLSv1.3)||TLS versions towards the backend
proxy_ssl_ciphers|h,s,l|1|1.5.6|proxy|DEFAULT||Ciphers towards the backend
proxy_ssl_certificate|h,s,l|1|1.7.8|proxy|-||Client certificate for the backend
proxy_ssl_certificate_key|h,s,l|1|1.7.8|proxy|-||Client key for the backend
proxy_ssl_session_reuse|h,s,l|1:onoff|1.5.6|proxy|on||Reuse TLS sessions to the backend
proxy_ssl_conf_command|h,s,l|2|1.19.4|proxy|-|R|OpenSSL configuration command
proxy_ssl|st,ss|1:onoff|1.9.0|stream_proxy|off||Use TLS towards the backend
proxy_protocol|st,ss|1:onoff|1.9.2|stream_proxy|off||Send the PROXY protocol header
proxy_responses|st,ss|1:num|1.9.13|stream_proxy|-||Expected datagrams for UDP
proxy_requests|st,ss|1:num|1.15.7|stream_proxy|0||Datagrams after which a UDP session ends
proxy_download_rate|st,ss|1:size|1.9.3|stream_proxy|0||Limit download speed
proxy_upload_rate|st,ss|1:size|1.9.3|stream_proxy|0||Limit upload speed
proxy_cache|h,s,l|1|1.0|proxy|off|C|Cache zone to use (or off)
proxy_cache_path|h|2+|1.0|proxy|-|R,C|Cache directory, zone and limits
proxy_cache_key|h,s,l|1|1.0|proxy|$scheme$proxy_host$request_uri|C|Key of a cached response
proxy_cache_valid|h,s,l|1+|1.0|proxy|-|R,C|How long responses stay valid per status
proxy_cache_use_stale|h,s,l|1+|1.0|proxy|off|C|Serve stale responses on errors or updates
proxy_cache_lock|h,s,l|1:onoff|1.1.12|proxy|off||Only one request fills a cache entry
proxy_cache_lock_timeout|h,s,l|1:time|1.1.12|proxy|5s||Wait for a cache lock
proxy_cache_lock_age|h,s,l|1:time|1.7.8|proxy|5s||Age after which a lock is retried
proxy_cache_background_update|h,s,l|1:onoff|1.11.10|proxy|off|C|Refresh stale entries in the background
proxy_cache_revalidate|h,s,l|1:onoff|1.5.7|proxy|off||Revalidate with conditional requests
proxy_cache_min_uses|h,s,l|1:num|1.0|proxy|1||Requests before a response is cached
proxy_cache_methods|h,s,l|1+|1.0|proxy|GET HEAD||Methods that are cached
proxy_cache_bypass|h,s,l|1+|1.0|proxy|-|C|Conditions that skip the cache lookup
proxy_no_cache|h,s,l|1+|1.0|proxy|-|C|Conditions that skip storing in the cache
proxy_cache_convert_head|h,s,l|1:onoff|1.9.7|proxy|on||Convert HEAD to GET for caching
proxy_cache_max_range_offset|h,s,l|1:size|1.11.6|proxy|-||Byte range offset limit for caching
fastcgi_pass|l,il|1|1.0|fastcgi|-|C|FastCGI backend (PHP-FPM)
fastcgi_param|h,s,l|2-3|1.0|fastcgi|-|R,C|FastCGI parameter
fastcgi_index|h,s,l|1|1.0|fastcgi|-||Index file appended to URIs ending with a slash
fastcgi_split_path_info|l|1|1.0|fastcgi|-|C|Split the script name and path info
fastcgi_read_timeout|h,s,l|1:time|1.0|fastcgi|60s|C|FastCGI read timeout
fastcgi_send_timeout|h,s,l|1:time|1.0|fastcgi|60s||FastCGI send timeout
fastcgi_connect_timeout|h,s,l|1:time|1.0|fastcgi|60s||FastCGI connect timeout
fastcgi_buffer_size|h,s,l|1:size|1.0|fastcgi|4k/8k||FastCGI first buffer
fastcgi_buffers|h,s,l|2|1.0|fastcgi|8 4k/8k||FastCGI response buffers
fastcgi_busy_buffers_size|h,s,l|1:size|1.0|fastcgi|8k/16k||FastCGI busy buffers
fastcgi_intercept_errors|h,s,l|1:onoff|1.0|fastcgi|off||Handle FastCGI errors with error_page
fastcgi_keep_conn|h,s,l|1:onoff|1.1.4|fastcgi|off||Keep FastCGI connections open
fastcgi_hide_header|h,s,l|1|1.0|fastcgi|-|R|Hide a FastCGI header
fastcgi_cache|h,s,l|1|1.0|fastcgi|off||FastCGI cache zone
fastcgi_cache_path|h|2+|1.0|fastcgi|-|R|FastCGI cache directory and zone
fastcgi_cache_key|h,s,l|1|1.0|fastcgi|-||FastCGI cache key
fastcgi_cache_valid|h,s,l|1+|1.0|fastcgi|-|R|FastCGI cache validity
fastcgi_cache_bypass|h,s,l|1+|1.0|fastcgi|-||Conditions that skip the FastCGI cache lookup
fastcgi_no_cache|h,s,l|1+|1.0|fastcgi|-||Conditions that skip storing in the FastCGI cache
fastcgi_cache_use_stale|h,s,l|1+|1.0|fastcgi|off||Serve stale FastCGI cache entries on errors
fastcgi_cache_lock|h,s,l|1:onoff|1.1.12|fastcgi|off||One request at a time fills a FastCGI cache entry
fastcgi_cache_min_uses|h,s,l|1:number|1.0|fastcgi|1||Requests before a response is cached
fastcgi_ignore_headers|h,s,l|1+|1.0|fastcgi|-||Ignore backend caching headers
uwsgi_pass|l,il|1|1.0|uwsgi|-|C|uWSGI backend
uwsgi_param|h,s,l|2-3|1.0|uwsgi|-|R|uWSGI parameter
uwsgi_read_timeout|h,s,l|1:time|1.0|uwsgi|60s||uWSGI read timeout
uwsgi_send_timeout|h,s,l|1:time|1.0|uwsgi|60s||uWSGI send timeout
uwsgi_connect_timeout|h,s,l|1:time|1.0|uwsgi|60s||uWSGI connect timeout
uwsgi_modifier1|h,s,l|1:num|1.0|uwsgi|0||uWSGI modifier1
scgi_pass|l,il|1|1.0|scgi|-||SCGI backend
scgi_param|h,s,l|2-3|1.0|scgi|-|R|SCGI parameter
grpc_pass|l,il|1|1.13.10|grpc|-|C|gRPC backend (grpc:// or grpcs://)
grpc_set_header|h,s,l|2|1.13.10|grpc|Content-Length|R|Header sent to the gRPC backend
grpc_read_timeout|h,s,l|1:time|1.13.10|grpc|60s|C|gRPC read timeout
grpc_send_timeout|h,s,l|1:time|1.13.10|grpc|60s||gRPC send timeout
grpc_connect_timeout|h,s,l|1:time|1.13.10|grpc|60s||gRPC connect timeout
grpc_ssl_verify|h,s,l|1:onoff|1.13.10|grpc|off||Verify the gRPC backend certificate
grpc_ssl_server_name|h,s,l|1:onoff|1.13.10|grpc|off||Send SNI to the gRPC backend
grpc_intercept_errors|h,s,l|1:onoff|1.13.10|grpc|off||Handle gRPC errors with error_page
ssl_certificate|h,s,st,ss|1|1.0|ssl|-|R,C|PEM certificate (chain)
ssl_certificate_key|h,s,st,ss|1|1.0|ssl|-|R,C|PEM private key
ssl_protocols|h,s,st,ss|1+|1.0|ssl|TLSv1.2 TLSv1.3 (1.23.4)|C|Allowed TLS versions
ssl_ciphers|h,s,st,ss|1|1.0|ssl|HIGH:!aNULL:!MD5|C|Allowed cipher suites
ssl_prefer_server_ciphers|h,s,st,ss|1:onoff|1.0|ssl|off|C|Prefer the server cipher order
ssl_session_cache|h,s,st,ss|1-2|1.0|ssl|none|C|TLS session cache (shared:SSL:10m)
ssl_session_timeout|h,s,st,ss|1:time|1.0|ssl|5m|C|TLS session lifetime
ssl_session_tickets|h,s,st,ss|1:onoff|1.5.9|ssl|on|C|TLS session tickets
ssl_session_ticket_key|h,s,st,ss|1|1.5.7|ssl|-||Secret key file for session tickets
ssl_dhparam|h,s,st,ss|1|1.0|ssl|-|C|Diffie-Hellman parameters file
ssl_ecdh_curve|h,s,st,ss|1|1.1.0|ssl|auto||Elliptic curves for ECDHE
ssl_buffer_size|h,s|1:size|1.5.9|ssl|16k||TLS record buffer size
ssl_stapling|h,s|1:onoff|1.3.7|ssl|off|C|OCSP stapling
ssl_stapling_verify|h,s|1:onoff|1.3.7|ssl|off||Verify OCSP responses
ssl_stapling_file|h,s|1|1.3.7|ssl|-||Pre-fetched OCSP response file
ssl_stapling_responder|h,s|1|1.3.7|ssl|-||OCSP responder URL
ssl_trusted_certificate|h,s,st,ss|1|1.3.7|ssl|-|C|CA bundle for client and OCSP verification
ssl_client_certificate|h,s,st,ss|1|1.0|ssl|-|C|CA certificates that sign client certificates
ssl_verify_client|h,s,st,ss|1:enum:on|off|optional|optional_no_ca|1.0|ssl|off|C|Require client certificates (mTLS)
ssl_verify_depth|h,s,st,ss|1:num|1.0|ssl|1||Client certificate chain depth
ssl_crl|h,s,st,ss|1|1.0|ssl|-||Certificate revocation list
ssl_early_data|h,s|1:onoff|1.15.3|ssl|off||TLS 1.3 early data (0-RTT)
ssl_reject_handshake|h,s,st,ss|1:onoff|1.19.4|ssl|off|C|Reject TLS handshakes for unknown names
ssl_conf_command|h,s,st,ss|2|1.19.4|ssl|-|R|OpenSSL configuration command
ssl_password_file|h,s,st,ss|1|1.7.3|ssl|-||Passphrases for encrypted keys
ssl_ocsp|h,s|1:enum:on|off|leaf|1.19.0|ssl|off||OCSP verification of client certificates
ssl_ocsp_responder|h,s|1|1.19.0|ssl|-||OCSP responder for client certificates
ssl_certificate_cache|h,s|1+|1.27.4|ssl|-||Cache certificates loaded from variables
ssl|h,s|1:onoff|0.7.14|ssl|off|dep=1.15.0,rem=1.25.1|Use listen ... ssl instead
ssl_handshake_timeout|st,ss|1:time|1.9.0|stream_ssl|60s||TLS handshake timeout (stream)
ssl_preread|st,ss|1:onoff|1.11.5|stream_ssl_preread|off|C|Read SNI/ALPN without terminating TLS
ssl_alpn|st,ss|1+|1.21.4|stream_ssl|-||Accepted ALPN protocols (stream)
http2|h,s|1:onoff|1.25.1|v2|off|C|Enable HTTP/2 for the server
http2_max_concurrent_streams|h,s|1:num|1.9.5|v2|128||Concurrent HTTP/2 streams per connection
http2_recv_buffer_size|h|1:size|1.9.5|v2|256k||HTTP/2 receive buffer per worker
http2_chunk_size|h,s,l|1:size|1.9.5|v2|8k||Maximum HTTP/2 response chunk
http2_body_preread_size|h,s|1:size|1.11.0|v2|64k||HTTP/2 body preread buffer
http2_idle_timeout|h,s|1:time|1.9.5|v2|3m|dep=1.19.7,rem=1.21.0|Use keepalive_timeout instead
http2_max_requests|h,s|1:num|1.11.6|v2|1000|dep=1.19.7,rem=1.21.0|Use keepalive_requests instead
http2_push|h,s,l|1|1.13.9|v2|off|dep=1.25.1,rem=1.25.1|HTTP/2 server push (removed)
http2_push_preload|h,s,l|1:onoff|1.13.9|v2|off|dep=1.25.1,rem=1.25.1|Push preload links (removed)
http3|h,s|1:onoff|1.25.0|v3|on|C|Enable HTTP/3 (QUIC) for the server
http3_hq|h,s|1:onoff|1.25.0|v3|off||HTTP/0.9 over QUIC (testing)
http3_max_concurrent_streams|h,s|1:num|1.25.0|v3|128||Concurrent HTTP/3 streams
http3_stream_buffer_size|h,s|1:size|1.25.0|v3|64k||HTTP/3 stream buffer
quic_retry|h,s|1:onoff|1.25.0|v3|off|C|Address validation with QUIC retry
quic_gso|h,s|1:onoff|1.25.0|v3|off||Use UDP segmentation offload
quic_host_key|h,s|1|1.25.0|v3|-||Secret key for QUIC tokens
quic_active_connection_id_limit|h,s|1:num|1.25.0|v3|2||QUIC connection id limit
quic_bpf|m|1:onoff|1.25.0|v3|off||Use eBPF to route QUIC packets
allow|st,ss|1|1.9.0|stream|-|R,C|Allow an address or network (stream)
deny|st,ss|1|1.9.0|stream|-|R,C|Deny an address or network (stream)
access_log|st,ss|1+|1.11.4|stream|logs/access.log|R|Stream access log
log_format|st|2+|1.11.4|stream|-|R|Define a stream log format
limit_conn_zone|st|2|1.9.3|stream|-|R|Shared zone for stream connection limiting
limit_conn|st,ss|2|1.9.3|stream|-|R|Limit stream connections per key
tcp_nodelay|st,ss|1:onoff|1.9.4|stream|on||Disable Nagle for stream connections
preread_timeout|st,ss|1:time|1.11.5|stream|30s||Timeout for reading the preread buffer
preread_buffer_size|st,ss|1:size|1.11.5|stream|16k||Preread buffer size
resolver|st,ss|1+|1.11.3|stream|-||DNS servers for stream
resolver_timeout|st,ss|1:time|1.11.3|stream|30s||DNS timeout for stream
variables_hash_max_size|st|1:num|1.11.2|stream|1024||Variables hash size (stream)
proxy_bind|st,ss|1-2|1.9.0|stream_proxy|-||Local address for outgoing stream connections
proxy_socket_keepalive|st,ss|1:onoff|1.15.6|stream_proxy|off||TCP keep-alive towards the backend
proxy_ssl_server_name|st,ss|1:onoff|1.19.4|stream_proxy|off||Send SNI to a TLS backend (stream)
proxy_ssl_name|st,ss|1|1.19.4|stream_proxy|-||Name used to verify the backend (stream)
proxy_ssl_verify|st,ss|1:onoff|1.9.0|stream_proxy|off||Verify the TLS backend (stream)
proxy_ssl_trusted_certificate|st,ss|1|1.9.0|stream_proxy|-||CA bundle for backend verification (stream)
proxy_ssl_certificate|st,ss|1|1.9.0|stream_proxy|-||Client certificate for the backend (stream)
proxy_ssl_certificate_key|st,ss|1|1.9.0|stream_proxy|-||Client key for the backend (stream)
set_real_ip_from|st,ss|1|1.11.4|stream|-|R|Trusted PROXY protocol source (stream)
`;

function parseArgs(spec: string): ArgSpec {
  const [count, typesRaw] = spec.split(/:(.*)/s);
  let min = 0;
  let max = 0;
  if (count.endsWith("+")) {
    min = Number(count.slice(0, -1));
    max = Infinity;
  } else if (count.includes("-")) {
    const [a, b] = count.split("-");
    min = Number(a);
    max = Number(b);
  } else {
    min = max = Number(count);
  }
  const types = typesRaw ? typesRaw.split(",").map((t) => t as ArgType) : [];
  return { min, max, types };
}

function parseRow(line: string): DirectiveDef {
  // The enum alternatives themselves contain "|", so the row is split by pattern, not blindly by "|".
  const m = /^([a-z0-9_]+)\|([a-z,]+)\|(.*?)\|(\d+(?:\.\d+)*)\|([a-z0-9_]+)\|(.*?)\|([A-Za-z,=.0-9]*)\|(.*)$/.exec(line);
  if (!m) throw new Error(`bad directive row: ${line}`);
  const [, name, ctx, args, since, module, def, flagStr, description] = m;
  const flags = flagStr.split(",").filter(Boolean);
  const flag = (k: string) => flags.find((f) => f.startsWith(`${k}=`))?.slice(k.length + 1) ?? "";
  return {
    name,
    contexts: ctx.split(",") as Ctx[],
    args: parseArgs(args),
    since,
    module,
    default: def === "-" ? "" : def,
    repeatable: flags.includes("R"),
    block: flags.includes("B"),
    plus: flags.includes("P"),
    deprecated: flag("dep"),
    removed: flag("rem"),
    description,
    descriptionKh: "",
    common: flags.includes("C"),
  };
}

const rows: DirectiveDef[] = TABLE.split("\n")
  .map((l) => l.trim())
  .filter(Boolean)
  .map(parseRow);

const BY_NAME = new Map<string, DirectiveDef[]>();
for (const d of rows) BY_NAME.set(d.name, [...(BY_NAME.get(d.name) ?? []), d]);

/** Attach Khmer descriptions (called by directives-kh.ts at import time). */
export function setKhmerDescriptions(map: Record<string, string>): void {
  for (const d of rows) d.descriptionKh = map[d.name] ?? d.descriptionKh;
}

/** Every row of the database (one per name+context family). */
export const DIRECTIVES: readonly DirectiveDef[] = rows;

/** All definitions of a directive name (the same name can exist in http and stream with different arguments). */
export function lookupDirective(name: string): DirectiveDef[] {
  return BY_NAME.get(name) ?? [];
}

/** The definition of `name` valid in `ctx`, if any. */
export function directiveFor(name: string, ctx: Ctx): DirectiveDef | undefined {
  return lookupDirective(name).find((d) => d.contexts.includes(ctx) || (ctx === "il" && d.contexts.includes("i")));
}

/** Availability of one definition for a target: null when usable, otherwise the reason code. */
export function unavailableReason(
  d: DirectiveDef,
  t: { nginxVersion: string; edition: "oss" | "plus"; modules: string[] },
  optional: readonly string[],
): "version" | "removed" | "module" | "plus" | null {
  if (d.plus && t.edition !== "plus") return "plus";
  if (d.removed && cmpVersion(t.nginxVersion, d.removed) >= 0) return "removed";
  if (cmpVersion(t.nginxVersion, d.since) < 0) return "version";
  if (optional.includes(d.module) && !t.modules.includes(d.module) && !(d.module === "auth_jwt_plus" && t.edition === "plus"))
    return "module";
  return null;
}
