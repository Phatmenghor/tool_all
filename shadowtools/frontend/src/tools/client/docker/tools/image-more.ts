/* Docker Tools: image comparison, platforms, multi-architecture builds, Dockerfile based image analysis and the pull, push, backup, restore and cleanup command builders. */
import { imageMorePart1 } from "./image-more-p2";
import { commandText, parseDockerfile, resolveBases } from "../core/dockerfile";
import { lintDockerfile } from "../core/dockerfile-lint";
import { fail } from "../core/errors";
import { clip, formatBytes, joinCommand, parseImageRef, quote, requireText, unique, type Shell } from "../core/docker-common";
import { comment } from "../core/cmdgen";
import { parseHistory } from "../core/imagedata";
import { bo, limit, mk, nu, O, se, ta, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { REFS, SHELL, GEN, need, nl, imageLines, DF, DF2, HIST } from "./image-more-p1";
export * from "./image-more-p1";
export * from "./image-more-p2";

export const imageMore: Record<string, DockerTool> = {
  ...imageMorePart1,
  "docker-image-optimization-advisor": mk({
    kh: "កម្មវិធីណែនាំការបង្កើនប្រសិទ្ធភាពរូបភាព Docker",
    ov: [
      "Suggests how to make an image smaller and faster to build from its Dockerfile: layer cache order, merged RUN steps, package cache cleanup, multi-stage builds when build tools stay in the final stage, slimmer bases and a .dockerignore. Optionally adds the biggest layers from pasted docker history.",
      "ណែនាំរបៀបធ្វើឲ្យរូបភាពតូចជាង និង build លឿនជាងពី Dockerfile របស់វា៖ លំដាប់ cache ស្រទាប់ RUN ដែលបានបញ្ចូលគ្នា ការសម្អាត cache កញ្ចប់ build ពហុដំណាក់កាលពេលឧបករណ៍ build នៅដំណាក់កាលចុងក្រោយ មូលដ្ឋានស្តើងជាង និង .dockerignore។ អាចបន្ថែមស្រទាប់ធំបំផុតពី docker history ដែលបានបិទភ្ជាប់។",
    ],
    use: ["Use it as a checklist after the first working build.", "ប្រើជាបញ្ជីត្រួតពិនិត្យបន្ទាប់ពី build ដំបូងដំណើរការ។"],
    lim: limit(
      "Advice is rule based and does not know how much each change saves; measure with docker history and docker images before and after.",
      "ការណែនាំផ្អែកលើច្បាប់ ហើយមិនដឹងថាការផ្លាស់ប្តូរនីមួយៗសន្សំបានប៉ុន្មានទេ៖ សូមវាស់ដោយ docker history និង docker images មុន និងក្រោយ។",
      ["static"],
    ),
    opts: [
      ta("history", "Output of docker history for the built image (optional).", "លទ្ធផល docker history សម្រាប់រូបភាពដែលបាន build (ជាជម្រើស)។"),
    ],
    s: [
      { input: DF2, history: "" },
      { input: DF, history: HIST },
    ],
    rel: ["dockerfile-optimizer", "docker-image-history-analyzer", "docker-image-base-image-analyzer"],
    refs: ["dockerfile-best-practices", "multi-stage", "build-cache"],
    run: (o, t) => {
      const df = parseDockerfile(requireText(t, "Dockerfile"));
      const lint = lintDockerfile(df)
        .filter((i) => i.category === "performance" || i.category === "best-practice")
        .map((i) => ({ line: i.line, rule: i.rule, advice: i.message, fix: i.fix }));
      const adv: string[] = [];
      const finalStage = df.stages[df.stages.length - 1];
      const txt = finalStage
        ? finalStage.instructions
            .filter((i) => i.cmd === "RUN")
            .map((i) => commandText(i))
            .join("\n")
        : "";
      if (
        df.stages.length === 1 &&
        /\b(go build|mvn |gradle|npm run build|cargo build|gcc |make\b|dotnet publish|pip install[^\n]*(?:gcc|build-essential))/.test(txt)
      )
        adv.push("build tools are in the final image: use a multi-stage build and copy only the result");
      if (df.instructions.some((i) => i.cmd === "COPY" && /^\.\s/.test(i.args)))
        adv.push("COPY . copies everything: add a .dockerignore (.git, node_modules, build output, .env)");
      const runs = df.instructions.filter((i) => i.cmd === "RUN").length;
      if (runs > 8) adv.push(`${runs} RUN instructions: merge related commands to reduce layers and their metadata`);
      for (const b of resolveBases(df))
        if (
          b.ref &&
          !b.isStage &&
          !/slim|alpine|distroless|scratch/.test(b.image) &&
          /^(ubuntu|debian|node|python|openjdk|ruby|php)/.test(b.ref.repository)
        )
          adv.push(`${b.image}: consider a slim, alpine or distroless variant if your dependencies allow it`);
      const hist = (o.str("history", "", false, null, 2_000_000) ?? "").trim();
      const layers = hist
        ? parseHistory(hist)
            .filter((r) => (r.size ?? 0) > 0)
            .sort((a, b) => (b.size ?? 0) - (a.size ?? 0))
            .slice(0, 3)
            .map((r) => ({
              size: formatBytes(r.size ?? 0),
              step: clip(r.createdBy.replace(/\b([A-Za-z_]*(?:PASS|SECRET|TOKEN|KEY)[A-Za-z_]*)=\S+/gi, "$1=***"), 120),
            }))
        : [];
      return { advice: unique(adv), fromLint: lint, biggestLayersFromHistory: layers };
    },
  }),
};

// ------------------------------------------------------------------------------------------------- command builders
const imagesBlock = (t: string): string[] => imageLines(t, "image");
export const ext = (shell: Shell): string => (shell === "bash" ? "sh" : shell === "powershell" ? "ps1" : "cmd");
export const mkCmd = (
  slug: string,
  def: Omit<Parameters<typeof mk>[0], "lim" | "refs"> & { lim?: Parameters<typeof mk>[0]["lim"]; refs?: string[] },
): void => {
  imageMore[slug] = mk({ lim: GEN, refs: REFS, ...def } as Parameters<typeof mk>[0]);
};
mkCmd("docker-image-pull-command-builder", {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាទាញរូបភាព Docker",
  ov: [
    "Builds docker pull commands for a list of images, with a platform, a retry loop for flaky networks and an optional line that prints the digest you pulled so you can pin it.",
    "បង្កើតពាក្យបញ្ជា docker pull សម្រាប់បញ្ជីរូបភាព ជាមួយប្រព័ន្ធ រង្វិលព្យាយាមសម្រាប់បណ្តាញមិនស្ថិរភាព និងបន្ទាត់ជាជម្រើសដែលបោះពុម្ព digest ដែលអ្នកបានទាញ ដើម្បីខ្ទាស់វា។",
  ],
  use: ["Use it to pre-pull images on a server before a deployment.", "ប្រើដើម្បីទាញរូបភាពជាមុនលើម៉ាស៊ីនបម្រើមុនការដាក់ពង្រាយ។"],
  opts: [
    O.shell,
    tx("platform", "", "Platform (empty: the host's).", "ប្រព័ន្ធ (ទទេ៖ របស់ម៉ាស៊ីន)។"),
    nu("retries", 3, 1, 10, "Attempts per image.", "ការព្យាយាមក្នុងមួយរូបភាព។"),
    bo("showDigest", true, "Print the pulled digest afterwards.", "បោះពុម្ព digest ដែលបានទាញជាបន្ទាប់។"),
  ],
  s: [
    { input: "nginx:1.27-alpine\nghcr.io/example/app:1.4.0", platform: "", retries: 3, showDigest: true },
    { input: "postgres:17", platform: "linux/arm64", retries: 2, showDigest: false, shell: "powershell" },
  ],
  rel: ["docker-pull-command-generator", "docker-image-push-command-builder", "docker-image-reference-parser"],
  run: (o, t) => {
    const shell = o.choice("shell", SHELL, "bash");
    const imgs = imagesBlock(t);
    const plat = (o.str("platform", "") ?? "").trim();
    const n = o.int("retries", 3, 1, 10);
    const L: string[] = [];
    if (shell === "bash") L.push("#!/usr/bin/env bash", "set -u", "");
    for (const i of imgs) {
      const w = ["docker", "pull", ...(plat ? ["--platform", plat] : []), i];
      const cmd = joinCommand(w, shell, false);
      if (shell === "bash")
        L.push(
          `for attempt in $(seq 1 ${n}); do ${cmd} && break; echo "pull of ${i.replace(/[$`"\\]/g, "")} failed (attempt $attempt)"; sleep $((attempt * 5)); done`,
        );
      else if (shell === "powershell")
        L.push(`for ($i = 1; $i -le ${n}; $i++) { ${cmd}; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep -Seconds ($i * 5) }`);
      else L.push(`${cmd} || ${cmd}`);
      if (o.bool("showDigest", true))
        L.push(joinCommand(["docker", "image", "inspect", "--format", "{{index .RepoDigests 0}}", i], shell, false));
    }
    return out(L.join(nl(shell)), `pull.${ext(shell)}`);
  },
});
mkCmd("docker-image-push-command-builder", {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Push រូបភាព Docker",
  ov: [
    "Builds the docker tag and docker push commands to publish a local image under one or more registry names (one 'target' per line), reminds you to log in with --password-stdin and refuses names Docker Hub would reject.",
    "បង្កើតពាក្យបញ្ជា docker tag និង docker push ដើម្បីបោះពុម្ពរូបភាពក្នុងម៉ាស៊ីនក្រោមឈ្មោះ registry មួយ ឬច្រើន (មួយ 'target' ក្នុងមួយបន្ទាត់) រំលឹកអ្នកឲ្យចូលដោយ --password-stdin និងបដិសេធឈ្មោះដែល Docker Hub នឹងបដិសេធ។",
  ],
  use: ["Use it to publish the same build to several registries or tags.", "ប្រើដើម្បីបោះពុម្ព build ដូចគ្នាទៅ registry ឬ tag ច្រើន។"],
  opts: [O.shell, tx("source", "app:build", "Local image to publish.", "រូបភាពក្នុងម៉ាស៊ីនដែលត្រូវបោះពុម្ព។")],
  s: [
    { input: "ghcr.io/example/app:1.4.0\nghcr.io/example/app:latest", source: "app:build" },
    { input: "registry.example.com:5000/team/app:rc1", source: "app:build", shell: "powershell" },
  ],
  rel: ["docker-push-command-generator", "docker-tag-command-generator", "docker-login-command-generator"],
  run: (o, t) => {
    const shell = o.choice("shell", SHELL, "bash");
    const src = (o.str("source", "") ?? "").trim();
    if (parseImageRef(src).issues.length) fail("badInput", { message: "the source image name is not valid" });
    const targets = imagesBlock(t);
    const L = [...need(shell, "Log in first (the secret is read from stdin): docker login REGISTRY --username USER --password-stdin")];
    for (const x of targets) {
      const r = parseImageRef(x);
      if (r.isHub && !r.repository.includes("/"))
        fail("badInput", { message: `${x}: Docker Hub needs a namespace (user/name), official names are not writable` });
      L.push(joinCommand(["docker", "tag", src, x], shell, false), joinCommand(["docker", "push", x], shell, false));
    }
    return out(L.join(nl(shell)), `push.${ext(shell)}`);
  },
});
mkCmd("docker-image-backup-command-generator", {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាបម្រុងទុករូបភាព Docker",
  ov: [
    "Generates docker save commands that archive images (with layers and tags) into one file, optionally compressed with gzip or zstd, plus a SHA-256 checksum file so a restore can be verified.",
    "បង្កើតពាក្យបញ្ជា docker save ដែលរក្សាទុករូបភាព (ជាមួយស្រទាប់ និង tag) ទៅក្នុងឯកសារតែមួយ ជាជម្រើសបង្រួមដោយ gzip ឬ zstd បូកឯកសារ checksum SHA-256 ដើម្បីផ្ទៀងផ្ទាត់ការស្ដារ។",
  ],
  use: [
    "Use it for air-gapped transfers and offline backups of images you cannot rebuild.",
    "ប្រើសម្រាប់ការផ្ទេរ air-gapped និងការបម្រុងទុកក្រៅបណ្តាញនៃរូបភាពដែលអ្នកមិនអាច build ឡើងវិញ។",
  ],
  opts: [
    O.shell,
    tx("output", "images-backup", "File name without extension.", "ឈ្មោះឯកសារគ្មានកន្ទុយ។"),
    se(
      "compression",
      ["none", "gzip", "zstd"],
      "gzip",
      "Compression (zstd needs bash and the zstd tool).",
      "ការបង្រួម (zstd ត្រូវការ bash និងឧបករណ៍ zstd)។",
    ),
    bo("checksum", true, "Write a SHA-256 checksum file.", "សរសេរឯកសារ checksum SHA-256។"),
  ],
  s: [
    { input: "nginx:1.27-alpine\nghcr.io/example/app:1.4.0", output: "images-backup", compression: "gzip", checksum: true },
    { input: "postgres:17", output: "pg", compression: "none", checksum: true, shell: "powershell" },
  ],
  rel: ["docker-image-restore-command-generator", "docker-save-command-generator", "docker-container-backup-command-generator"],
  run: (o, t) => {
    const shell = o.choice("shell", SHELL, "bash");
    const imgs = imagesBlock(t);
    const base = (o.str("output", "images-backup") ?? "").trim();
    if (!/^[A-Za-z0-9_.-]+$/.test(base)) fail("badInput", { message: "the file name may contain letters, digits, _ . - only" });
    const comp = o.choice("compression", ["none", "gzip", "zstd"] as const, "gzip");
    if (comp === "zstd" && shell !== "bash") fail("badInput", { message: "zstd is only generated for bash" });
    const tar = `${base}.tar`;
    const file = comp === "gzip" ? `${tar}.gz` : comp === "zstd" ? `${tar}.zst` : tar;
    const L: string[] = [];
    if (shell === "bash") {
      const save = joinCommand(["docker", "save", ...imgs], "bash", false);
      L.push(comp === "none" ? `${save} --output ${quote(tar)}` : `${save} | ${comp === "gzip" ? "gzip" : "zstd"} > ${quote(file)}`);
      if (o.bool("checksum", true)) L.push(`sha256sum ${quote(file)} > ${quote(`${file}.sha256`)}`);
    } else {
      L.push(joinCommand(["docker", "save", "--output", tar, ...imgs], shell, false));
      if (comp === "gzip") L.push(joinCommand(["tar", "-czf", file, tar], shell, false));
      if (o.bool("checksum", true))
        L.push(
          shell === "powershell"
            ? `(Get-FileHash -Algorithm SHA256 ${quote(file, shell)}).Hash.ToLower() + '  ${file}' | Set-Content ${quote(`${file}.sha256`, shell)}`
            : `certutil -hashfile ${quote(file, shell)} SHA256`,
        );
    }
    L.push(...need(shell, "Keep the archive and its checksum together; store them outside the Docker host."));
    return out(L.join(nl(shell)), `backup.${ext(shell)}`);
  },
});
mkCmd("docker-image-restore-command-generator", {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្ដារ រូបភាព Docker",
  ov: [
    "Generates the commands to verify a backup archive against its checksum and load it with docker load, then lists the loaded images. Loading is skipped when the checksum does not match.",
    "បង្កើតពាក្យបញ្ជាដើម្បីផ្ទៀងផ្ទាត់បណ្ណសារបម្រុងទុកនឹង checksum របស់វា ហើយផ្ទុកវាដោយ docker load បន្ទាប់មករាយរូបភាពដែលបានផ្ទុក។ ការផ្ទុកត្រូវបានរំលងពេល checksum មិនត្រូវគ្នា។",
  ],
  use: ["Use it on the target machine after copying the archive.", "ប្រើលើម៉ាស៊ីនគោលដៅបន្ទាប់ពីចម្លងបណ្ណសារ។"],
  lim: limit(
    "The commands are generated and never run here. docker load can replace local tags with the archive's images: only load archives from a source you trust.",
    "ពាក្យបញ្ជាត្រូវបានបង្កើត ហើយមិនដំណើរការទីនេះទេ។ docker load អាចជំនួស tag ក្នុងម៉ាស៊ីនដោយរូបភាពរបស់បណ្ណសារ៖ ផ្ទុកតែបណ្ណសារពីប្រភពដែលអ្នកទុកចិត្ត។",
    ["generated"],
  ),
  input: false,
  opts: [
    O.shell,
    tx("file", "images-backup.tar.gz", "Archive file (.tar, .tar.gz or .tar.zst).", "ឯកសារបណ្ណសារ (.tar .tar.gz ឬ .tar.zst)។"),
    bo("verify", true, "Verify the SHA-256 checksum file first.", "ផ្ទៀងផ្ទាត់ឯកសារ checksum SHA-256 ជាមុន។"),
  ],
  s: [
    { file: "images-backup.tar.gz", verify: true },
    { file: "pg.tar", verify: true, shell: "powershell" },
  ],
  rel: ["docker-image-backup-command-generator", "docker-load-command-generator", "docker-container-restore-command-generator"],
  run: (o) => {
    const shell = o.choice("shell", SHELL, "bash");
    const f = (o.str("file", "") ?? "").trim();
    if (!/^[A-Za-z0-9_./\\:-]+\.tar(\.gz|\.zst)?$/.test(f))
      fail("badInput", { message: "the archive must end in .tar, .tar.gz or .tar.zst" });
    const L: string[] = [];
    if (shell === "bash") {
      const load = f.endsWith(".zst") ? `zstd -dc ${quote(f)} | docker load` : `docker load --input ${quote(f)}`;
      L.push(o.bool("verify", true) ? `sha256sum -c ${quote(`${f}.sha256`)} && ${load}` : load);
    } else if (shell === "powershell") {
      if (f.endsWith(".zst")) fail("badInput", { message: "zstd archives are only supported for bash" });
      L.push(
        o.bool("verify", true)
          ? `$expected = (Get-Content ${quote(`${f}.sha256`, shell)}).Split(' ')[0]\nif ((Get-FileHash -Algorithm SHA256 ${quote(f, shell)}).Hash.ToLower() -ne $expected) { throw 'checksum mismatch: not loading' }`
          : "",
        joinCommand(["docker", "load", "--input", f], shell, false),
      );
    } else {
      if (f.endsWith(".zst")) fail("badInput", { message: "zstd archives are only supported for bash" });
      L.push(
        ...(o.bool("verify", true)
          ? need(shell, `compare this hash with the one in ${f}.sha256 before loading:`).concat(
              `certutil -hashfile ${quote(f, shell)} SHA256`,
            )
          : []),
        joinCommand(["docker", "load", "--input", f], shell, false),
      );
    }
    L.push("docker image ls");
    return out(L.filter((x) => x !== "").join(nl(shell)), `restore.${ext(shell)}`);
  },
});
mkCmd("docker-image-cleanup-command-generator", {
  kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាសម្អាតរូបភាព Docker",
  ov: [
    "Generates image cleanup commands with a read-only preview first: dangling images, all unused images, images older than a time, images matching a name pattern, or the build cache. The removal command asks for confirmation unless you tick 'I understand'.",
    "បង្កើតពាក្យបញ្ជាសម្អាតរូបភាពជាមួយការមើលជាមុនបានតែអានមុនគេ៖ រូបភាព dangling រូបភាពដែលមិនប្រើទាំងអស់ រូបភាពចាស់ជាងពេលជាក់លាក់ រូបភាពដែលត្រូវនឹងគំរូឈ្មោះ ឬ build cache។ ពាក្យបញ្ជាលុបសួរការបញ្ជាក់លុះត្រាតែអ្នកធីក 'ខ្ញុំយល់'។",
  ],
  use: ["Use it to reclaim disk space safely on a build server or laptop.", "ប្រើដើម្បីទាមទារទំហំថាសមកវិញដោយសុវត្ថិភាពលើម៉ាស៊ីនបម្រើ build ឬកុំព្យូទ័រយួរដៃ។"],
  lim: limit(
    "Removing images cannot be undone (they can only be pulled or rebuilt again). 'All unused' removes every image that no container uses, including ones you only keep as a cache. The preview shows what would match; run it first.",
    "ការលុបរូបភាពមិនអាចត្រឡប់វិញបានទេ (អាចទាញ ឬ build ម្តងទៀតតែប៉ុណ្ណោះ)។ 'ទាំងអស់ដែលមិនប្រើ' លុបគ្រប់រូបភាពដែលគ្មាន container ប្រើ រួមទាំងរូបភាពដែលអ្នករក្សាជា cache។ ការមើលជាមុនបង្ហាញអ្វីដែលនឹងត្រូវគ្នា៖ សូមដំណើរការវាមុនគេ។",
    ["generated"],
  ),
  input: false,
  opts: [
    O.shell,
    O.confirm,
    se("mode", ["dangling", "unused", "older", "pattern", "buildcache"], "dangling", "What to remove.", "អ្វីដែលត្រូវលុប។"),
    tx(
      "until",
      "720h",
      "older: remove images created more than this long ago (24h, 720h).",
      "older៖ លុបរូបភាពដែលបានបង្កើតយូរជាងនេះ (24h 720h)។",
    ),
    tx(
      "pattern",
      "myapp*",
      "pattern: image reference pattern (myapp*, registry.example.com/*).",
      "pattern៖ គំរូឯកសារយោងរូបភាព (myapp* registry.example.com/*)។",
    ),
  ],
  s: [
    { mode: "dangling", confirm: false },
    { mode: "pattern", pattern: "registry.example.com/team/*", confirm: false, shell: "powershell" },
  ],
  rel: ["docker-system-df-command-generator", "docker-compose-command-generator", "docker-image-backup-command-generator"],
  refs: ["prune", "cli-reference"],
  run: (o) => {
    const shell = o.choice("shell", SHELL, "bash");
    const mode = o.choice("mode", ["dangling", "unused", "older", "pattern", "buildcache"] as const, "dangling");
    const yes = o.bool("confirm", false);
    const until = (o.str("until", "720h") ?? "").trim();
    const pat = (o.str("pattern", "") ?? "").trim();
    if (mode === "older" && !/^\d+h$/.test(until)) fail("badInput", { message: "use hours for the age, for example 720h" });
    if (mode === "pattern" && !/^[A-Za-z0-9._:/*@-]+$/.test(pat))
      fail("badInput", { message: "the pattern may contain letters, digits and . _ : / * @ - only" });
    const L: string[] = [
      comment(shell, "WARNING: image removal cannot be undone. Preview first, then run the removal command."),
      comment(shell, "Disk use before:"),
      "docker system df",
      "",
    ];
    const w = (x: string[]): string => joinCommand(x, shell, false);
    const f = yes ? ["--force"] : [];
    if (mode === "dangling") L.push(w(["docker", "image", "ls", "--filter", "dangling=true"]), "", w(["docker", "image", "prune", ...f]));
    else if (mode === "unused")
      L.push(
        w(["docker", "image", "ls", "--all"]),
        comment(shell, "every image without a container is removed, not only untagged ones"),
        "",
        w(["docker", "image", "prune", "--all", ...f]),
      );
    else if (mode === "older")
      L.push(
        w(["docker", "image", "ls", "--all", "--format", "{{.Repository}}:{{.Tag}}  {{.CreatedSince}}"]),
        "",
        w(["docker", "image", "prune", "--all", "--filter", `until=${until}`, ...f]),
      );
    else if (mode === "buildcache") L.push(w(["docker", "buildx", "du"]), "", w(["docker", "builder", "prune", ...f]));
    else {
      if (pat === "") fail("emptyInput", { name: "pattern" });
      L.push(
        w(["docker", "image", "ls", "--filter", `reference=${pat}`]),
        "",
        shell === "bash"
          ? `docker image ls --quiet --filter ${quote(`reference=${pat}`)} | xargs -r docker rmi`
          : shell === "powershell"
            ? `docker image ls --quiet --filter ${quote(`reference=${pat}`, shell)} | ForEach-Object { docker rmi $_ }`
            : `for /f %i in ('docker image ls --quiet --filter ${quote(`reference=${pat}`, shell)}') do docker rmi %i`,
      );
    }
    if (!yes) L.push(comment(shell, "Docker asks 'Are you sure?' before removing. Tick 'I understand' to add --force for scripts."));
    return out(L.join(nl(shell)), `cleanup.${ext(shell)}`);
  },
});
