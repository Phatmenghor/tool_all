/* Functional sweep over every client tool, from its real definition (backups/sweep/definitions.jsonl, made by
   scripts/report/fetch-definitions.sh). Writes one verdict line per tool to backups/sweep/results-<shard>.jsonl:
   execution (the sample runs and gives output), validation (a blank required field and junk are refused or handled,
   never crash), translation (field labels, help, report headings and error messages have Khmer).
   It proves nothing about whether an answer is correct: that stays with the known-answer tests.
   Run: SWEEP=1 [SWEEP_SHARD=0 SWEEP_SHARDS=4] npx vitest run functional.sweep --maxWorkers=1 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, it, vi } from "vitest";
import { isFieldHidden, serializeOptions, validateOptions, withDefaults } from "@/components/tools/options-form";
import { plainHeading } from "@/components/tools/report-text";
import { lookupCategoryText } from "@/i18n/category-text";
import { translator } from "@/i18n";
import { loadClientTool } from "@/tools/registry";
import type { ClientTool, ClientToolOutput } from "@/tools/types";
import { exampleOptions } from "@/workspace/lib/example-values";
import { loadFamilySamples } from "@/workspace/lib/family-samples";
import { mergeDefaults } from "@/workspace/lib/options";
import { SAMPLES } from "@/workspace/screens/calc-units-color-qr/family-input";

const root = join(__dirname, "../../../../..", "backups/sweep");
const shard = Number(process.env.SWEEP_SHARD ?? 0);
const shards = Number(process.env.SWEEP_SHARDS ?? 1);
const reports = join(__dirname, "../../../../..", "docs/report/functional");
const out = join(reports, `results-${shard}.jsonl`);
type Option = {
  name: string;
  type?: string;
  label?: string;
  labelKh?: string;
  help?: string;
  helpKh?: string;
  description?: string;
  descriptionKh?: string;
  required?: boolean;
  default?: unknown;
  example?: unknown;
};
type Example = { text?: string; options?: Record<string, unknown> };
type Def = {
  slug: string;
  engineCode: string;
  strategy: string;
  preset?: Record<string, unknown> | null;
  definition: { files?: unknown; options?: Option[]; workspace?: { examples?: Example[] | null } | null };
};
type Field = Parameters<typeof validateOptions>[0][number];
type Verdict = "PASS" | "FAIL" | "NOT TESTED";

const KHMER = /[\u1780-\u17FF]/;
const kh = translator("kh");
/** English that needs no translation: codes, units and names without a lower-case word ("JSON", "URL", "SHA-256"). */
const technical = (s: string) => !/[a-z]{3,}/.test(s);
/** The page's own rule (workspace/lib/localize-detail): Khmer script in the data, else a translation of either text. */
const hasKhmer = (english: string | undefined, khmer?: string) =>
  !english || technical(english) || [english, khmer].some((s) => !!s && (KHMER.test(s) || KHMER.test(lookupCategoryText(kh, s) ?? "")));

