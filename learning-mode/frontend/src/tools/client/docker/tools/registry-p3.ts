/* Docker Tools: registry server configuration, authentication, TLS, storage, maintenance, API requests and inspection of pasted registry data. (part 3 of 4) */
import { REFS } from "./registry-p1";
import { comment } from "../core/cmdgen";
import { isObj, parseJson, quote, requireText, unique } from "../core/docker-common";
import { compareSemver, semver } from "../core/imagedata";
import { fail } from "../core/errors";
import { bo, limit, mk, nu, O, se, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { SHELL, REPO, REF, NAME, nl, host, path, yaml } from "./registry-p1";

export const registryToolsPart2: Record<string, DockerTool> = {
  "docker-registry-garbage-collection-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Garbage Collection Docker Registry",
    ov: [
      "Generates the garbage collection steps for a registry container: a read-only dry run first (--dry-run lists what would be removed), the real run, optional --delete-untagged, and advice to put the registry in read-only mode first, because pushes during garbage collection can corrupt images. The real run is only added when you tick 'I understand'.",
      "បង្កើតជំហាន garbage collection សម្រាប់ container registry៖ dry run តែអានជាមុន (--dry-run រាយអ្វីដែលនឹងត្រូវលុប) ការរត់ពិត --delete-untagged ជាជម្រើស និងដំបូន្មានឲ្យដាក់ registry ក្នុងរបៀប read-only ជាមុន ព្រោះការ push ពេល garbage collection អាចធ្វើឲ្យរូបភាពខូច។ ការរត់ពិតត្រូវបានបន្ថែមតែនៅពេលអ្នកធីក 'ខ្ញុំយល់'។",
    ],
    use: ["Use it to reclaim disk space after deleting tags.", "ប្រើដើម្បីយកទំហំថាសមកវិញបន្ទាប់ពីលុប tag។"],
    lim: limit(
      "Garbage collection permanently deletes blobs that no manifest references: take a backup first and make sure nothing is pushing. It frees space only for manifests that were deleted (storage.delete.enabled must be true) or untagged with --delete-untagged.",
      "garbage collection លុបជាអចិន្ត្រៃយ៍ blob ដែលគ្មាន manifest យោង៖ បម្រុងទុកជាមុន ហើយធានាថាគ្មានអ្វីកំពុង push។ វាបង្កើតទំហំទំនេរសម្រាប់តែ manifest ដែលបានលុប (storage.delete.enabled ត្រូវតែ true) ឬគ្មាន tag ជាមួយ --delete-untagged។",
      ["generated"],
    ),
    input: false,
    opts: [
      O.shell,
      O.confirm,
      tx("container", "registry", "Registry container name.", "ឈ្មោះ container registry។"),
      tx("config", "/etc/docker/registry/config.yml", "Config path inside the container.", "ផ្លូវការកំណត់ក្នុង container។"),
      bo("deleteUntagged", false, "Also remove manifests that have no tag.", "លុប manifest ដែលគ្មាន tag ផងដែរ។"),
    ],
    s: [
      { container: "registry", config: "/etc/docker/registry/config.yml", deleteUntagged: false, confirm: false },
      { container: "registry", config: "/etc/docker/registry/config.yml", deleteUntagged: true, confirm: true, shell: "powershell" },
    ],
    rel: [
      "docker-registry-storage-configuration-generator",
      "docker-registry-backup-script-generator",
      "docker-registry-image-retention-policy-generator",
    ],
    refs: [...REFS, "prune"],
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const ct = (o.str("container", "") ?? "").trim();
      if (!NAME.test(ct)) fail("badInput", { message: "container: letters, digits and _ . - only" });
      const cfg = path(o.str("config", ""), "config");
      const du = o.bool("deleteUntagged", false) ? ["--delete-untagged"] : [];
      const gc = (extra: string[]): string =>
        ["docker", "exec", ct, "bin/registry", "garbage-collect", ...extra, cfg].map((w) => quote(w, shell)).join(" ");
      const c = (t: string): string => comment(shell, t);
      const L = [
        c("WARNING: garbage collection deletes blobs permanently. Back up first (see the backup script tool)."),
        c("1) set storage.maintenance.readonly.enabled: true in config.yml and restart, so nothing is pushed during the run"),
        c("2) read-only preview: lists the blobs that WOULD be deleted, changes nothing"),
        gc(["--dry-run", ...du]),
      ];
      if (o.bool("confirm", false))
        L.push(c("3) the real run (you ticked 'I understand')"), gc(du), c("4) set readonly back to false and restart the registry"));
      else L.push(c("3) the real run is not included: tick 'I understand' after you reviewed the dry run output"));
      return out(L.join(nl(shell)), `registry-gc.${shell === "bash" ? "sh" : shell === "powershell" ? "ps1" : "cmd"}`);
    },
  }),
  "docker-registry-backup-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបបម្រុងទុក Docker Registry",
    ov: [
      "Generates a backup script for a registry: an optional stop for a consistent copy, a tar of the data volume or folder made through a read-only helper container, a checksum, retention of the newest N archives, and a restart. Configuration and the htpasswd file are saved too. Bash and PowerShell.",
      "បង្កើតស្គ្រីបបម្រុងទុកសម្រាប់ registry៖ ការបញ្ឈប់ជាជម្រើសដើម្បីចម្លងស្របគ្នា tar នៃ volume ឬថតទិន្នន័យតាមរយៈ container ជំនួយ read-only checksum ការរក្សាបណ្ណសារថ្មីបំផុត N និងការចាប់ផ្តើមឡើងវិញ។ ការកំណត់ និងឯកសារ htpasswd ក៏ត្រូវបានរក្សាទុកដែរ។ Bash និង PowerShell។",
    ],
    use: ["Use it from cron or a scheduled task, and copy the archive off the host.", "ប្រើពី cron ឬកិច្ចការតាមកាលវិភាគ ហើយចម្លងបណ្ណសារចេញពីម៉ាស៊ីន។"],
    lim: limit(
      "Stopping the registry gives a consistent copy but means a short downtime; with object storage (S3, GCS) back up the bucket with the provider's tools instead. An untested backup is not a backup: rehearse the restore.",
      "ការបញ្ឈប់ registry ផ្តល់ច្បាប់ចម្លងស្របគ្នា ប៉ុន្តែមានពេលឈប់ខ្លី៖ ជាមួយ object storage (S3 GCS) បម្រុងទុក bucket ដោយឧបករណ៍របស់អ្នកផ្តល់។ ការបម្រុងទុកដែលមិនបានសាកល្បងមិនមែនជាការបម្រុងទុកទេ៖ ហ្វឹកហាត់ការស្ដារ។",
      ["generated"],
    ),
    input: false,
    opts: [
      se("shell", ["bash", "powershell"], "bash", "Script language.", "ភាសាស្គ្រីប។"),
      tx("container", "registry", "Registry container name.", "ឈ្មោះ container registry។"),
      tx("volume", "registry-data", "Data volume name.", "ឈ្មោះ volume ទិន្នន័យ។"),
      tx("backupDir", "./backups", "Folder for the archives.", "ថតសម្រាប់បណ្ណសារ។"),
      bo("stop", true, "Stop the registry during the copy.", "បញ្ឈប់ registry ពេលចម្លង។"),
      nu("keep", 7, 1, 365, "Archives to keep.", "បណ្ណសារដែលត្រូវរក្សា។"),
    ],
    s: [
      { shell: "bash", container: "registry", volume: "registry-data", backupDir: "./backups", stop: true, keep: 7 },
      { shell: "powershell", container: "registry", volume: "registry-data", backupDir: "C:\\backups\\registry", stop: false, keep: 14 },
    ],
    rel: [
      "docker-registry-restore-script-generator",
      "docker-registry-garbage-collection-command-generator",
      "docker-container-backup-command-generator",
    ],
    refs: ["volumes", ...REFS],
    run: (o) => {
      const ps = o.choice("shell", ["bash", "powershell"] as const, "bash") === "powershell";
      const ct = (o.str("container", "") ?? "").trim(),
        vol = (o.str("volume", "") ?? "").trim();
      if (!NAME.test(ct) || !NAME.test(vol)) fail("badInput", { message: "container and volume: letters, digits and _ . - only" });
      const dir = path(o.str("backupDir", ""), "backupDir");
      const keep = o.int("keep", 7, 1, 365);
      const stop = o.bool("stop", true);
      if (!ps)
        return out(
          [
            "#!/usr/bin/env bash",
            "set -euo pipefail",
            `dir=${quote(dir)}`,
            "stamp=$(date +%Y%m%d-%H%M%S)",
            'mkdir -p "$dir"',
            ...(stop ? [`docker stop ${ct}`, `trap 'docker start ${ct}' EXIT`] : []),
            `docker run --rm -v ${vol}:/data:ro -v "$(cd "$dir" && pwd)":/backup alpine tar czf "/backup/registry-$stamp.tar.gz" -C /data .`,
            'sha256sum "$dir/registry-$stamp.tar.gz" > "$dir/registry-$stamp.tar.gz.sha256"',
            "# keep the newest " + keep,
            `ls -1t "$dir"/registry-*.tar.gz | tail -n +${keep + 1} | while read -r f; do rm -- "$f" "$f.sha256"; done`,
            'echo "backup written to $dir/registry-$stamp.tar.gz"',
            "# also copy config.yml and the htpasswd file, and store everything off this host",
          ].join("\n"),
          "registry-backup.sh",
        );
      return out(
        [
          "$ErrorActionPreference = 'Stop'",
          `$dir = '${dir}'`,
          "$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'",
          "New-Item -ItemType Directory -Force $dir | Out-Null",
          `$abs = (Resolve-Path $dir).Path`,
          ...(stop ? [`docker stop ${ct}`, "try {"] : []),
          `docker run --rm -v ${vol}:/data:ro -v "$($abs):/backup" alpine tar czf "/backup/registry-$stamp.tar.gz" -C /data .`,
          ...(stop ? ["} finally {", `  docker start ${ct}`, "}"] : []),
          'Get-FileHash "$abs\\registry-$stamp.tar.gz" -Algorithm SHA256 | ForEach-Object { "$($_.Hash)  registry-$stamp.tar.gz" } | Set-Content "$abs\\registry-$stamp.tar.gz.sha256"',
          `Get-ChildItem $abs -Filter 'registry-*.tar.gz' | Sort-Object LastWriteTime -Descending | Select-Object -Skip ${keep} | ForEach-Object { Remove-Item $_.FullName; Remove-Item "$($_.FullName).sha256" -ErrorAction SilentlyContinue }`,
        ].join("\n"),
        "registry-backup.ps1",
      );
    },
  }),
  "docker-registry-restore-script-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបស្ដារ Docker Registry",
    ov: [
      "Generates a restore script: verify the checksum, list the archive (read-only), stop the registry, extract into a volume, and start it again, with a test pull. By default it extracts into a new volume name so the current data is never overwritten; restoring over the live volume needs 'I understand'.",
      "បង្កើតស្គ្រីបស្ដារ៖ ផ្ទៀងផ្ទាត់ checksum រាយបណ្ណសារ (តែអាន) បញ្ឈប់ registry ពន្លាចូល volume ហើយចាប់ផ្តើមវាម្តងទៀត ជាមួយការ pull សាកល្បង។ តាមលំនាំដើមវាពន្លាចូលឈ្មោះ volume ថ្មី ដូច្នេះទិន្នន័យបច្ចុប្បន្នមិនដែលត្រូវសរសេរជាន់ទេ៖ ការស្ដារលើ volume ដែលកំពុងប្រើត្រូវការ 'ខ្ញុំយល់'។",
    ],
    use: ["Use it for disaster recovery or to rehearse a restore on another host.", "ប្រើសម្រាប់ការស្ដារក្រោយមហន្តរាយ ឬហ្វឹកហាត់ការស្ដារលើម៉ាស៊ីនផ្សេង។"],
    lim: limit(
      "The script does not check that the archive came from your registry or that the version matches. Verify the checksum you stored when the backup was made.",
      "ស្គ្រីបមិនពិនិត្យថាបណ្ណសារមកពី registry របស់អ្នក ឬកំណែត្រូវគ្នាទេ។ ផ្ទៀងផ្ទាត់ checksum ដែលអ្នកបានរក្សាទុកពេលបម្រុងទុក។",
      ["generated"],
    ),
    input: false,
    opts: [
      se("shell", ["bash", "powershell"], "bash", "Script language.", "ភាសាស្គ្រីប។"),
      O.confirm,
      tx("archive", "registry-20250101-000000.tar.gz", "Archive file name.", "ឈ្មោះឯកសារបណ្ណសារ។"),
      tx("container", "registry", "Registry container name.", "ឈ្មោះ container registry។"),
      tx("volume", "registry-data", "Live data volume name.", "ឈ្មោះ volume ទិន្នន័យដែលកំពុងប្រើ។"),
      tx("host", "localhost:5000", "Registry host:port for the test.", "host:port របស់ registry សម្រាប់ការសាកល្បង។"),
    ],
    s: [
      {
        shell: "bash",
        archive: "registry-20250101-000000.tar.gz",
        container: "registry",
        volume: "registry-data",
        host: "localhost:5000",
        confirm: false,
      },
      {
        shell: "powershell",
        archive: "registry-20250101-000000.tar.gz",
        container: "registry",
        volume: "registry-data",
        host: "localhost:5000",
        confirm: true,
      },
    ],
    rel: [
      "docker-registry-backup-script-generator",
      "docker-container-restore-command-generator",
      "docker-registry-garbage-collection-command-generator",
    ],
    refs: ["volumes", ...REFS],
    run: (o) => {
      const ps = o.choice("shell", ["bash", "powershell"] as const, "bash") === "powershell";
      const a = (o.str("archive", "") ?? "").trim();
      if (!/^[A-Za-z0-9_.-]+\.tar\.gz$/.test(a)) fail("badInput", { message: "archive: a .tar.gz file name (letters, digits, _ . -)" });
      const ct = (o.str("container", "") ?? "").trim(),
        vol = (o.str("volume", "") ?? "").trim();
      if (!NAME.test(ct) || !NAME.test(vol)) fail("badInput", { message: "container and volume: letters, digits and _ . - only" });
      const h = host(o.str("host", ""));
      const live = o.bool("confirm", false);
      const target = live ? vol : `${vol}-restored`;
      const c = ps ? "#" : "#";
      const L = ps
        ? [
            `$ErrorActionPreference = 'Stop'`,
            `${c} 1) checksum`,
            `$expected = (Get-Content '${a}.sha256').Split(' ')[0]`,
            `if ((Get-FileHash '${a}' -Algorithm SHA256).Hash -ne $expected.ToUpper()) { throw 'checksum mismatch' }`,
            `${c} 2) read-only: list the archive`,
            `docker run --rm -v "\${PWD}:/backup:ro" alpine tar tzf /backup/${a}`,
            `${c} 3) stop`,
            `docker stop ${ct}`,
            `${c} 4) extract into ${live ? "the LIVE volume (existing files with the same name are overwritten)" : "a NEW volume; the live data is untouched"}`,
            `docker volume create ${target}`,
            `docker run --rm -v ${target}:/data -v "\${PWD}:/backup:ro" alpine tar xzf /backup/${a} -C /data`,
          ]
        : [
            "#!/usr/bin/env bash",
            "set -euo pipefail",
            `${c} 1) checksum`,
            `sha256sum --check ${quote(a + ".sha256")}`,
            `${c} 2) read-only: list the archive`,
            `docker run --rm -v "$(pwd)":/backup:ro alpine tar tzf /backup/${a}`,
            `${c} 3) stop`,
            `docker stop ${ct}`,
            `${c} 4) extract into ${live ? "the LIVE volume (existing files with the same name are overwritten)" : "a NEW volume; the live data is untouched"}`,
            `docker volume create ${target}`,
            `docker run --rm -v ${target}:/data -v "$(pwd)":/backup:ro alpine tar xzf /backup/${a} -C /data`,
          ];
      L.push(
        live ? `${c} 5) start` : `${c} 5) point the registry at the new volume (edit the volume name in your compose file), then start`,
        live ? `docker start ${ct}` : "docker compose up -d",
        `${c} 6) test`,
        `curl --fail https://${h}/v2/_catalog`,
      );
      return out(L.join("\n"), ps ? "registry-restore.ps1" : "registry-restore.sh");
    },
  }),
  "docker-registry-mirror-generator": mk({
    kh: "កម្មវិធីបង្កើត Mirror Docker Registry",
    ov: [
      "Generates a pull-through cache (mirror) of Docker Hub: the registry config with proxy.remoteurl, an optional Docker Hub account read from environment variables (never typed here), a Compose file, and the daemon.json registry-mirrors entry for clients. Mirrors only cache Docker Hub; other registries need their own cache.",
      "បង្កើត pull-through cache (mirror) នៃ Docker Hub៖ ការកំណត់ registry ជាមួយ proxy.remoteurl គណនី Docker Hub ជាជម្រើសដែលអានពីអថេរបរិស្ថាន (មិនវាយទីនេះទេ) ឯកសារ Compose និងធាតុ registry-mirrors ក្នុង daemon.json សម្រាប់អតិថិជន។ Mirror cache តែ Docker Hub ប៉ុណ្ណោះ៖ registry ផ្សេងត្រូវការ cache ផ្ទាល់ខ្លួន។",
    ],
    use: [
      "Use it to cut Docker Hub rate limit problems and speed up CI pulls.",
      "ប្រើដើម្បីកាត់បន្ថយបញ្ហាដែនកំណត់អត្រារបស់ Docker Hub និងបង្កើនល្បឿន pull របស់ CI។",
    ],
    lim: limit(
      "A registry cannot be a pull-through cache and also accept pushes. Clients use the mirror only for Docker Hub images that have no registry prefix. Mirror over plain HTTP is not recommended: use TLS.",
      "registry មិនអាចជា pull-through cache ហើយទទួល push ក្នុងពេលតែមួយបានទេ។ អតិថិជនប្រើ mirror សម្រាប់តែរូបភាព Docker Hub ដែលគ្មាន prefix registry។ Mirror តាម HTTP ធម្មតាមិនត្រូវបានណែនាំទេ៖ ប្រើ TLS។",
      ["generated", "secrets"],
    ),
    input: false,
    sensitive: true,
    opts: [
      tx("host", "mirror.example.com", "Mirror host name.", "ឈ្មោះម៉ាស៊ីន mirror។"),
      nu("port", 5000, 1, 65535, "Port.", "ច្រក។"),
      bo(
        "account",
        false,
        "Authenticate to Docker Hub (higher rate limit): REGISTRY_PROXY_USERNAME and REGISTRY_PROXY_PASSWORD come from your environment.",
        "ផ្ទៀងផ្ទាត់ទៅ Docker Hub (ដែនកំណត់អត្រាខ្ពស់ជាង)៖ REGISTRY_PROXY_USERNAME និង REGISTRY_PROXY_PASSWORD មកពីបរិស្ថានរបស់អ្នក។",
      ),
      bo("tls", true, "Mirror serves HTTPS.", "mirror ផ្តល់ HTTPS។"),
    ],
    s: [
      { host: "mirror.example.com", port: 5000, account: false, tls: true },
      { host: "10.0.0.5", port: 5001, account: true, tls: false },
    ],
    rel: [
      "docker-registry-configuration-generator",
      "docker-registry-tls-configuration-generator",
      "private-docker-registry-setup-generator",
    ],
    refs: ["docker-hub", "oci-distribution-spec", "engine-security"],
    run: (o) => {
      const h = host(o.str("host", ""));
      const port = o.int("port", 5000, 1, 65535);
      const tls = o.bool("tls", true);
      const cfg = {
        version: "0.1",
        storage: { filesystem: { rootdirectory: "/var/lib/registry" }, delete: { enabled: true } },
        http: { addr: ":5000", ...(tls ? { tls: { certificate: "/certs/registry.crt", key: "/certs/registry.key" } } : {}) },
        proxy: {
          remoteurl: "https://registry-1.docker.io",
          ...(o.bool("account", false)
            ? { username: "set with REGISTRY_PROXY_USERNAME", password: "set with REGISTRY_PROXY_PASSWORD" }
            : {}),
        },
      };
      const lines = [
        yaml(cfg)
          .trimEnd()
          .split("\n")
          .filter((l) => !/^\s*(username|password):/.test(l))
          .join("\n"),
        "",
        o.bool("account", false)
          ? "# environment of the registry container: REGISTRY_PROXY_USERNAME and REGISTRY_PROXY_PASSWORD (a Docker Hub access token, read-only scope), taken from your secret store"
          : "# anonymous mode: the anonymous Docker Hub rate limit applies to the mirror's IP address",
        "",
        "# /etc/docker/daemon.json on every client (then restart the Docker daemon)",
        `# { "registry-mirrors": ["${tls ? "https" : "http"}://${h}:${port}"] }`,
        ...(tls
          ? []
          : ["# WARNING: an http mirror also needs insecure-registries on each client, which turns off TLS checks for it: prefer HTTPS."]),
        "# verify:  docker info | grep -A1 'Registry Mirrors'",
      ];
      return out(lines.join("\n"), "mirror-config.yml");
    },
  }),
  "docker-registry-api-request-generator": mk({
    kh: "កម្មវិធីបង្កើតសំណើ API Docker Registry",
    ov: [
      "Builds curl commands for the Registry HTTP API v2: version check, catalog, tag list, manifest (with the right Accept headers, or only the digest header with HEAD), blob existence and manifest deletion (by digest, with a HEAD preview first). Basic or bearer authentication is read from your environment; TLS verification stays on.",
      "សាងសង់ពាក្យបញ្ជា curl សម្រាប់ Registry HTTP API v2៖ ពិនិត្យកំណែ កាតាឡុក បញ្ជី tag manifest (ជាមួយ Accept header ត្រឹមត្រូវ ឬតែ header digest ជាមួយ HEAD) ភាពមាននៃ blob និងការលុប manifest (តាម digest ជាមួយការមើលជាមុនដោយ HEAD)។ ការផ្ទៀងផ្ទាត់ basic ឬ bearer ត្រូវបានអានពីបរិស្ថានរបស់អ្នក៖ ការផ្ទៀងផ្ទាត់ TLS នៅបើក។",
    ],
    use: [
      "Use it to script against a registry or to debug what a registry returns.",
      "ប្រើដើម្បីសរសេរស្គ្រីបលើ registry ឬ debug អ្វីដែល registry ត្រឡប់មក។",
    ],
    lim: limit(
      "Deleting needs storage.delete.enabled on the registry and deletes by digest, so every tag that points to that manifest disappears; run the HEAD preview first. Tokens and passwords are never typed here: they come from environment variables.",
      "ការលុបត្រូវការ storage.delete.enabled លើ registry ហើយលុបតាម digest ដូច្នេះគ្រប់ tag ដែលចង្អុលទៅ manifest នោះបាត់ទាំងអស់៖ រត់ការមើលជាមុនដោយ HEAD ជាមុន។ token និងពាក្យសម្ងាត់មិនត្រូវបានវាយទីនេះទេ៖ ពួកវាមកពីអថេរបរិស្ថាន។",
      ["generated", "secrets"],
    ),
    input: false,
    sensitive: true,
    opts: [
      O.shell,
      O.confirm,
      se(
        "operation",
        ["version", "catalog", "tags", "manifest", "manifest-digest", "blob-exists", "delete-manifest"],
        "tags",
        "Request.",
        "សំណើ។",
      ),
      tx("registry", "registry.example.com:5000", "Registry host (and port).", "ម៉ាស៊ីន registry (និងច្រក)។"),
      tx("repository", "team/app", "Repository.", "repository។"),
      tx("reference", "1.0.0", "Tag or digest (manifest) or digest (blob, delete).", "tag ឬ digest (manifest) ឬ digest (blob លុប)។"),
      se(
        "auth",
        ["none", "basic", "bearer"],
        "basic",
        "Authentication: basic reads REGISTRY_USER and REGISTRY_PASSWORD; bearer reads REGISTRY_TOKEN.",
        "ការផ្ទៀងផ្ទាត់៖ basic អាន REGISTRY_USER និង REGISTRY_PASSWORD៖ bearer អាន REGISTRY_TOKEN។",
      ),
      nu("n", 100, 1, 10000, "Page size for catalog and tags.", "ទំហំទំព័រសម្រាប់កាតាឡុក និង tag។"),
    ],
    s: [
      { operation: "tags", registry: "registry.example.com:5000", repository: "team/app", auth: "basic", n: 100 },
      {
        operation: "delete-manifest",
        registry: "registry.example.com:5000",
        repository: "team/app",
        reference: "sha256:" + "a".repeat(64),
        auth: "bearer",
        confirm: false,
        shell: "powershell",
      },
    ],
    rel: ["docker-registry-image-tag-viewer", "docker-registry-manifest-inspector", "docker-registry-garbage-collection-command-generator"],
    refs: ["oci-distribution-spec", ...REFS],
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const op = o.choice(
        "operation",
        ["version", "catalog", "tags", "manifest", "manifest-digest", "blob-exists", "delete-manifest"] as const,
        "tags",
      );
      const h = host(o.str("registry", ""), "registry");
      const repo = (o.str("repository", "") ?? "").trim();
      if (!["version", "catalog"].includes(op) && !REPO.test(repo))
        fail("badInput", { message: "repository: lower case path such as team/app" });
      const ref = (o.str("reference", "") ?? "").trim();
      if (["manifest", "manifest-digest", "blob-exists", "delete-manifest"].includes(op) && !REF.test(ref))
        fail("badInput", { message: "reference: a tag or a sha256 digest" });
      if (["blob-exists", "delete-manifest"].includes(op) && !/^sha256:[0-9a-f]{64}$/.test(ref))
        fail("badInput", { message: "this request needs a full sha256 digest" });
      const auth = o.choice("auth", ["none", "basic", "bearer"] as const, "basic");
      const v = (n: string): string => (shell === "bash" ? `"$${n}"` : shell === "powershell" ? `"$env:${n}"` : `"%${n}%"`);
      const a =
        auth === "basic"
          ? ["--user", `${v("REGISTRY_USER").slice(0, -1)}:${v("REGISTRY_PASSWORD").slice(1)}`]
          : auth === "bearer"
            ? ["--header", `Authorization: Bearer ${v("REGISTRY_TOKEN").slice(1, -1)}`]
            : [];
      const accept =
        "application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json";
      const n = o.int("n", 100, 1, 10000);
      const urlOf = {
        version: `https://${h}/v2/`,
        catalog: `https://${h}/v2/_catalog?n=${n}`,
        tags: `https://${h}/v2/${repo}/tags/list?n=${n}`,
        manifest: `https://${h}/v2/${repo}/manifests/${ref}`,
        "manifest-digest": `https://${h}/v2/${repo}/manifests/${ref}`,
        "blob-exists": `https://${h}/v2/${repo}/blobs/${ref}`,
        "delete-manifest": `https://${h}/v2/${repo}/manifests/${ref}`,
      }[op];
      const q = (w: string): string => (/["$]/.test(w) ? w : quote(w, shell));
      const curl = (extra: string[]): string =>
        ["curl", "--fail", "--silent", "--show-error", ...a.map(q), ...extra, `"${urlOf}"`].join(" ");
      const cm = (t: string): string => comment(shell, t);
      const L: string[] = [];
      const hdr = ["--header", `"Accept: ${accept}"`];
      if (op === "manifest") L.push(curl(hdr));
      else if (op === "manifest-digest") L.push(cm("the digest is in the Docker-Content-Digest response header"), curl(["--head", ...hdr]));
      else if (op === "blob-exists") L.push(curl(["--head"]));
      else if (op === "delete-manifest") {
        L.push(
          cm("WARNING: deletes the manifest and every tag pointing to it. Needs storage.delete.enabled: true."),
          cm("1) preview (read-only): does the manifest exist, and what is its digest?"),
          curl(["--head", ...hdr]),
        );
        if (o.bool("confirm", false))
          L.push(
            cm("2) delete (you ticked 'I understand')"),
            curl(["--request", "DELETE"]),
            cm("3) reclaim disk space with garbage collection"),
          );
        else L.push(cm("2) the DELETE request is not included: tick 'I understand' after the preview"));
      } else L.push(curl([]));
      return out(L.join(nl(shell)), "registry-request.txt");
    },
  }),
  "docker-registry-image-tag-viewer": mk({
    kh: "កម្មវិធីមើល Tag រូបភាព Docker Registry",
    ov: [
      "Reads the JSON of GET /v2/NAME/tags/list (or a plain list of tags) and groups the tags: semantic versions sorted newest first, floating tags (latest, stable, major.minor), pre-releases, commit hash tags, date tags and the rest, with the highest version and tags that look like the same release.",
      "អាន JSON នៃ GET /v2/NAME/tags/list (ឬបញ្ជី tag ធម្មតា) ហើយដាក់ tag ជាក្រុម៖ កំណែ semantic តម្រៀបថ្មីបំផុតមុន tag អណ្តែត (latest stable major.minor) pre-release tag hash commit tag កាលបរិច្ឆេទ និងដែលនៅសល់ ជាមួយកំណែខ្ពស់បំផុត និង tag ដែលមើលទៅដូចចេញផ្សាយដូចគ្នា។",
    ],
    use: ["Use it to decide which tags to keep, pin or delete.", "ប្រើដើម្បីសម្រេចថា tag ណាត្រូវរក្សា ខ្ទាស់ ឬលុប។"],
    lim: limit(
      "Only the pasted list is analysed: the tool cannot know which tag is newest by push time, or which images are in use.",
      "មានតែបញ្ជីដែលបានបិទភ្ជាប់ត្រូវបានវិភាគ៖ ឧបករណ៍មិនអាចដឹងថា tag ណាថ្មីបំផុតតាមពេល push ឬរូបភាពណាកំពុងប្រើទេ។",
      ["pasted"],
    ),
    s: [
      {
        input: JSON.stringify({
          name: "team/app",
          tags: ["latest", "1.0.0", "1.1.0", "1.1", "1", "2.0.0-rc.1", "sha-9fceb02", "20250101", "main", "feature-login"],
        }),
      },
      { input: "1.0\n1.2.3\nv1.2.4\nlatest\nedge" },
    ],
    rel: ["docker-image-tag-validator", "docker-registry-image-retention-policy-generator", "docker-registry-api-request-generator"],
    refs: ["oci-distribution-spec", "docker-hub"],
    run: (_o, t) => {
      const txt = requireText(t, "tag list");
      let tags: string[];
      let name = "";
      if (txt.trimStart().startsWith("{")) {
        const j = parseJson(txt, "tag list");
        if (!isObj(j) || !Array.isArray(j.tags)) fail("badInput", { message: 'expected {"name": ..., "tags": [...]}' });
        tags = (j.tags as unknown[]).filter((x): x is string => typeof x === "string");
        name = typeof j.name === "string" ? j.name : "";
      } else tags = txt.split(/[\s,]+/).filter(Boolean);
      tags = unique(tags);
      if (tags.length > 100000) fail("tooManyItems", { max: 100000 });
      const ver = tags.filter((x) => semver(x) && !semver(x)!.pre).sort((a, b) => -(compareSemver(a, b) ?? 0));
      const pre = tags.filter((x) => semver(x)?.pre);
      const partial = tags.filter((x) => /^v?\d+(?:\.\d+)?$/.test(x));
      const floating = tags.filter((x) =>
        ["latest", "stable", "main", "master", "edge", "nightly", "dev", "develop", "canary"].includes(x),
      );
      const sha = tags.filter((x) => /^(?:sha-)?[0-9a-f]{7,40}$/.test(x) && !/^\d+$/.test(x));
      const date = tags.filter((x) => /^(?:\d{8}|\d{4}-\d{2}-\d{2})(?:[-.]\d+)?$/.test(x));
      const used = new Set([...ver, ...pre, ...partial, ...floating, ...sha, ...date]);
      return {
        name: name || undefined,
        total: tags.length,
        highestVersion: ver[0] ?? null,
        versions: ver,
        preReleases: pre,
        majorMinorTags: partial,
        floatingTags: floating,
        commitTags: sha,
        dateTags: date,
        other: tags.filter((x) => !used.has(x)),
        advice: [
          ...(floating.includes("latest") ? ["latest is mutable: deploy by version or digest"] : []),
          ...(ver.length > 1 && partial.length === 0 ? ["no major.minor floating tags: consider publishing 1.1 and 1 tags"] : []),
        ],
      };
    },
  }),
};
