/* Docker Tools: Compose analysis and transformation tools (Compose Specification). Static only: nothing is started and no daemon is contacted. (part 2 of 3) */
import { composeGenerators } from "./compose-gen";
import { counts } from "./compose-p1";
import { parseYaml, stringifyYaml } from "../../yaml/core";
import { checkText, isObj, str, type Json } from "../core/docker-common";
import {
  dependencyGraph,
  dependenciesOf,
  envEntries,
  findCycles,
  lintCompose,
  mergeCompose,
  orderCompose,
  parsePort,
  section,
  servicesOf,
  startOrder,
  stringifyCompose,
} from "../core/compose";
import { fail } from "../core/errors";
import { bo, limit, mk, nu, se, ta, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { REFS, SAMPLE, SAMPLE2, LIM_STATIC, parse, row, SEV, minSev, other, SYN, deepDiff, maskDeep } from "./compose-p1";

export const composeToolsPart1: Record<string, DockerTool> = {
  ...composeGenerators,
  "docker-compose-editor": mk({
    kh: "កម្មវិធីកែសម្រួល Docker Compose",
    ov: [
      "Applies one structured edit to a Compose file: set an image, add or remove an environment variable, port, volume, label or profile, set a restart policy or command, rename a service (updating depends_on and links) or remove a service.",
      "អនុវត្តការកែសម្រួលតាមរចនាសម្ព័ន្ធមួយលើឯកសារ Compose៖ កំណត់រូបភាព បន្ថែម ឬលុបអថេរបរិស្ថាន ច្រក volume label ឬ profile កំណត់គោលនយោបាយចាប់ផ្តើមឡើងវិញ ឬពាក្យបញ្ជា ប្តូរឈ្មោះសេវា (ធ្វើបច្ចុប្បន្នភាព depends_on និង links) ឬលុបសេវា។",
    ],
    use: [
      "Use it for quick, repeatable edits in scripts or reviews without opening an editor.",
      "ប្រើសម្រាប់ការកែសម្រួលរហ័ស និងអាចធ្វើឡើងវិញក្នុងស្គ្រីប ឬការត្រួតពិនិត្យ ដោយមិនបើកកម្មវិធីកែសម្រួល។",
    ],
    lim: limit(
      "The file is re-written from its parsed data: YAML comments are not kept and anchors are expanded. Edit the original by hand if comments matter.",
      "ឯកសារត្រូវបានសរសេរឡើងវិញពីទិន្នន័យដែលបានញែក៖ មតិយោបល់ YAML មិនត្រូវបានរក្សាទេ ហើយ anchor ត្រូវបានពង្រីក។ កែឯកសារដើមដោយដៃបើមតិយោបល់សំខាន់។",
      ["static"],
    ),
    opts: [
      se(
        "operation",
        [
          "setImage",
          "addEnv",
          "removeEnv",
          "addPort",
          "removePort",
          "addVolume",
          "addLabel",
          "addProfile",
          "setRestart",
          "setCommand",
          "renameService",
          "removeService",
        ],
        "setImage",
        "The edit to make.",
        "ការកែសម្រួលដែលត្រូវធ្វើ។",
      ),
      tx("service", "web", "Service to edit.", "សេវាដែលត្រូវកែ។"),
      tx(
        "value",
        "",
        "Value: image, KEY=value, port mapping, volume, label, profile, policy, command or the new name.",
        "តម្លៃ៖ រូបភាព KEY=value ការផ្គូផ្គងច្រក volume label profile គោលនយោបាយ ពាក្យបញ្ជា ឬឈ្មោះថ្មី។",
      ),
    ],
    s: [
      { input: SAMPLE, operation: "setImage", service: "web", value: "nginx:1.27-alpine" },
      { input: SAMPLE, operation: "renameService", service: "db", value: "postgres" },
    ],
    rel: ["docker-compose-formatter", "docker-compose-linter", "docker-compose-merger"],
    refs: REFS,
    run: (o, text) => {
      const c = parse(text);
      const svcs = servicesOf(c);
      const name = (o.str("service", "web") ?? "web").trim();
      const op = o.str("operation", "setImage") ?? "setImage";
      const value = (o.str("value", "") ?? "").trim();
      if (!Object.hasOwn(svcs, name)) fail("badInput", { message: `service ${name} not found` });
      if (value === "" && op !== "removeService") fail("badInput", { message: "a value is required" });
      const s = svcs[name] as Json;
      const list = (k: string): unknown[] => (Array.isArray(s[k]) ? (s[k] as unknown[]) : ((s[k] = []) as unknown[]));
      if (op === "setImage") s.image = value;
      else if (op === "addEnv" || op === "removeEnv") {
        const env: Json = Object.fromEntries(envEntries(s).map((e) => [e.key, e.value ?? null]));
        const [k, v] = [value.split("=")[0], value.includes("=") ? value.slice(value.indexOf("=") + 1) : null];
        if (op === "addEnv") env[k] = v;
        else delete env[k];
        s.environment = env;
      } else if (op === "addPort") list("ports").push(value);
      else if (op === "removePort") s.ports = list("ports").filter((p) => str(p) !== value && parsePort(p)?.published !== value);
      else if (op === "addVolume") list("volumes").push(value);
      else if (op === "addLabel") {
        const l: Json = Array.isArray(s.labels)
          ? Object.fromEntries(s.labels.map((x) => [str(x).split("=")[0], str(x).split("=").slice(1).join("=")]))
          : isObj(s.labels)
            ? s.labels
            : {};
        l[value.split("=")[0]] = value.includes("=") ? value.slice(value.indexOf("=") + 1) : "";
        s.labels = l;
      } else if (op === "addProfile") list("profiles").push(value);
      else if (op === "setRestart") s.restart = value;
      else if (op === "setCommand") s.command = value.match(/"[^"]*"|'[^']*'|\S+/g)?.map((w) => w.replace(/^(["'])(.*)\1$/, "$2")) ?? [];
      else if (op === "removeService") {
        delete (c.services as Json)[name];
        for (const other of Object.values(servicesOf(c))) {
          if (Array.isArray(other.depends_on)) other.depends_on = other.depends_on.filter((d) => d !== name);
          else if (isObj(other.depends_on)) delete other.depends_on[name];
        }
      } else if (op === "renameService") {
        if (Object.hasOwn(svcs, value)) fail("badInput", { message: `service ${value} already exists` });
        c.services = Object.fromEntries(Object.entries(c.services as Json).map(([k, v]) => [k === name ? value : k, v]));
        for (const other of Object.values(servicesOf(c))) {
          if (Array.isArray(other.depends_on)) other.depends_on = other.depends_on.map((d) => (d === name ? value : d));
          else if (isObj(other.depends_on) && name in other.depends_on)
            other.depends_on = Object.fromEntries(Object.entries(other.depends_on).map(([k, v]) => [k === name ? value : k, v]));
          if (Array.isArray(other.links))
            other.links = other.links.map((l) => (str(l).split(":")[0] === name ? str(l).replace(name, value) : l));
        }
      }
      return out(stringifyCompose(c), "compose.yaml", { operation: op });
    },
  }),
  "docker-compose-formatter": mk({
    kh: "កម្មវិធីតម្រឹម Docker Compose",
    ov: [
      "Formats a Compose file with consistent indentation and line width while keeping comments and anchors, or, when you choose to reorder, writes services and keys in the conventional order (image, build, command, environment, ports, volumes, depends_on, healthcheck, restart...).",
      "តម្រឹមឯកសារ Compose ដោយចូលបន្ទាត់ និងទទឹងបន្ទាត់ស្មើគ្នា ខណៈរក្សាមតិយោបល់ និង anchor ឬពេលអ្នកជ្រើសតម្រៀបឡើងវិញ សរសេរសេវា និងគ្រាប់ចុចតាមលំដាប់ធម្មតា (image build command environment ports volumes depends_on healthcheck restart...)។",
    ],
    use: ["Use it to normalise files before review so diffs stay small.", "ប្រើដើម្បីធ្វើឲ្យឯកសារធម្មតាមុនពិនិត្យ ដើម្បីឲ្យ diff នៅតូច។"],
    lim: limit(
      "Reordering rewrites the file from data: comments are lost and anchors are expanded. Without reordering the original key order and comments are kept.",
      "ការតម្រៀបឡើងវិញសរសេរឯកសារពីទិន្នន័យ៖ មតិយោបល់បាត់ ហើយ anchor ត្រូវបានពង្រីក។ បើគ្មានការតម្រៀបឡើងវិញ លំដាប់គ្រាប់ចុចដើម និងមតិយោបល់ត្រូវបានរក្សា។",
      ["static"],
    ),
    opts: [
      nu("indent", 2, 2, 8, "Spaces per indentation level.", "ចន្លោះក្នុងមួយកម្រិតចូលបន្ទាត់។"),
      bo(
        "reorder",
        false,
        "Write keys in the conventional Compose order (drops comments).",
        "សរសេរគ្រាប់ចុចតាមលំដាប់ Compose ធម្មតា (លុបមតិយោបល់)។",
      ),
      bo("sortKeys", false, "Sort all keys alphabetically (drops comments).", "តម្រៀបគ្រាប់ចុចទាំងអស់តាមអក្ខរក្រម (លុបមតិយោបល់)។"),
    ],
    s: [
      { input: "services:\n    web:\n        ports: ['8080:80']\n        image: nginx   # web\n        restart: always\n" },
      { input: "services:\n  web:\n    ports: ['8080:80']\n    image: nginx\n    restart: always\n", reorder: true, indent: 4 },
    ],
    rel: ["docker-compose-linter", "docker-compose-yaml-to-json", "docker-compose-editor"],
    refs: REFS,
    run: (o, text) => {
      const src = checkText(text);
      const indent = o.int("indent", 2, 2, 8);
      if (o.bool("reorder", false) || o.bool("sortKeys", false)) {
        const c = parse(src);
        return out(
          stringifyYaml(o.bool("reorder", false) ? orderCompose(c) : c, { indent, sortKeys: o.bool("sortKeys", false) }),
          "compose.yaml",
        );
      }
      parse(src);
      const docs = parseYaml(src);
      return out(docs[0].toString({ indent, lineWidth: 100 }), "compose.yaml", { commentsKept: true });
    },
  }),
  "docker-compose-linter": mk({
    kh: "កម្មវិធីពិនិត្យ Docker Compose (Linter)",
    ov: [
      "Lints a Compose file with about 40 rules: unknown keys, obsolete version, missing image or build, latest tags, privileged and host namespaces, Docker socket mounts, plain-text secrets, undefined networks, volumes, secrets and configs, port and container name conflicts, dependency cycles, missing healthchecks and restart policies.",
      "ពិនិត្យឯកសារ Compose ដោយច្បាប់ប្រមាណ ៤០៖ គ្រាប់ចុចមិនស្គាល់ version ហួសសម័យ ខ្វះ image ឬ build tag latest privileged និង host namespace ការម៉ោន Docker socket ព័ត៌មានសម្ងាត់អត្ថបទធម្មតា បណ្តាញ volume secrets និង configs ដែលមិនបានកំណត់ ការប៉ះទង្គិចច្រក និងឈ្មោះ container វដ្ត dependency ខ្វះ healthcheck និងគោលនយោបាយចាប់ផ្តើមឡើងវិញ។",
    ],
    use: ["Use it in review and CI before docker compose up.", "ប្រើក្នុងការត្រួតពិនិត្យ និង CI មុន docker compose up។"],
    lim: LIM_STATIC,
    opts: [minSev],
    s: [{ input: SAMPLE }, { input: SAMPLE2, minSeverity: "warning" }],
    rel: ["docker-compose-validator", "docker-compose-security-analyzer", "docker-compose-optimizer"],
    refs: REFS,
    run: (o, text) => {
      const all = lintCompose(parse(text));
      const min = SEV[(o.str("minSeverity", "info") ?? "info") as keyof typeof SEV];
      const shown = all.filter((i) => SEV[i.severity] <= min);
      return { ...counts(all), shown: shown.length, issues: shown.map(row) };
    },
  }),
  "docker-compose-optimizer": mk({
    kh: "កម្មវិធីបង្កើនប្រសិទ្ធភាព Docker Compose",
    ov: [
      "Rewrites a Compose file with safe clean-ups: removes the obsolete version key, drops legacy links, adds a restart policy and log rotation where missing, optionally removes container_name so services can scale, and adds no-new-privileges. Each change is listed.",
      "សរសេរឯកសារ Compose ឡើងវិញជាមួយការសម្អាតដែលសុវត្ថិភាព៖ លុប version ដែលហួសសម័យ លុប links បុរាណ បន្ថែមគោលនយោបាយចាប់ផ្តើមឡើងវិញ និងការបង្វិលកំណត់ហេតុកន្លែងដែលខ្វះ លុប container_name ជាជម្រើសដើម្បីឲ្យសេវាអាចពង្រីក និងបន្ថែម no-new-privileges។ រាល់ការផ្លាស់ប្តូរត្រូវបានរាយ។",
    ],
    use: [
      "Use it to modernise an old compose file quickly, then review the diff.",
      "ប្រើដើម្បីធ្វើឲ្យឯកសារ compose ចាស់ទំនើបយ៉ាងឆាប់ បន្ទាប់មកពិនិត្យ diff។",
    ],
    lim: limit(
      "Only mechanical changes are made; image sizes and runtime behaviour are not measured. Changing restart or security options can change how your app behaves: review before use.",
      "មានតែការផ្លាស់ប្តូរដោយម៉ាស៊ីនប៉ុណ្ណោះត្រូវបានធ្វើ ទំហំរូបភាព និងឥរិយាបថពេលរត់មិនត្រូវបានវាស់ទេ។ ការប្តូរគោលនយោបាយចាប់ផ្តើមឡើងវិញ ឬជម្រើសសុវត្ថិភាពអាចប្តូរឥរិយាបថកម្មវិធី៖ សូមពិនិត្យមុនប្រើ។",
      ["static"],
    ),
    opts: [
      bo("addRestart", true, "Add restart: unless-stopped where no policy exists.", "បន្ថែម restart: unless-stopped កន្លែងដែលគ្មានគោលនយោបាយ។"),
      bo(
        "addLogRotation",
        true,
        "Add json-file log rotation (10m x 3) where logging is not set.",
        "បន្ថែមការបង្វិលកំណត់ហេតុ json-file (10m x 3) កន្លែងដែលមិនបានកំណត់។",
      ),
      bo("dropContainerName", false, "Remove container_name so services can be scaled.", "លុប container_name ដើម្បីឲ្យសេវាអាចពង្រីក។"),
      bo("noNewPrivileges", false, "Add security_opt no-new-privileges:true.", "បន្ថែម security_opt no-new-privileges:true។"),
    ],
    s: [{ input: SAMPLE2 }, { input: SAMPLE, dropContainerName: true, noNewPrivileges: true }],
    rel: ["docker-compose-linter", "docker-compose-formatter", "docker-compose-security-analyzer"],
    refs: REFS,
    run: (o, text) => {
      const c = parse(text);
      const ch: string[] = [];
      if ("version" in c) {
        delete c.version;
        ch.push("removed the obsolete version key");
      }
      for (const [n, s] of Object.entries(servicesOf(c))) {
        if (Array.isArray(s.links)) {
          const deps = dependenciesOf(s)
            .filter((d) => d.kind === "links")
            .map((d) => d.name);
          const have = new Set(
            dependenciesOf(s)
              .filter((d) => d.kind === "depends_on")
              .map((d) => d.name),
          );
          const add = deps.filter((d) => !have.has(d));
          if (add.length > 0) {
            if (isObj(s.depends_on)) for (const d of add) (s.depends_on as Json)[d] = { condition: "service_started" };
            else s.depends_on = [...(Array.isArray(s.depends_on) ? s.depends_on : []), ...add];
          }
          delete s.links;
          ch.push(`${n}: replaced links with depends_on`);
        }
        if (o.bool("addRestart", true) && s.restart === undefined && s.deploy === undefined && s.profiles === undefined) {
          s.restart = "unless-stopped";
          ch.push(`${n}: added restart: unless-stopped`);
        }
        if (o.bool("addLogRotation", true) && s.logging === undefined) {
          s.logging = { driver: "json-file", options: { "max-size": "10m", "max-file": "3" } };
          ch.push(`${n}: added log rotation`);
        }
        if (o.bool("dropContainerName", false) && s.container_name !== undefined) {
          delete s.container_name;
          ch.push(`${n}: removed container_name`);
        }
        if (o.bool("noNewPrivileges", false)) {
          const so = Array.isArray(s.security_opt) ? s.security_opt : [];
          if (!so.some((x) => str(x).startsWith("no-new-privileges"))) {
            s.security_opt = [...so, "no-new-privileges:true"];
            ch.push(`${n}: added no-new-privileges`);
          }
        }
      }
      return out(stringifyCompose(c), "compose.yaml", { changes: ch.length, changeList: ch.join("; ") || "none" });
    },
  }),
  "docker-compose-security-analyzer": mk({
    kh: "កម្មវិធីវិភាគសុវត្ថិភាព Docker Compose",
    ov: [
      "Reports only the security findings of a Compose file: privileged containers, host namespaces and host networking, dangerous capabilities, seccomp unconfined, the Docker socket, root bind mounts, plain-text secrets (names only), databases published on all interfaces, and hardening options that are missing (read_only, cap_drop, no-new-privileges, non-root user).",
      "រាយការណ៍តែការរកឃើញសុវត្ថិភាពនៃឯកសារ Compose៖ container privileged host namespace និងបណ្តាញ host capability គ្រោះថ្នាក់ seccomp unconfined Docker socket ការម៉ោន root ព័ត៌មានសម្ងាត់អត្ថបទធម្មតា (ឈ្មោះតែប៉ុណ្ណោះ) មូលដ្ឋានទិន្នន័យដែលបោះពុម្ពលើគ្រប់ចំណុចប្រទាក់ និងជម្រើសពង្រឹងដែលបាត់ (read_only cap_drop no-new-privileges អ្នកប្រើមិនមែន root)។",
    ],
    use: ["Use it as a pre-deploy security gate for compose-based deployments.", "ប្រើជាច្រកសុវត្ថិភាពមុនដាក់ពង្រាយសម្រាប់ការដាក់ពង្រាយដោយ compose។"],
    lim: limit(
      "Only the compose file is read: image contents, vulnerabilities and the host configuration are not examined. Hardening hints are advice, since some images need write access or extra capabilities.",
      "មានតែឯកសារ compose ប៉ុណ្ណោះត្រូវបានអាន៖ មាតិការូបភាព ភាពងាយរងគ្រោះ និងការកំណត់រចនាសម្ព័ន្ធម៉ាស៊ីនមិនត្រូវបានពិនិត្យទេ។ តម្រុយពង្រឹងជាដំបូន្មាន ព្រោះរូបភាពខ្លះត្រូវការសិទ្ធិសរសេរ ឬ capability បន្ថែម។",
      ["static", "secrets"],
    ),
    sensitive: true,
    s: [{ input: SAMPLE2 }, { input: SAMPLE }],
    rel: ["docker-compose-linter", "dockerfile-security-analyzer", "docker-compose-secrets-generator"],
    refs: ["engine-security", "compose-secrets", ...REFS],
    run: (_o, text) => {
      const c = parse(text);
      const issues = lintCompose(c).filter((i) => i.category === "security");
      for (const [n, s] of Object.entries(servicesOf(c))) {
        const p = `services.${n}`;
        const sec = (rule: string, path: string, message: string): void => {
          issues.push({ rule, severity: "info", category: "security", path, message });
        };
        if (s.read_only !== true)
          sec(
            "noReadOnlyRoot",
            `${p}.read_only`,
            "the root filesystem is writable; read_only: true with tmpfs for scratch paths limits what a compromise can change",
          );
        if (!(Array.isArray(s.cap_drop) && s.cap_drop.map(String).includes("ALL")))
          sec("noCapDrop", `${p}.cap_drop`, "capabilities are not dropped; cap_drop: [ALL] then cap_add only what is needed");
        if (!(Array.isArray(s.security_opt) && s.security_opt.some((x) => str(x).startsWith("no-new-privileges"))))
          sec("noNoNewPrivileges", `${p}.security_opt`, "no-new-privileges is not set");
        if (s.user === undefined && s.image !== undefined)
          sec("userNotSet", `${p}.user`, "no user is set here; the image may still run as root (check its USER)");
      }
      return { ...counts(issues), findings: issues.length, issues: issues.map(row) };
    },
  }),
  "docker-compose-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀប Docker Compose",
    ov: [
      "Compares two Compose files by data, not by text: services added, removed or changed, with the exact key path and before and after values (secret-looking values masked), so key order and formatting never show as changes.",
      "ប្រៀបធៀបឯកសារ Compose ពីរតាមទិន្នន័យ មិនមែនតាមអត្ថបទ៖ សេវាដែលបានបន្ថែម យកចេញ ឬផ្លាស់ប្តូរ ជាមួយផ្លូវគ្រាប់ចុចពិតប្រាកដ និងតម្លៃមុន និងក្រោយ (តម្លៃដែលមើលទៅដូចព័ត៌មានសម្ងាត់ត្រូវបានបិទបាំង) ដូច្នេះលំដាប់គ្រាប់ចុច និងទម្រង់មិនបង្ហាញជាការផ្លាស់ប្តូរ។",
    ],
    use: ["Use it to review a deployment change or to compare environments.", "ប្រើដើម្បីពិនិត្យការផ្លាស់ប្តូរការដាក់ពង្រាយ ឬប្រៀបធៀបបរិស្ថាន។"],
    lim: limit(
      "Lists are compared as a whole (a reordered list is a change); the files are compared as written, without interpolating variables or applying merges between files.",
      "បញ្ជាត្រូវបានប្រៀបធៀបទាំងមូល (បញ្ជាដែលតម្រៀបឡើងវិញជាការផ្លាស់ប្តូរ)។ ឯកសារត្រូវបានប្រៀបធៀបតាមដែលសរសេរ ដោយមិនបញ្ចូលអថេរ ឬអនុវត្តការបញ្ចូលគ្នារវាងឯកសារ។",
      ["static", "secrets"],
    ),
    sensitive: true,
    opts: [other],
    s: [
      { input: SAMPLE, other: SAMPLE.replace("nginx:1.27", "nginx:1.28").replace("8080:80", "9090:80") },
      { input: SAMPLE, other: SAMPLE2 },
    ],
    rel: ["dockerfile-comparison", "docker-compose-merger", "docker-compose-linter"],
    refs: REFS,
    run: (o, text) => {
      const a = parse(text);
      const b = parse(SYN(o, "other") || fail("emptyInput", { name: "second Compose file" }));
      const acc: { path: string; change: string; before?: unknown; after?: unknown }[] = [];
      deepDiff(maskDeep(a), maskDeep(b), "", acc);
      return {
        identical: acc.length === 0,
        differences: acc.length,
        services: {
          added: Object.keys(servicesOf(b)).filter((k) => !(k in servicesOf(a))),
          removed: Object.keys(servicesOf(a)).filter((k) => !(k in servicesOf(b))),
        },
        changes: acc,
      };
    },
  }),
  "docker-compose-merger": mk({
    kh: "កម្មវិធីបញ្ចូលគ្នា Docker Compose",
    ov: [
      "Merges two or three Compose files the way docker compose -f a.yaml -f b.yaml does: mappings merge, scalars and commands are replaced, ports and volumes are merged by key, environment lists and maps are combined.",
      "បញ្ចូលឯកសារ Compose ពីរ ឬបីដូចដែល docker compose -f a.yaml -f b.yaml ធ្វើ៖ mapping បញ្ចូលគ្នា scalar និងពាក្យបញ្ជាត្រូវបានជំនួស ច្រក និង volume ត្រូវបានបញ្ចូលតាមគ្រាប់ចុច បញ្ជា និង map បរិស្ថានត្រូវបានបញ្ចូលគ្នា។",
    ],
    use: [
      "Use it to see the effective result of a base file plus override files without running Compose.",
      "ប្រើដើម្បីមើលលទ្ធផលពិតប្រាកដនៃឯកសារមូលដ្ឋាន និងឯកសារ override ដោយមិនដំណើរការ Compose។",
    ],
    lim: limit(
      "The merge rules are a re-implementation of the documented behaviour (reset and override tags such as !reset are not supported); confirm with docker compose config. Relative paths are not rebased.",
      "ច្បាប់បញ្ចូលគ្នាជាការអនុវត្តឡើងវិញនៃឥរិយាបថដែលបានកត់ត្រា (ស្លាក reset និង override ដូចជា !reset មិនត្រូវបានគាំទ្រទេ)។ សូមបញ្ជាក់ដោយ docker compose config។ ផ្លូវធៀបមិនត្រូវបានកំណត់មូលដ្ឋានឡើងវិញទេ។",
      ["static"],
    ),
    opts: [other, ta("third", "An optional third file, applied last.", "ឯកសារទីបីជាជម្រើស អនុវត្តចុងក្រោយ។")],
    s: [
      {
        input: "services:\n  web:\n    image: nginx\n    ports: ['80:80']\n    environment: [A=1]\n",
        other: "services:\n  web:\n    image: nginx:1.27\n    ports: ['443:443']\n    environment:\n      B: '2'\n",
      },
      {
        input: "services:\n  a:\n    image: x\n",
        other: "services:\n  b:\n    image: y\n",
        third: "services:\n  a:\n    restart: always\n",
      },
    ],
    rel: ["docker-compose-override-generator", "docker-compose-splitter", "docker-compose-comparison"],
    refs: ["compose-file", "compose-cli"],
    run: (o, text) => {
      let m: unknown = parse(text);
      m = mergeCompose(m, parse(SYN(o, "other") || fail("emptyInput", { name: "second Compose file" })));
      const third = SYN(o, "third");
      if (third.trim() !== "") m = mergeCompose(m, parse(third));
      return out(stringifyCompose(m as Json), "compose.yaml");
    },
  }),
  "docker-compose-splitter": mk({
    kh: "កម្មវិធីបំបែក Docker Compose",
    ov: [
      "Splits a Compose file into one file per service (each with only the networks, volumes, secrets and configs it uses) and a root compose.yaml that include:s them, so a large stack can be maintained in pieces.",
      "បំបែកឯកសារ Compose ជាឯកសារមួយក្នុងមួយសេវា (ជាមួយតែបណ្តាញ volume secrets និង configs ដែលវាប្រើ) និង compose.yaml ឫសដែល include: ពួកវា ដូច្នេះ stack ធំអាចថែទាំជាបំណែក។",
    ],
    use: [
      "Use it to adopt the include: feature or to give each team its own service file.",
      "ប្រើដើម្បីប្រើមុខងារ include: ឬផ្តល់ឯកសារសេវាផ្ទាល់ខ្លួនដល់ក្រុមនីមួយៗ។",
    ],
    lim: limit(
      "include: needs Docker Compose 2.20 or later. Cross-file depends_on is kept only when the root file includes every part; shared names must be unique across files.",
      "include: ត្រូវការ Docker Compose 2.20 ឬថ្មីជាង។ depends_on ឆ្លងឯកសារត្រូវបានរក្សាតែពេលឯកសារឫស include គ្រប់ផ្នែក ហើយឈ្មោះដែលចែករំលែកត្រូវតែមិនស្ទួនឆ្លងឯកសារ។",
      ["static"],
    ),
    s: [{ input: SAMPLE }, { input: SAMPLE2 }],
    rel: ["docker-compose-merger", "docker-compose-service-extractor", "docker-compose-dependency-analyzer"],
    refs: ["compose-file", ...REFS],
    run: (_o, text) => {
      const c = parse(text);
      const svcs = servicesOf(c);
      const parts: string[] = [];
      const names = Object.keys(svcs);
      for (const n of names) {
        const piece = pieceFor(c, [n], false);
        parts.push(`# ===== file: compose.${n}.yaml =====\n${stringifyCompose(piece)}`);
      }
      const root: Json = { ...(c.name ? { name: c.name } : {}), include: names.map((n) => `compose.${n}.yaml`) };
      return out(`# ===== file: compose.yaml =====\n${stringifyCompose(root)}\n${parts.join("\n")}`, "compose-split.txt", {
        files: names.length + 1,
      });
    },
  }),
  "docker-compose-service-extractor": mk({
    kh: "កម្មវិធីស្រង់សេវា Docker Compose",
    ov: [
      "Extracts the services you name into a standalone Compose file with only the networks, volumes, secrets and configs they need, optionally with the services they depend on.",
      "ស្រង់សេវាដែលអ្នកដាក់ឈ្មោះចូលទៅក្នុងឯកសារ Compose ឯករាជ្យ ជាមួយតែបណ្តាញ volume secrets និង configs ដែលពួកវាត្រូវការ ជាមួយសេវាដែលពួកវាពឹងផ្អែកជាជម្រើស។",
    ],
    use: ["Use it to reuse one service from a big stack or to run a minimal subset.", "ប្រើដើម្បីប្រើសេវាមួយពី stack ធំឡើងវិញ ឬដំណើរការសំណុំរងតិចតួច។"],
    lim: limit(
      "Only what the compose file references is copied; env_file, bind-mount sources and build contexts are not copied or checked.",
      "មានតែអ្វីដែលឯកសារ compose យោងប៉ុណ្ណោះត្រូវបានចម្លង៖ env_file ប្រភព bind mount និងបរិបទ build មិនត្រូវបានចម្លង ឬពិនិត្យទេ។",
      ["static"],
    ),
    opts: [
      tx("services", "api", "Service names to extract, separated by commas or spaces.", "ឈ្មោះសេវាដែលត្រូវស្រង់ បំបែកដោយសញ្ញាក្បៀស ឬចន្លោះ។"),
      bo("withDependencies", true, "Also extract the services these depend on.", "ស្រង់សេវាដែលទាំងនេះពឹងផ្អែកផងដែរ។"),
    ],
    s: [
      { input: SAMPLE, services: "api" },
      { input: SAMPLE, services: "web", withDependencies: false },
    ],
    rel: ["docker-compose-splitter", "docker-compose-dependency-analyzer", "docker-compose-merger"],
    refs: REFS,
    run: (o, text) => {
      const c = parse(text);
      const svcs = servicesOf(c);
      const want = (o.str("services", "") ?? "").split(/[\s,]+/).filter(Boolean);
      if (want.length === 0) fail("badInput", { message: "name at least one service" });
      for (const w of want) if (!Object.hasOwn(svcs, w)) fail("badInput", { message: `service ${w} not found` });
      return out(stringifyCompose(pieceFor(c, want, o.bool("withDependencies", true))), "compose.yaml", { services: want.length });
    },
  }),
  "docker-compose-dependency-analyzer": mk({
    kh: "កម្មវិធីវិភាគភាពអាស្រ័យ Docker Compose",
    ov: [
      "Analyses the service graph of a Compose file: depends_on with conditions, links, volumes_from and network_mode: service, the start order in levels (what can start in parallel), missing services, roots and leaves, and the services that wait for a healthcheck.",
      "វិភាគក្រាហ្វសេវានៃឯកសារ Compose៖ depends_on ជាមួយលក្ខខណ្ឌ links volumes_from និង network_mode: service លំដាប់ចាប់ផ្តើមជាកម្រិត (អ្វីដែលអាចចាប់ផ្តើមស្របគ្នា) សេវាដែលបាត់ ឫស និងស្លឹក និងសេវាដែលរង់ចាំ healthcheck។",
    ],
    use: [
      "Use it to understand why startup is slow or in which order things really come up.",
      "ប្រើដើម្បីយល់ថាហេតុអ្វីការចាប់ផ្តើមយឺត ឬអ្វីៗឡើងតាមលំដាប់ណាពិតប្រាកដ។",
    ],
    lim: LIM_STATIC,
    s: [{ input: SAMPLE }, { input: "services:\n  a: {image: x, depends_on: [b, ghost]}\n  b: {image: y, links: [c]}\n  c: {image: z}\n" }],
    rel: ["docker-compose-dependency-visualizer", "docker-compose-circular-dependency-detector", "docker-compose-port-conflict-detector"],
    refs: ["compose-file", "compose-cli"],
    run: (_o, text) => {
      const g = dependencyGraph(parse(text));
      const so = startOrder(g.nodes, g.edges);
      const dependents = new Set(g.edges.map((e) => e.to));
      return {
        services: g.nodes.length,
        edges: g.edges.length,
        startLevels: so.levels.map((l, i) => ({ level: i + 1, services: l })),
        missingServices: g.missing,
        cycles: findCycles(g.nodes, g.edges).map((c) => c.join(" -> ")),
        roots: g.nodes.filter((n) => !g.edges.some((e) => e.from === n)),
        leaves: g.nodes.filter((n) => !dependents.has(n)),
        waitsForHealthy: g.edges.filter((e) => e.condition === "service_healthy").map((e) => `${e.from} -> ${e.to}`),
        dependencies: g.edges,
      };
    },
  }),
};