/** Names of formats, languages, products and algorithms offered as choices: written the same in Khmer. */
const NAMES = new Set(
  (
    "json csv jsonl tsv bash sql xml powershell cmd hex github gitlab bitbucket spring quartz unix cron6 postgresql sqlite " +
    "sql server mariadb oracle mysql base64 base64url base58 base36 base32 utf8 utf-8 ascii markdown html yaml svg png " +
    "xlsx rgb rgba hsl hsla hex8 oklch oklab lab lch hwb srgb srgb-linear lrgb macos windows linux debian alpine ubuntu " +
    "rocky rhel nginx plus kong traefik envoy apisix express maven gradle npm yarn pnpm nextjs node python java php " +
    "javascript typescript kubernetes docker ghcr dockerhub azure microsoft slack discord twitter instagram stripe jenkins " +
    "postman insomnia insomnia5 thunder bruno gitea uuid uuid-v4 uuid-v7 ulid nanoid rfc3986 whatwg sha1 sha256 sha384 " +
    "sha512 http tcp cbc ecb draft-07 nginx plus " +
    // Spellings that category-text.ts shows as written (its LITERALS list).
    ".env max-age non-ascii url-safe read-only no-edit " +
    // Identifiers and literal config values (formats, algorithms, products, commands' fixed spellings).
    "toml eventbridge gcp display-p3 hsv cmyk xyz yuv ycbcr hsi linear-rgb adobe-rgb rec2020 prophoto css " +
    "unless-stopped bearer api-key latin1 forgejo sqlserver spring-boot-maven spring-boot-gradle gha curl " +
    "spring-cloud-gateway iso-8859-1 base62 pkcs7 utf16le utf16be sha3_256 snowflake compose-ssh kubectl " +
    "sha3_224 sha3_384 sha3_512 ctr apikey tsid circleci sha224 sha512_224 sha512_256 keccak256 keccak512 " +
    "ripemd160 whirlpool iso url ksuid xid objectid sonyflake machado vienot postgres der cuid cuid2 cron pem " +
    "blake3 mysql-swap typeid firebase-push-id fedora ruby windows-1252 latin-1 ecdsa utf-16le shake128 " +
    "shake256 blake2b blake2s almalinux redis wsl openapi har rsa-pkcs1 rsa-pss dsa utf-16be crlf ndjson " +
    "fastapi prometheus csharp bitcoin flickr ripple uri jdbc windows-1251 koi8-r jwk json-api google " +
    "spring-boot centos rust geojson mongodb kotlin swift dart syslog systemd gitflow pre-commit pre-push ogg " +
    "opus chroma jwt client_secret_basic client_secret_post private_key_jwt secp256k1 iso-8859-2 iso-8859-15 " +
    "tis-620 shift_jis euc-jp euc-kr gbk big5 gcm cfb ccm siv rsa laravel django rails data-uri jpeg dotnet " +
    "json-file ssh bun aarch64 fixedrate fixeddelay vscode github-flow wiremock hmac-sha256 ml-dsa-44 " +
    "ml-dsa-65 ml-dsa-87 slh-dsa-sha2-128f slh-dsa-sha2-128s slh-dsa-sha2-192f slh-dsa-sha2-192s " +
    "slh-dsa-sha2-256f slh-dsa-sha2-256s slh-dsa-shake-128f slh-dsa-shake-128s slh-dsa-shake-192f " +
    "slh-dsa-shake-192s slh-dsa-shake-256f slh-dsa-shake-256s id_token 3des camelcase snake_case pascalcase " +
    "base32hex utf-32le utf-32be windows-1250 css-url uuidv7 flask hal binary16 gzip okabe-ito tailwind gpl " +
    "pdf ase aco oauth2 aws webp zip wkt hmac tar http-wget http-curl clusterip nodeport loadbalancer msys " +
    "mongo osxkeychain pip vim emacs git diff3 zdiff3 mermaid azure-devops prepare-commit-msg commit-msg " +
    "post-commit pre-rebase post-checkout post-merge post-rewrite pre-receive post-receive mockserver prism " +
    "hmac-sha512 hmac-sha3-256 hmac-blake2b aes-cmac poly1305 kmac128 kmac256 blake2b-keyed blake3-keyed mov " +
    "quicktime mkv matroska form_post authorization_code client_credentials rsa-4096 aes256 kebab-case base16 " +
    "base45 base58check base85 ascii85 base91 node-pg xxd hexdump pcre argon2id bcrypt scrypt " +
    "chacha20-poly1305 xchacha20-poly1305 pkcs8-to-pkcs1 pkcs1-to-pkcs8 totp hotp ml-kem-512 ml-kem-768 " +
    "ml-kem-1024 express5 urlpattern smallint bigint char36 uuid-package esm commonjs utf8-octal zlib visa " +
    "mastercard amex scss dotenv resilience4j-yaml resilience4j-java polly grpc caddy haproxy wss urlencoded " +
    "ansi ftp srt vtt gif avi webm aws-sigv4-s3 tar.gz posix apache netlify iis apt linux/amd64 linux/arm64 " +
    "macvlan ipvlan elasticsearch iptables firewalld journald secretservice cosign-keyless cosign-key " +
    "docker-trust spdx-json cyclonedx-json sarif cargo semver ecr gcs htpasswd darwin winget homebrew nano " +
    "ofelia supercronic onfailure shedlock fireoncenow donothing java21 filter-repo sublime xcode gpg meld " +
    "kdiff3 p4merge vimdiff libsecret gitlab-flow svn opensuse freebsd ntlm bsd-2-clause bsd-3-clause " +
    "unlicense apache-2.0 gpl-3.0-or-later lgpl-3.0-or-later agpl-3.0-or-later calibri arial cambria georgia " +
    "verdana jsonpath jmespath scram-sha-256 crc32 crc32-bzip2 m4r mp3 android iphone crc32c gson moshi " +
    "jackson kotlinx.serialization system.text.json newtonsoft.json " +
    "urn:ietf:params:oauth:grant-type:device_code dataclasses typeddict rsa-3072 t-sql pl/sql bigquery amazon " +
    "redshift spark rfc1924 xor pchar time_series tenant_id cdata img python-psycopg php-pdo " +
    "csharp-npgsql go-sql dot.case path/case train-case ssh-to-pem pem-to-ssh pinterest tiktok lf crc64-xz " +
    "crc64-ecma-182 ibm uts46 hikaricp sqlalchemy oaep pkcs1 userinfo href html4 html5 dataclass " +
    "icao text/plain application/json text/html image/png image/jpeg image/svg+xml application/pdf " +
    "filter[type]=cafe filter.type=cafe tags=a&tags=b rsa-oaep-aes-256-gcm x25519-hkdf-aes-256-gcm argon2i " +
    "argon2d pbkdf2-sha256 pbkdf2-sha512 crc8 crc8-maxim crc16-arc crc16-ccitt-false crc16-xmodem crc16-modbus " +
    "crc16-kermit crc16-x25 murmur3-32 murmur3-x64-128 xxh32 xxh64 xxh3 xxh128 aes-gcm-96 aes-ccm-96 " +
    "aes-ctr-128 curve25519 ecc aes-gcm aes-cbc aes-ecb aes-ctr aes-ccm aes-siv 3des-cbc des-cbc fernet aes " +
    "ecdsa-ecdh des chacha20 keccak-256 uuidv4 at+jwt rfc7515 rfc7797 proto3 proto2 njs-hmac nginx-plus " +
    "aws-http-api spa gen_random_uuid uuid-ossp rowid uuid-urn hibernate-time hibernate-v7 jdk uuid-creator " +
    "yml ip-hash uuid-v5 srgb-to-adobe-rgb adobe-rgb-to-srgb srgb-to-rec2020 rec2020-to-srgb srgb-to-prophoto " +
    "prophoto-to-srgb deflate-raw brotli lz4-block snappy snappy-raw bzip2 lzma rec601 paul-tol-muted paul-tol " +
    "linestring polygon spring-security fnv1a32 fnv1a64 __host- content-disposition versionmismatch " +
    "mustunderstand dataencodingunknown auth-int graphql-transport-ws graphql-ws ws-security ws-addressing " +
    "sliding-window-log github-webhook stripe-webhook slack-request spring-retry axios-retry hystrix istio " +
    "gatus locust jmeter artillery roundrobin chash ewma least_conn gherkin jest pytest restassured pact-json " +
    "gfm asciidoc rst cors oauth spki pkcs8 pkcs1-public localstorage sessionstorage indexeddb axios " +
    "json-patch merge-patch graphql utf-16 accept-language accept-charset accept-encoding odata dotnet9 " +
    "kotlin-uuid jvm-uuid mtls problem+json jsonapi spring-actuator docker-compose aws-alb sid tns tcps quic " +
    "http3 incr lua-padded aws-cn innodb ejson jwt-bearer oauth2-client-credentials oauth2-authorization-code " +
    "oauth2-password oauth2-implicit openid-connect mutual-tls " +
    "rsql siren openid utf8-hex utf16-hex binary32 " +
    "binary64 urn tel ipv4 ipv6 gpx chartjs utf-8-bom tgz ios " +
    "outlook office365 yahoo ics facebook linkedin youtube reddit whatsapp " +
    "telegram snapchat amazon-tag noopener nofollow ugc htaccess " +
    "aws-api-gateway ftps oracle-sid h2-mem h2-file h2-tcp hsqldb-mem libpq ado mongodb+srv rediss amqp amqps " +
    "mqtt mqtts ldap ldaps vercel http-ruby apk dnf " +
    "env_file buildx zstd windows/amd64 darwin/arm64 vepa " +
    "passthru udp nfs cifs tmpfs rshared rslave rprivate gitbash mssql rabbitmq grafana minio influxdb gelf " +
    "fluentd awslogs splunk etwlogs gcplogs logentries wincred syft trivy docker-scout vuln,secret " +
    "vuln,secret,misconfig cyclonedx quickview cves sbom local0 local1 local2 local3 local4 local5 local6 " +
    "local7 emerg stdout stderr epoch-s epoch-ms rfc5424micro rfc5424 rfc3164 c-cpp-rust schtasks launchd uat " +
    "acr gar inmemory letsencrypt az-login service-principal azurecr.io azurecr.us azurecr.cn skopeo harbor " +
    "wsl2 hyper-v dmg linux-debian linux-rhel ufw zsh ksh nvim crond cronie anacron debian-cron alpine-crond " +
    "emptydir pvc configmap hostpath calendarinterval dailytimeinterval firenow nextwithexistingcount " +
    "nextwithremainingcount nowwithexistingcount nowwithremainingcount rake python3.12 nodejs20.x dotnet8 " +
    "python312 nodejs20 toml-only rsync-ssh scp aws-s3 sendmail curl-smtps clamav lynis trivy-fs rkhunter " +
    "zabbix-userparameter monit /bin/bash /bin/sh flock mkdir etcd systemd-run cgroup-v2 rev-parse ls-files " +
    "ls-remote for-each-ref cat-file blob:none blob:limit=1m tree:0 codeberg sourcehut scala elixir react " +
    "angular vue svelte unity intellij eclipse netbeans visualstudio androidstudio gitdir gitdir/i onbranch " +
    "hasconfig:remote.*.url notepad++ textmate openssl schannel dpapi gitgraph flowchart husky prettier gofmt " +
    "rustfmt shfmt eslint ruff shellcheck golangci stylelint helm gitleaks trufflehog rebase_merge pwsh gerrit " +
    "cruft 1.week.ago 2.weeks.ago 1.day.ago lfs chocolatey scoop graphviz calver mercurial stringdata gunicorn " +
    "uwsgi uvicorn wireguard crontab github-actions localhost example.com openrc gentoo sysv " +
    "kubernetes-cronjob ingress-nginx "
  ).split(" "),
);
const isName = (label: string) =>
  label
    .toLowerCase()
    .split(/\s+|\(|\)/)
    .every((w) => !w || NAMES.has(w) || /^[\d.]+$/.test(w) || w === "stable" || w === "mainline");

