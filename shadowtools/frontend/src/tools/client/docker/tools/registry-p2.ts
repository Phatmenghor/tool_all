/* Docker Tools: registry server configuration, authentication, TLS, storage, maintenance, API requests and inspection of pasted registry data. (part 2 of 4) */
import { comment } from "../core/cmdgen";
import { quote, type Json } from "../core/docker-common";
import { fail } from "../core/errors";
import { bo, limit, mk, nu, O, se, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { SHELL, GEN, NAME, REFS, host, path, yaml, regSecretNote, registryConfig } from "./registry-p1";

export const registryToolsPart1: Record<string, DockerTool> = {
  "docker-registry-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Docker Registry",
    ov: [
      "Generates a config.yml for the open source Docker registry (distribution): storage backend (filesystem, S3, Azure, GCS or memory), listen address, optional TLS, htpasswd authentication, delete support, upload purging, health checks and an optional Redis cache. Cloud credentials are not written: they come from environment variables or the instance role.",
      "បង្កើត config.yml សម្រាប់ Docker registry ប្រភពបើកចំហ (distribution)៖ storage backend (ប្រព័ន្ធឯកសារ S3 Azure GCS ឬមេម៉ូរី) អាសយដ្ឋានស្តាប់ TLS ជាជម្រើស ការផ្ទៀងផ្ទាត់ htpasswd ការគាំទ្រការលុប ការសម្អាតការ upload ការត្រួតពិនិត្យសុខភាព និងឃ្លាំងសម្ងាត់ Redis ជាជម្រើស។ ព័ត៌មានសម្គាល់ cloud មិនត្រូវបានសរសេរទេ៖ ពួកវាមកពីអថេរបរិស្ថាន ឬតួនាទីឧបករណ៍។",
    ],
    use: [
      "Use it as the config of a self-hosted registry before mounting it at /etc/docker/registry/config.yml.",
      "ប្រើជាការកំណត់នៃ registry ដែលរៀបចំដោយខ្លួនឯង មុន mount វានៅ /etc/docker/registry/config.yml។",
    ],
    lim: GEN,
    input: false,
    sensitive: true,
    opts: [
      se("storage", ["filesystem", "s3", "azure", "gcs", "inmemory"], "filesystem", "Storage backend.", "storage backend។"),
      tx("rootDirectory", "/var/lib/registry", "Root directory (filesystem).", "ថតឫស (ប្រព័ន្ធឯកសារ)។"),
      tx("bucket", "my-registry-bucket", "Bucket (S3 or GCS).", "bucket (S3 ឬ GCS)។"),
      tx("region", "us-east-1", "S3 region.", "តំបន់ S3។"),
      tx("container", "registry", "Azure container.", "container របស់ Azure។"),
      tx("addr", ":5000", "Listen address.", "អាសយដ្ឋានស្តាប់។"),
      bo("tls", true, "Serve TLS directly (recommended unless a proxy terminates it).", "ផ្តល់ TLS ដោយផ្ទាល់ (ណែនាំ លើកលែងតែ proxy បញ្ចប់វា)។"),
      tx("certificate", "/certs/registry.crt", "Certificate path in the container.", "ផ្លូវវិញ្ញាបនបត្រក្នុង container។"),
      tx("privateKey", "/certs/registry.key", "Private key path in the container.", "ផ្លូវសោឯកជនក្នុង container។"),
      se("auth", ["htpasswd", "none"], "htpasswd", "Authentication.", "ការផ្ទៀងផ្ទាត់។"),
      tx("htpasswdPath", "/auth/htpasswd", "htpasswd file path in the container.", "ផ្លូវឯកសារ htpasswd ក្នុង container។"),
      bo(
        "delete",
        false,
        "Allow deleting manifests (needed for garbage collection of removed images).",
        "អនុញ្ញាតការលុប manifest (ត្រូវការសម្រាប់ garbage collection នៃរូបភាពដែលបានលុប)។",
      ),
      tx(
        "redis",
        "",
        "Redis address host:port for the blob cache (empty: in-memory).",
        "អាសយដ្ឋាន Redis host:port សម្រាប់ឃ្លាំង blob (ទទេ៖ ក្នុងមេម៉ូរី)។",
      ),
    ],
    s: [
      { storage: "filesystem", tls: true, auth: "htpasswd", delete: true },
      {
        storage: "s3",
        bucket: "my-registry-bucket",
        region: "eu-west-1",
        addr: ":5000",
        tls: false,
        auth: "none",
        delete: false,
        redis: "redis:6379",
      },
    ],
    rel: [
      "private-docker-registry-setup-generator",
      "docker-registry-tls-configuration-generator",
      "docker-registry-storage-configuration-generator",
    ],
    refs: ["oci-distribution-spec", "docker-hub", "engine-security"],
    run: (o) => {
      const storage = o.choice("storage", ["filesystem", "s3", "azure", "gcs", "inmemory"] as const, "filesystem");
      const addr = (o.str("addr", ":5000") ?? "").trim();
      if (!/^(?:[A-Za-z0-9.-]*):\d{1,5}$/.test(addr)) fail("badInput", { message: "addr: use :5000 or host:port" });
      const redis = (o.str("redis", "") ?? "").trim();
      if (redis && !/^[A-Za-z0-9.-]+:\d{1,5}$/.test(redis)) fail("badInput", { message: "redis: use host:port" });
      const bucket = (o.str("bucket", "") ?? "").trim();
      if ((storage === "s3" || storage === "gcs") && !/^[a-z0-9][a-z0-9._-]{2,62}$/.test(bucket))
        fail("badInput", { message: "bucket: 3-63 lower case letters, digits, . _ -" });
      const region = (o.str("region", "") ?? "").trim();
      if (storage === "s3" && !/^[a-z]{2}(?:-[a-z]+)+-\d$/.test(region)) fail("badInput", { message: "region: for example us-east-1" });
      const c = registryConfig({
        storage,
        dir: path(o.str("rootDirectory", "/var/lib/registry"), "rootDirectory"),
        bucket,
        region,
        container: (o.str("container", "registry") ?? "").trim() || "registry",
        addr,
        tls: o.bool("tls", true),
        cert: path(o.str("certificate", ""), "certificate"),
        key: path(o.str("privateKey", ""), "privateKey"),
        auth: o.choice("auth", ["htpasswd", "none"] as const, "htpasswd"),
        htpasswd: path(o.str("htpasswdPath", ""), "htpasswdPath"),
        delete: o.bool("delete", false),
        redis,
      });
      const notes = [
        `# config.yml for the registry image (mount at /etc/docker/registry/config.yml)`,
        `# ${regSecretNote}`,
        ...(storage === "s3"
          ? ["# S3: REGISTRY_STORAGE_S3_ACCESSKEY and REGISTRY_STORAGE_S3_SECRETKEY, or an instance or task role (preferred)"]
          : storage === "azure"
            ? ["# Azure: REGISTRY_STORAGE_AZURE_ACCOUNTNAME and REGISTRY_STORAGE_AZURE_ACCOUNTKEY"]
            : storage === "gcs"
              ? ["# GCS: GOOGLE_APPLICATION_CREDENTIALS pointing at a mounted key file, or workload identity"]
              : []),
        ...(o.choice("auth", ["htpasswd", "none"] as const, "htpasswd") === "none"
          ? [
              "# WARNING: no authentication: anyone who can reach the port can push and delete. Keep it on a private network or behind an authenticating proxy.",
            ]
          : []),
        ...(!o.bool("tls", true)
          ? ["# TLS is off: terminate TLS at a reverse proxy, or clients must use localhost only (Docker trusts 127.0.0.0/8 without TLS)."]
          : []),
      ];
      return out(`${notes.join("\n")}\n${yaml(c)}`, "config.yml");
    },
  }),
  "private-docker-registry-setup-generator": mk({
    kh: "កម្មវិធីបង្កើតការរៀបចំ Docker Registry ឯកជន",
    ov: [
      "Generates a ready to follow setup of a private registry: a Compose file (registry image with a pinned tag, TLS certificate and htpasswd mounted read-only, data volume, port bound as you choose) and the commands to create the password file (the password is typed at a prompt), start it, log in with --password-stdin, then tag and push a test image.",
      "បង្កើតការរៀបចំ registry ឯកជនដែលអាចធ្វើតាមបាន៖ ឯកសារ Compose (រូបភាព registry ជាមួយ tag ខ្ទាស់ វិញ្ញាបនបត្រ TLS និង htpasswd ដែល mount តែអាន volume ទិន្នន័យ ច្រកដែលចងតាមអ្នកជ្រើស) និងពាក្យបញ្ជាបង្កើតឯកសារពាក្យសម្ងាត់ (ពាក្យសម្ងាត់វាយនៅ prompt) ចាប់ផ្តើម login ដោយ --password-stdin បន្ទាប់មក tag និង push រូបភាពសាកល្បង។",
    ],
    use: ["Use it for an internal registry on a team server or a lab.", "ប្រើសម្រាប់ registry ផ្ទៃក្នុងលើម៉ាស៊ីនបម្រើក្រុម ឬមន្ទីរពិសោធន៍។"],
    lim: limit(
      "A self-hosted registry is yours to patch, back up and secure. HTTPS needs a certificate your clients trust; the self-signed route needs the CA installed on every client. TLS verification is never turned off here.",
      "registry ដែលរៀបចំដោយខ្លួនឯងជាការទទួលខុសត្រូវរបស់អ្នកក្នុងការជួសជុល បម្រុងទុក និងធានាសុវត្ថិភាព។ HTTPS ត្រូវការវិញ្ញាបនបត្រដែលអតិថិជនជឿទុកចិត្ត៖ ផ្លូវ self-signed ត្រូវការ CA ដែលបានដំឡើងលើអតិថិជននីមួយៗ។ ការផ្ទៀងផ្ទាត់ TLS មិនត្រូវបានបិទទីនេះទេ។",
      ["generated", "secrets"],
    ),
    input: false,
    sensitive: true,
    opts: [
      O.shell,
      tx("host", "registry.example.com", "Registry host name clients use.", "ឈ្មោះម៉ាស៊ីន registry ដែលអតិថិជនប្រើ។"),
      nu("port", 5000, 1, 65535, "Host port.", "ច្រកម៉ាស៊ីន។"),
      se(
        "publish",
        ["all", "loopback"],
        "all",
        "Publish on every interface or only on 127.0.0.1 (behind a reverse proxy).",
        "បោះពុម្ពលើគ្រប់ចំណុចប្រទាក់ ឬតែ 127.0.0.1 (ក្រោយ reverse proxy)។",
      ),
      tx("user", "ci", "User for the htpasswd file.", "អ្នកប្រើសម្រាប់ឯកសារ htpasswd។"),
      tx("version", "2.8.3", "registry image tag.", "tag រូបភាព registry។"),
    ],
    s: [
      { host: "registry.example.com", port: 5000, publish: "all", user: "ci", version: "2.8.3" },
      { host: "localhost", port: 5443, publish: "loopback", user: "dev", version: "2.8.3", shell: "powershell" },
    ],
    rel: [
      "docker-registry-configuration-generator",
      "docker-registry-tls-configuration-generator",
      "docker-registry-authentication-configuration-generator",
    ],
    refs: REFS,
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const h = host(o.str("host", ""));
      const port = o.int("port", 5000, 1, 65535);
      const user = (o.str("user", "ci") ?? "").trim();
      if (!NAME.test(user)) fail("badInput", { message: "user: letters, digits and _ . - only" });
      const version = (o.str("version", "2.8.3") ?? "").trim();
      if (!/^\d+(?:\.\d+){0,2}$/.test(version)) fail("badInput", { message: "version: for example 2.8.3" });
      const compose = {
        name: "registry",
        services: {
          registry: {
            image: `registry:${version}`,
            ports: [o.choice("publish", ["all", "loopback"] as const, "all") === "loopback" ? `127.0.0.1:${port}:5000` : `${port}:5000`],
            environment: {
              REGISTRY_HTTP_TLS_CERTIFICATE: "/certs/registry.crt",
              REGISTRY_HTTP_TLS_KEY: "/certs/registry.key",
              REGISTRY_AUTH: "htpasswd",
              REGISTRY_AUTH_HTPASSWD_REALM: "Registry Realm",
              REGISTRY_AUTH_HTPASSWD_PATH: "/auth/htpasswd",
              REGISTRY_STORAGE_DELETE_ENABLED: "true",
            },
            volumes: ["registry-data:/var/lib/registry", "./certs:/certs:ro", "./auth:/auth:ro"],
            restart: "unless-stopped",
            healthcheck: { test: ["CMD-SHELL", "nc -z 127.0.0.1 5000 || exit 1"], interval: "30s", timeout: "5s", retries: 3 },
          },
        },
        volumes: { "registry-data": {} },
      };
      const c = (t: string): string => comment(shell, t);
      const steps = [
        c("1) certificate and key for the host name go in ./certs/registry.crt and ./certs/registry.key (see the TLS tool)"),
        c("2) create the password file: the password is typed at the prompt, never on the command line"),
        shell === "bash"
          ? `mkdir -p auth && docker run --rm -it --entrypoint htpasswd httpd:2 -Bn ${quote(user)} > auth/htpasswd`
          : shell === "powershell"
            ? `New-Item -ItemType Directory -Force auth | Out-Null; docker run --rm -it --entrypoint htpasswd httpd:2 -Bn ${quote(user, shell)} | Out-File -Encoding ascii auth/htpasswd`
            : `mkdir auth & docker run --rm -it --entrypoint htpasswd httpd:2 -Bn ${user} > auth\\htpasswd`,
        c("3) start"),
        "docker compose up -d",
        c("4) log in (the password comes from stdin; here from a prompt-free variable you set yourself)"),
        shell === "bash"
          ? `printf '%s' "$REGISTRY_PASSWORD" | docker login ${h}:${port} --username ${quote(user)} --password-stdin`
          : shell === "powershell"
            ? `$env:REGISTRY_PASSWORD | docker login ${h}:${port} --username ${user} --password-stdin`
            : `echo %REGISTRY_PASSWORD%| docker login ${h}:${port} --username ${user} --password-stdin`,
        c("5) test push"),
        `docker tag alpine:3.20 ${h}:${port}/test/alpine:3.20`,
        `docker push ${h}:${port}/test/alpine:3.20`,
        `curl --fail --user ${user} https://${h}:${port}/v2/_catalog`,
      ];
      return out(
        `${yaml(compose).trimEnd()}\n\n# ---- steps (copy each command without the leading "# ") ----\n${steps.map((l) => `# ${l}`).join("\n")}`,
        "compose.yaml",
      );
    },
  }),
  "docker-registry-authentication-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ការផ្ទៀងផ្ទាត់ Docker Registry",
    ov: [
      "Generates the auth section of the registry config for htpasswd (with the bcrypt command to create users) or for token authentication (realm, service, issuer and root certificate bundle of your token server), and the matching environment variables. Passwords are never typed into this page.",
      "បង្កើតផ្នែក auth នៃការកំណត់ registry សម្រាប់ htpasswd (ជាមួយពាក្យបញ្ជា bcrypt ដើម្បីបង្កើតអ្នកប្រើ) ឬសម្រាប់ការផ្ទៀងផ្ទាត់ token (realm service issuer និងកញ្ចប់វិញ្ញាបនបត្រឫសនៃម៉ាស៊ីនបម្រើ token របស់អ្នក) និងអថេរបរិស្ថានដែលត្រូវគ្នា។ ពាក្យសម្ងាត់មិនត្រូវបានវាយក្នុងទំព័រនេះទេ។",
    ],
    use: ["Use it to protect a registry before exposing it beyond localhost.", "ប្រើដើម្បីការពារ registry មុនបង្ហាញវាក្រៅ localhost។"],
    lim: limit(
      "htpasswd gives one flat list of users with full access; use token authentication (or Harbor, GitLab) when you need per-repository permissions. bcrypt (-B) is the only htpasswd algorithm the registry accepts.",
      "htpasswd ផ្តល់បញ្ជីអ្នកប្រើសាមញ្ញដែលមានសិទ្ធិពេញ៖ ប្រើការផ្ទៀងផ្ទាត់ token (ឬ Harbor GitLab) ពេលអ្នកត្រូវការសិទ្ធិតាម repository។ bcrypt (-B) ជាក្បួនដោះស្រាយ htpasswd តែមួយគត់ដែល registry ទទួល។",
      ["generated", "secrets"],
    ),
    input: false,
    sensitive: true,
    opts: [
      se("type", ["htpasswd", "token"], "htpasswd", "Authentication type.", "ប្រភេទការផ្ទៀងផ្ទាត់។"),
      tx("htpasswdPath", "/auth/htpasswd", "htpasswd path in the container.", "ផ្លូវ htpasswd ក្នុង container។"),
      tx("realm", "https://auth.example.com/token", "Token server URL (token).", "URL ម៉ាស៊ីនបម្រើ token (token)។"),
      tx("service", "registry.example.com", "Service name (token).", "ឈ្មោះសេវា (token)។"),
      tx("issuer", "auth.example.com", "Token issuer (token).", "អ្នកចេញ token (token)។"),
      tx(
        "rootCertBundle",
        "/certs/token-root.crt",
        "Path to the token signing certificate bundle (token).",
        "ផ្លូវទៅកញ្ចប់វិញ្ញាបនបត្រចុះហត្ថលេខា token (token)។",
      ),
      tx("user", "ci", "User for the example command.", "អ្នកប្រើសម្រាប់ពាក្យបញ្ជាគំរូ។"),
    ],
    s: [
      { type: "htpasswd", htpasswdPath: "/auth/htpasswd", user: "ci" },
      {
        type: "token",
        realm: "https://auth.example.com/token",
        service: "registry.example.com",
        issuer: "auth.example.com",
        rootCertBundle: "/certs/token-root.crt",
      },
    ],
    rel: [
      "docker-registry-configuration-generator",
      "private-docker-registry-setup-generator",
      "docker-registry-tls-configuration-generator",
    ],
    refs: REFS,
    run: (o) => {
      const type = o.choice("type", ["htpasswd", "token"] as const, "htpasswd");
      if (type === "htpasswd") {
        const p = path(o.str("htpasswdPath", "/auth/htpasswd"), "htpasswdPath");
        const u = (o.str("user", "ci") ?? "").trim();
        if (!NAME.test(u)) fail("badInput", { message: "user: letters, digits and _ . - only" });
        return out(
          [
            yaml({ auth: { htpasswd: { realm: "Registry Realm", path: p } } }).trimEnd(),
            "",
            "# environment variable form",
            "# REGISTRY_AUTH=htpasswd",
            "# REGISTRY_AUTH_HTPASSWD_REALM=Registry Realm",
            `# REGISTRY_AUTH_HTPASSWD_PATH=${p}`,
            "",
            "# add a user (bcrypt); the password is typed at the prompt, then appended to the file",
            `# docker run --rm -it --entrypoint htpasswd httpd:2 -Bn ${u} >> auth/htpasswd`,
            "# restart the registry after changing the file",
          ].join("\n"),
          "auth.yml",
        );
      }
      const realm = (o.str("realm", "") ?? "").trim();
      if (!/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[\w./-]*)?$/.test(realm))
        fail("badInput", { message: "realm must be an https:// URL of the token server" });
      return out(
        [
          yaml({
            auth: {
              token: {
                realm,
                service: host(o.str("service", ""), "service"),
                issuer: (o.str("issuer", "") ?? "").trim() || "issuer",
                rootcertbundle: path(o.str("rootCertBundle", ""), "rootCertBundle"),
              },
            },
          }).trimEnd(),
          "",
          "# the token server (Docker Registry token auth spec) signs JWTs with a key matching the root certificate bundle",
          "# clients receive a WWW-Authenticate: Bearer realm=... challenge and fetch a token with their credentials",
        ].join("\n"),
        "auth.yml",
      );
    },
  }),
  "docker-registry-tls-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ TLS Docker Registry",
    ov: [
      "Generates the TLS part of a registry: the http.tls section (certificate, key, minimum TLS version), optional Let's Encrypt, the openssl commands for a lab certificate with a subject alternative name and a CA, and where each Docker client must put the CA (/etc/docker/certs.d/HOST:PORT/ca.crt, or the Docker Desktop certificate store). It never suggests insecure-registries as the fix.",
      "បង្កើតផ្នែក TLS នៃ registry៖ ផ្នែក http.tls (វិញ្ញាបនបត្រ សោ កំណែ TLS អប្បបរមា) Let's Encrypt ជាជម្រើស ពាក្យបញ្ជា openssl សម្រាប់វិញ្ញាបនបត្រមន្ទីរពិសោធន៍ជាមួយ subject alternative name និង CA និងកន្លែងដែលអតិថិជន Docker នីមួយៗត្រូវដាក់ CA (/etc/docker/certs.d/HOST:PORT/ca.crt ឬកន្លែងទុកវិញ្ញាបនបត្ររបស់ Docker Desktop)។ វាមិនដែលណែនាំ insecure-registries ជាដំណោះស្រាយទេ។",
    ],
    use: [
      "Use it to fix 'x509: certificate signed by unknown authority' the right way.",
      "ប្រើដើម្បីជួសជុល 'x509: certificate signed by unknown authority' តាមវិធីត្រឹមត្រូវ។",
    ],
    lim: limit(
      "A certificate for a private CA must be installed on every client and CI runner. The private key is created on your machine by openssl and is never seen by this page. Keep it readable only by the registry.",
      "វិញ្ញាបនបត្រសម្រាប់ CA ឯកជនត្រូវតែដំឡើងលើអតិថិជន និង CI runner នីមួយៗ។ សោឯកជនត្រូវបានបង្កើតលើម៉ាស៊ីនរបស់អ្នកដោយ openssl ហើយទំព័រនេះមិនដែលឃើញវាទេ។ សូមទុកវាឲ្យអានបានតែ registry។",
      ["generated", "secrets"],
    ),
    input: false,
    sensitive: true,
    opts: [
      se(
        "mode",
        ["files", "letsencrypt"],
        "files",
        "Certificate files, or automatic Let's Encrypt (needs a public host name and port 443).",
        "ឯកសារវិញ្ញាបនបត្រ ឬ Let's Encrypt ស្វ័យប្រវត្តិ (ត្រូវការឈ្មោះម៉ាស៊ីនសាធារណៈ និងច្រក 443)។",
      ),
      tx("host", "registry.example.com", "Registry host name (and optional :port).", "ឈ្មោះម៉ាស៊ីន registry (និង :port ជាជម្រើស)។"),
      tx("email", "admin@example.com", "Let's Encrypt contact e-mail.", "អ៊ីមែលទំនាក់ទំនង Let's Encrypt។"),
      nu("days", 365, 1, 825, "Validity of the lab certificate in days.", "សុពលភាពនៃវិញ្ញាបនបត្រមន្ទីរពិសោធន៍ជាថ្ងៃ។"),
    ],
    s: [
      { mode: "files", host: "registry.example.com:5000", days: 365 },
      { mode: "letsencrypt", host: "registry.example.com", email: "admin@example.com" },
    ],
    rel: [
      "docker-registry-configuration-generator",
      "private-docker-registry-setup-generator",
      "docker-registry-authentication-configuration-generator",
    ],
    refs: [...REFS, "oci-distribution-spec"],
    run: (o) => {
      const h = host(o.str("host", ""));
      const name = h.split(":")[0];
      if (o.choice("mode", ["files", "letsencrypt"] as const, "files") === "letsencrypt") {
        const email = (o.str("email", "") ?? "").trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("badInput", { message: "email is not valid" });
        return out(
          [
            yaml({
              http: {
                addr: ":443",
                host: `https://${name}`,
                letsencrypt: { cachefile: "/var/lib/registry/letsencrypt-cache", email, hosts: [name] },
              },
            }).trimEnd(),
            "",
            "# the registry must be reachable on port 443 from the internet for the ACME challenge",
            "# do not combine with http.tls.certificate",
          ].join("\n"),
          "tls.yml",
        );
      }
      const days = o.int("days", 365, 1, 825);
      const ip = /^\d+\.\d+\.\d+\.\d+$/.test(name);
      const san = ip ? `IP:${name}` : `DNS:${name}`;
      return out(
        [
          yaml({
            http: { addr: ":5000", tls: { certificate: "/certs/registry.crt", key: "/certs/registry.key", minimumtls: "tls1.2" } },
          }).trimEnd(),
          "",
          "# --- lab certificate with your own CA (a certificate from a public CA needs none of this) ---",
          "# openssl genrsa -out ca.key 4096",
          `# openssl req -x509 -new -nodes -key ca.key -sha256 -days ${days * 2} -subj "/CN=Lab Registry CA" -out ca.crt`,
          "# openssl genrsa -out registry.key 4096",
          `# openssl req -new -key registry.key -subj "/CN=${name}" -out registry.csr`,
          `# printf "subjectAltName=${san}\\nextendedKeyUsage=serverAuth" > san.ext`,
          `# openssl x509 -req -in registry.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days ${days} -sha256 -extfile san.ext -out registry.crt`,
          "# chmod 600 registry.key ca.key",
          "",
          "# --- trust the CA on every Docker client (Linux) ---",
          `# sudo mkdir -p /etc/docker/certs.d/${h}`,
          `# sudo cp ca.crt /etc/docker/certs.d/${h}/ca.crt`,
          "# no daemon restart is needed for certs.d",
          "# macOS or Windows Docker Desktop: add ca.crt to the system keychain or certificate store, then restart Docker Desktop",
          "# verify:  curl --cacert ca.crt https://" + h + "/v2/",
        ].join("\n"),
        "tls.yml",
      );
    },
  }),
  "docker-registry-storage-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ Storage Docker Registry",
    ov: [
      "Generates the storage section of the registry config for filesystem, S3 (also MinIO and other S3 compatible stores), Azure Blob or Google Cloud Storage, with the delete switch, blob descriptor cache, upload purging and an optional read-only maintenance mode used during garbage collection or backup.",
      "បង្កើតផ្នែក storage នៃការកំណត់ registry សម្រាប់ប្រព័ន្ធឯកសារ S3 (ក៏ MinIO និង storage ដែលត្រូវគ្នា S3) Azure Blob ឬ Google Cloud Storage ជាមួយកុងតាក់លុប ឃ្លាំង blob descriptor ការសម្អាតការ upload និងរបៀបថែទាំ read-only ជាជម្រើសដែលប្រើពេល garbage collection ឬបម្រុងទុក។",
    ],
    use: ["Use it to move a registry to object storage or to turn on deletion.", "ប្រើដើម្បីផ្លាស់ទី registry ទៅ object storage ឬបើកការលុប។"],
    lim: limit(
      "Backend settings follow the registry reference; check provider specific keys (S3 regionendpoint, forcepathstyle for MinIO) against your provider. Credentials are never written.",
      "ការកំណត់ backend តាមឯកសារយោង registry៖ សូមពិនិត្យកូនសោជាក់លាក់របស់អ្នកផ្តល់ (S3 regionendpoint forcepathstyle សម្រាប់ MinIO)។ ព័ត៌មានសម្គាល់មិនត្រូវបានសរសេរទេ។",
      ["generated", "secrets"],
    ),
    input: false,
    sensitive: true,
    opts: [
      se("backend", ["filesystem", "s3", "azure", "gcs"], "filesystem", "Storage backend.", "storage backend។"),
      tx("rootDirectory", "/var/lib/registry", "Root directory (filesystem).", "ថតឫស (ប្រព័ន្ធឯកសារ)។"),
      tx("bucket", "my-registry-bucket", "Bucket (S3 or GCS).", "bucket (S3 ឬ GCS)។"),
      tx("region", "us-east-1", "S3 region.", "តំបន់ S3។"),
      tx(
        "endpoint",
        "",
        "S3 compatible endpoint, for example https://minio.example.com (empty: AWS).",
        "endpoint ដែលត្រូវគ្នា S3 ឧទាហរណ៍ https://minio.example.com (ទទេ៖ AWS)។",
      ),
      bo("delete", true, "Enable manifest deletion.", "បើកការលុប manifest។"),
      bo(
        "readonly",
        false,
        "Put the registry in read-only mode (use during garbage collection or backup).",
        "ដាក់ registry ក្នុងរបៀប read-only (ប្រើពេល garbage collection ឬបម្រុងទុក)។",
      ),
      tx("container", "registry", "Azure container name.", "ឈ្មោះ container របស់ Azure។"),
    ],
    s: [
      { backend: "filesystem", delete: true, readonly: false },
      {
        backend: "s3",
        bucket: "my-registry-bucket",
        region: "eu-central-1",
        endpoint: "https://minio.example.com",
        delete: true,
        readonly: true,
      },
    ],
    rel: [
      "docker-registry-configuration-generator",
      "docker-registry-garbage-collection-command-generator",
      "docker-registry-backup-script-generator",
    ],
    refs: REFS,
    run: (o) => {
      const b = o.choice("backend", ["filesystem", "s3", "azure", "gcs"] as const, "filesystem");
      const bucket = (o.str("bucket", "") ?? "").trim();
      if ((b === "s3" || b === "gcs") && !/^[a-z0-9][a-z0-9._-]{2,62}$/.test(bucket))
        fail("badInput", { message: "bucket: 3-63 lower case letters, digits, . _ -" });
      const endpoint = (o.str("endpoint", "") ?? "").trim();
      if (endpoint && !/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(endpoint))
        fail("badInput", { message: "endpoint must be an https:// URL" });
      const region = (o.str("region", "") ?? "").trim();
      const be: Json =
        b === "filesystem"
          ? { filesystem: { rootdirectory: path(o.str("rootDirectory", ""), "rootDirectory") } }
          : b === "s3"
            ? {
                s3: {
                  bucket,
                  region,
                  ...(endpoint ? { regionendpoint: endpoint, forcepathstyle: true } : {}),
                  encrypt: true,
                  secure: true,
                  chunksize: 5242880,
                },
              }
            : b === "azure"
              ? { azure: { container: (o.str("container", "registry") ?? "").trim() } }
              : { gcs: { bucket } };
      const c = {
        storage: {
          ...be,
          delete: { enabled: o.bool("delete", true) },
          cache: { blobdescriptor: "inmemory" },
          maintenance: {
            uploadpurging: { enabled: true, age: "168h", interval: "24h", dryrun: false },
            readonly: { enabled: o.bool("readonly", false) },
          },
        },
      };
      return out(`# ${regSecretNote}\n${yaml(c)}`, "storage.yml");
    },
  }),
};