/** A standalone compose document with only the given services (and optionally their dependencies) and the resources they reference. */
export function pieceFor(c: Json, names: readonly string[], withDeps: boolean): Json {
  const svcs = servicesOf(c);
  const keep = new Set(names);
  if (withDeps) {
    let grew = true;
    while (grew) {
      grew = false;
      for (const n of [...keep])
        for (const d of dependenciesOf(svcs[n] ?? {}))
          if (Object.hasOwn(svcs, d.name) && !keep.has(d.name)) {
            keep.add(d.name);
            grew = true;
          }
    }
  }
  const sel: Json = {};
  const nets = new Set<string>();
  const vols = new Set<string>();
  const secs = new Set<string>();
  const cfgs = new Set<string>();
  for (const n of Object.keys(svcs)) {
    if (!keep.has(n)) continue;
    const s = { ...svcs[n] };
    if (!withDeps && s.depends_on !== undefined) {
      const dep = Array.isArray(s.depends_on)
        ? s.depends_on.filter((d) => keep.has(str(d)))
        : Object.fromEntries(Object.entries(s.depends_on as Json).filter(([k]) => keep.has(k)));
      if (Array.isArray(dep) ? dep.length === 0 : Object.keys(dep).length === 0) delete s.depends_on;
      else s.depends_on = dep;
    }
    sel[n] = s;
    for (const x of isObj(s.networks) ? Object.keys(s.networks) : Array.isArray(s.networks) ? s.networks.map(String) : []) nets.add(x);
    for (const v of Array.isArray(s.volumes) ? s.volumes : []) {
      const src = isObj(v) ? str(v.source) : str(v).split(":")[0];
      if (src !== "" && !/^[./~]|^[A-Za-z]:[\\/]|\//.test(src)) vols.add(src);
    }
    for (const x of Array.isArray(s.secrets) ? s.secrets : []) secs.add(isObj(x) ? str(x.source) : str(x));
    for (const x of Array.isArray(s.configs) ? s.configs : []) cfgs.add(isObj(x) ? str(x.source) : str(x));
  }
  const pick = (k: string, set: Set<string>): Json => Object.fromEntries(Object.entries(section(c, k)).filter(([n]) => set.has(n)));
  const outc: Json = { ...(c.name ? { name: c.name } : {}), services: sel };
  for (const [k, set] of [
    ["networks", nets],
    ["volumes", vols],
    ["secrets", secs],
    ["configs", cfgs],
  ] as const) {
    const p = pick(k, set);
    if (Object.keys(p).length > 0) outc[k] = p;
  }
  return outc;
}