const locale = (value: "en" | "km") => (document.documentElement.lang = value);
const limit = <T>(work: Promise<T>) =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("SWEEP_TIMEOUT")), 8000))]);
const produced = (r: ClientToolOutput) => !!(r.text || r.html || r.file || r.items?.length || (r.json && Object.keys(r.json).length));

/** `main` is what the sample button put in the main text box; a form field named input or source replaces it. */
async function attempt(tool: ClientTool, fields: Field[], values: ReturnType<typeof withDefaults>, main = "") {
  const kh = document.documentElement.lang === "km";
  const refused = validateOptions(fields, values, { t: translator(kh ? "kh" : "en"), kh });
  if (refused) return { ok: false as const, crashed: false, message: `FORM: ${refused}`.slice(0, 160), error: new Error(refused) };
  try {
    const options = serializeOptions(fields, values);
    const text = String(options.input ?? options.source ?? main);
    const result = await limit(Promise.resolve(tool.run({ text, options })));
    return { ok: true as const, result };
  } catch (e) {
    const error = e as Error & { code?: string };
    // A refusal is an error the tool meant: anything the language itself throws is a crash.
    const crashed = /^(TypeError|RangeError|ReferenceError|SyntaxError)$/.test(error.name) && !error.code;
    return { ok: false as const, crashed, message: `${error.code ?? error.name}: ${error.message}`.slice(0, 160), error };
  }
}

beforeAll(() => {
  vi.stubGlobal("fetch", () => Promise.reject(new Error("SWEEP_OFFLINE")));
  mkdirSync(reports, { recursive: true });
  writeFileSync(out, "");
});
afterAll(() => {
  vi.unstubAllGlobals();
  locale("en");
});

async function check({ slug, engineCode, preset, definition }: Def) {
  const options = definition.options ?? [];
  const row: { slug: string; execution: Verdict; validation: Verdict; translation: Verdict; notes: string[] } = {
    slug,
    execution: "NOT TESTED",
    validation: "NOT TESTED",
    translation: "NOT TESTED",
    notes: [],
  };
  const missing = [
    ...options.filter((o) => !hasKhmer(o.label, o.labelKh)).map((o) => `label ${o.label}`),
    ...options.filter((o) => !hasKhmer(o.help ?? o.description, o.helpKh ?? o.descriptionKh)).map((o) => `help of ${o.name}`),
  ];
  for (const o of options)
    for (const c of (o as { options?: { label?: string; labelKh?: string }[] }).options ?? [])
      if (!isName(c.label ?? "") && !hasKhmer(c.label, c.labelKh)) missing.push(`choice ${c.label}`);
  const tool = await loadClientTool(engineCode).catch(() => null);
  if (!tool) return { ...row, notes: ["no client engine: not covered by this sweep"] };
  if (definition.files) return { ...row, notes: ["needs files: not covered by this sweep"] };
  const fields = options as unknown as Field[];
  // What the Sample button fills: the stored examples, else the engine's, else the family fixtures (workspace/host.tsx).
  const stored = (definition.workspace?.examples ?? []).filter((e) => e && (e.text || e.options));
  const own = (tool.examples ?? []) as Example[];
  const example: Example | undefined = stored[0] ?? own[0] ?? (await loadFamilySamples(slug, false))[0];
  const main = example?.text ?? "";
  let sample: ReturnType<typeof withDefaults>;
  if (example) {
    const filled = exampleOptions(fields, preset, { text: main, options: example.options });
    sample = withDefaults(fields, mergeDefaults(fields, filled));
  } else {
    sample = withDefaults(fields, { ...(preset ?? {}), ...SAMPLES[slug] } as Record<string, string>);
    for (const o of options)
      if ((sample[o.name] === undefined || sample[o.name] === "") && o.example !== undefined) sample[o.name] = o.example as string;
  }
  const noSample = options
    .filter((o) => o.required && (sample[o.name] === undefined || sample[o.name] === "") && !(main && /^(input|source)$/.test(o.name)))
    .map((o) => o.name);
  locale("en");
  const first = await attempt(tool, fields, sample, main);
  if (!first.ok && noSample.length) row.notes.push(`no sample for ${noSample.join(", ")}: execution not covered`);
  else if (!first.ok) {
    if (
      /SWEEP_OFFLINE|SWEEP_TIMEOUT|NETWORK|FETCH|canvas|getContext|createImageBitmap|concatUint8?N?Array|concatUintNArray/i.test(
        first.message,
      )
    )
      return { ...row, notes: [`sample needs a browser or network: ${first.message}`] };
    return { ...row, execution: "FAIL" as const, notes: [`sample: ${first.message}`] };
  }
  if (first.ok) {
    row.execution = produced(first.result) ? "PASS" : "FAIL";
    if (row.execution === "FAIL") row.notes.push("sample gave no output");
  }

  const faults: string[] = [];
  const errors: (typeof sample)[] = [];
  const required = options.filter((o) => o.required && o.type !== "select" && o.type !== "boolean" && !(preset && o.name in preset));
  for (const o of required) {
    const values = { ...sample, [o.name]: "" };
    const r = await attempt(tool, fields, values, /^(input|source)$/.test(o.name) ? "" : main);
    if (r.ok) faults.push(`empty ${o.name} still gives a result`);
    else if (r.crashed) faults.push(`empty ${o.name} crashes: ${r.message}`);
    else errors.push(values);
  }
  const typed = options.filter((o) => ["text", "textarea", "number"].includes(o.type ?? "text"));
  for (const o of typed.filter((o) => !isFieldHidden(o as unknown as Field, fields, sample)).slice(0, 6)) {
    const values: typeof sample = { ...sample, [o.name]: o.type === "number" ? "zz!!" : "\u0000<%{[zz!!" };
    const r = await attempt(tool, fields, values, main);
    if (!r.ok && r.crashed) faults.push(`junk in ${o.name} crashes: ${r.message}`);
    else if (!r.ok) errors.push(values);
    else if (o.type === "number") faults.push(`${o.name} accepts text as a number`);
  }
  row.validation = faults.length ? "FAIL" : "PASS";
  row.notes.push(...faults.slice(0, 4));

  locale("km");
  for (const values of errors.slice(0, 4)) {
    const r = await attempt(tool, fields, values, main);
    if (!r.ok && !KHMER.test(r.error.message)) missing.push(`error "${r.error.message.slice(0, 80)}"`);
  }
  const second = await attempt(tool, fields, sample, main);
  if (second.ok && second.result.json) {
    for (const [key, value] of Object.entries(second.result.json)) {
      const columns = Array.isArray(value) && value[0] && typeof value[0] === "object" ? Object.keys(value[0] as object) : [];
      for (const k of [key, ...columns])
        if (!["answer", "result", "rows", "preview", "structured"].includes(k) && !hasKhmer(plainHeading(k)))
          missing.push(`heading ${plainHeading(k)}`);
    }
  }
  locale("en");
  row.translation = missing.length ? "FAIL" : second.ok ? "PASS" : "NOT TESTED";
  row.notes.push(...[...new Set(missing)].slice(0, process.env.SWEEP_ALL ? 999 : 6).map((m) => `no Khmer: ${m}`));
  return row;
}

it.skipIf(!process.env.SWEEP)(
  "sweeps every client tool",
  async () => {
    const all: Def[] = readFileSync(join(root, "definitions.jsonl"), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));
    for (const def of all.filter((_, i) => i % shards === shard)) {
      const row = await check(def).catch((e) => ({
        slug: def.slug,
        execution: "NOT TESTED",
        validation: "NOT TESTED",
        translation: "NOT TESTED",
        notes: [`sweep: ${String(e).slice(0, 160)}`],
      }));
      appendFileSync(out, `${JSON.stringify({ ...row, at: new Date().toISOString() })}\n`);
    }
  },
  3_600_000,
);
