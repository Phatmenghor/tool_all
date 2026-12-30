/* Docker Tools: image comparison, platforms, multi-architecture builds, Dockerfile based image analysis and the pull, push, backup, restore and cleanup command builders. (part 2 of 3) */
import { allInstructions, commandText, copyWords, flagOf, parseDockerfile, resolveBases, shellSegments } from "../core/dockerfile";
import { fail } from "../core/errors";
import { clip, joinCommand, parseImageRef, requireText, unique } from "../core/docker-common";
import { compareSemver, parseInspect, parseManifest, semver } from "../core/imagedata";
import { bo, limit, mk, O, se, ta, tx, type DockerTool } from "../core/kit";
import { out } from "../core/spec";
import { REFS, SHELL, lines, GEN, PLATFORMS, normalizePlatform, need, nl, INSPECT_A, INSPECT_B, DF, DF2 } from "./image-more-p1";

export const imageMorePart1: Record<string, DockerTool> = {
  "docker-image-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀបរូបភាព Docker",
    ov: [
      "Compares two docker image inspect outputs (or two manifests): platform, user, command, exposed ports, environment variable names, labels and the layers they share. Environment values are never shown; only whether they differ.",
      "ប្រៀបធៀបលទ្ធផល docker image inspect ពីរ (ឬ manifest ពីរ)៖ ប្រព័ន្ធ អ្នកប្រើ ពាក្យបញ្ជា ច្រកបង្ហាញ ឈ្មោះអថេរបរិស្ថាន ស្លាក និងស្រទាប់ដែលពួកគេចែករំលែក។ តម្លៃបរិស្ថានមិនត្រូវបានបង្ហាញទេ មានតែថាតើវាខុសគ្នាឬអត់។",
    ],
    use: [
      "Use it to see what changed between two tags or builds and how much cache they share.",
      "ប្រើដើម្បីមើលអ្វីដែលផ្លាស់ប្តូររវាង tag ឬ build ពីរ និងចំនួន cache ដែលពួកគេចែករំលែក។",
    ],
    lim: limit(
      "Only the two pasted documents are compared; layer sharing is judged by identical diff IDs or digests.",
      "មានតែឯកសារពីរដែលបានបិទភ្ជាប់ប៉ុណ្ណោះត្រូវបានប្រៀបធៀប៖ ការចែករំលែកស្រទាប់ត្រូវបានវិនិច្ឆ័យតាម diff ID ឬ digest ដូចគ្នា។",
      ["pasted"],
    ),
    sensitive: true,
    opts: [ta("other", "The second docker image inspect (or manifest) JSON.", "JSON docker image inspect (ឬ manifest) ទីពីរ។")],
    s: [
      { input: INSPECT_A, other: INSPECT_B },
      {
        input: JSON.stringify({
          schemaVersion: 2,
          config: { digest: "sha256:" + "c".repeat(64), size: 1 },
          layers: [
            { digest: "sha256:" + "d".repeat(64), size: 10 },
            { digest: "sha256:" + "e".repeat(64), size: 20 },
          ],
        }),
        other: JSON.stringify({
          schemaVersion: 2,
          config: { digest: "sha256:" + "f".repeat(64), size: 1 },
          layers: [
            { digest: "sha256:" + "d".repeat(64), size: 10 },
            { digest: "sha256:" + "9".repeat(64), size: 30 },
          ],
        }),
      },
    ],
    rel: ["docker-image-layer-inspector", "docker-image-tag-comparison", "docker-image-metadata-viewer"],
    refs: REFS,
    run: (o, t) => {
      const other = o.str("other", "", false, null, 5_000_000) ?? "";
      if (other.trim() === "") fail("emptyInput", { name: "second image JSON" });
      const man = (x: string): boolean => /"layers"\s*:/.test(x) && !/"RootFS"|"rootfs"/.test(x);
      const common = (a: string[], b: string[]) => {
        let n = 0;
        while (n < a.length && n < b.length && a[n] === b[n]) n += 1;
        return {
          sharedPrefix: n,
          onlyInFirst: a.length - n,
          onlyInSecond: b.length - n,
          sharedAnywhere: a.filter((x) => b.includes(x)).length,
        };
      };
      if (man(t) && man(other)) {
        const a = parseManifest(t),
          b = parseManifest(other);
        return {
          kind: "manifest",
          configChanged: a.config?.digest !== b.config?.digest,
          layers: common(
            a.layers.map((l) => l.digest),
            b.layers.map((l) => l.digest),
          ),
          compressedBytes: {
            first: a.layers.reduce((s, l) => s + (l.size ?? 0), 0),
            second: b.layers.reduce((s, l) => s + (l.size ?? 0), 0),
          },
        };
      }
      const a = parseInspect(t)[0],
        b = parseInspect(other)[0];
      const diffList = (x: string[], y: string[]) => ({ added: y.filter((v) => !x.includes(v)), removed: x.filter((v) => !y.includes(v)) });
      const ea = new Map(a.env.map((e) => [e.key, e.hasValue])),
        eb = new Map(b.env.map((e) => [e.key, e.hasValue]));
      return {
        kind: "inspect",
        first: a.repoTags.concat(a.id.slice(0, 19)).filter(Boolean)[0],
        second: b.repoTags.concat(b.id.slice(0, 19)).filter(Boolean)[0],
        platform: {
          first: [a.os, a.arch, a.variant].filter(Boolean).join("/"),
          second: [b.os, b.arch, b.variant].filter(Boolean).join("/"),
        },
        user: { first: a.user || "(root)", second: b.user || "(root)" },
        command: { first: a.cmd, second: b.cmd, entrypointFirst: a.entrypoint, entrypointSecond: b.entrypoint },
        exposedPorts: diffList(a.ports, b.ports),
        environmentNames: diffList([...ea.keys()], [...eb.keys()]),
        layers: common(a.layers, b.layers),
        sizeBytes: { first: a.size, second: b.size },
        labelsChanged: unique([...Object.keys(a.labels), ...Object.keys(b.labels)]).filter((k) => a.labels[k] !== b.labels[k]),
      };
    },
  }),
  "docker-image-architecture-inspector": mk({
    kh: "កម្មវិធីពិនិត្យស្ថាបត្យកម្មរូបភាព Docker",
    ov: [
      "Reads the platforms of an image from inspect JSON, an image index, or plain os/arch lines, and tells for a host you choose whether each runs natively, through emulation (QEMU or Rosetta) or not at all.",
      "អានប្រព័ន្ធនៃរូបភាពពី JSON inspect image index ឬបន្ទាត់ os/arch ធម្មតា ហើយប្រាប់សម្រាប់ម៉ាស៊ីនដែលអ្នកជ្រើសថាតើនីមួយៗរត់ដោយធម្មជាតិ តាមការក្លែងធ្វើ (QEMU ឬ Rosetta) ឬមិនអាចរត់ទាល់តែសោះ។",
    ],
    use: [
      "Use it to understand 'exec format error' or platform mismatch warnings on Apple silicon and ARM servers.",
      "ប្រើដើម្បីយល់ 'exec format error' ឬការព្រមានមិនត្រូវគ្នាប្រព័ន្ធលើ Apple silicon និងម៉ាស៊ីនបម្រើ ARM។",
    ],
    lim: limit(
      "Emulation support depends on how binfmt/QEMU or Rosetta is set up on the host; the result is a rule, not a test. Emulated containers are much slower.",
      "ការគាំទ្រការក្លែងធ្វើអាស្រ័យលើការរៀបចំ binfmt/QEMU ឬ Rosetta លើម៉ាស៊ីន៖ លទ្ធផលជាច្បាប់ មិនមែនការសាកល្បងទេ។ container ដែលក្លែងធ្វើយឺតជាងច្រើន។",
      ["pasted"],
    ),
    opts: [
      se(
        "host",
        ["linux/amd64", "linux/arm64", "windows/amd64", "darwin/arm64"],
        "linux/arm64",
        "Platform of the machine that will run the image (macOS runs Linux containers in a Linux VM: choose its architecture).",
        "ប្រព័ន្ធនៃម៉ាស៊ីនដែលនឹងរត់រូបភាព (macOS រត់ container Linux ក្នុង VM Linux៖ ជ្រើសស្ថាបត្យកម្មរបស់វា)។",
      ),
    ],
    s: [
      { input: "linux/amd64\nlinux/arm64/v8\nwindows/amd64", host: "linux/arm64" },
      {
        input: JSON.stringify({
          schemaVersion: 2,
          manifests: [{ digest: "sha256:" + "a".repeat(64), size: 1, platform: { os: "linux", architecture: "amd64" } }],
        }),
        host: "linux/arm64",
      },
    ],
    rel: ["docker-image-platform-validator", "docker-image-multi-architecture-build-generator", "docker-image-manifest-viewer"],
    refs: [...REFS, "buildkit"],
    run: (o, t) => {
      const txt = requireText(t, "platforms or JSON");
      let list: string[];
      if (txt.trimStart().startsWith("{") || txt.trimStart().startsWith("[")) {
        try {
          list = parseManifest(txt)
            .manifests.map((d) => [d.platform?.os, d.platform?.arch, d.platform?.variant].filter(Boolean).join("/"))
            .filter(Boolean);
        } catch {
          list = [];
        }
        if (list.length === 0) list = parseInspect(txt).map((i) => [i.os, i.arch, i.variant].filter(Boolean).join("/"));
      } else list = lines(txt);
      const host = o.str("host", "linux/arm64") ?? "linux/arm64";
      const hostArch = host.split("/")[1];
      return {
        host,
        platforms: list.map((p) => {
          const n = normalizePlatform(p).value;
          const [os, arch] = n.split("/");
          const sameOs = host.startsWith(`${os}/`);
          const verdict = !sameOs
            ? `not runnable: a ${os} image needs a ${os} host`
            : arch === hostArch || (arch === "arm" && hostArch === "arm64")
              ? "runs natively"
              : PLATFORMS.has(n)
                ? "runs only with emulation (QEMU/binfmt, or Rosetta on Apple silicon for amd64): slower"
                : "unknown platform";
          return { platform: n, verdict };
        }),
        nativeAvailable: list.some((p) => normalizePlatform(p).value.split("/")[1] === hostArch),
      };
    },
  }),
  "docker-image-platform-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ប្រព័ន្ធរូបភាព Docker",
    ov: [
      "Validates platform strings (os/arch[/variant]) for --platform, normalises aliases such as x86_64 to amd64 and aarch64 to arm64, and points out variants that are required (arm/v7) or unusual.",
      "ផ្ទៀងផ្ទាត់ chain ប្រព័ន្ធ (os/arch[/variant]) សម្រាប់ --platform ធ្វើឲ្យឈ្មោះក្លែងដូចជា x86_64 ទៅ amd64 និង aarch64 ទៅ arm64 ធម្មតា ហើយចង្អុលបង្ហាញ variant ដែលត្រូវការ (arm/v7) ឬមិនធម្មតា។",
    ],
    use: ["Use it before passing --platform to docker run, pull or buildx.", "ប្រើមុនបញ្ជូន --platform ទៅ docker run pull ឬ buildx។"],
    lim: limit(
      "The list holds the platforms Docker commonly documents; a valid string can still be absent from a given image.",
      "បញ្ជីមានប្រព័ន្ធដែល Docker កត់ត្រាជាទូទៅ៖ chain ត្រឹមត្រូវអាចនៅតែមិនមានក្នុងរូបភាពជាក់លាក់។",
      ["static"],
    ),
    s: [{ input: "linux/amd64\nlinux/x86_64\nlinux/aarch64\nlinux/arm" }, { input: "windows/amd64\nlinux/arm/v7\nplan9/mips" }],
    rel: ["docker-image-architecture-inspector", "docker-image-multi-architecture-build-generator", "docker-pull-command-generator"],
    refs: ["buildkit", ...REFS],
    run: (_o, t) => ({
      platforms: lines(requireText(t, "platform")).map((p) => {
        const n = normalizePlatform(p);
        const known = PLATFORMS.has(n.value);
        const notes: string[] = [];
        if (n.changed) notes.push(`write ${n.value} (aliases are not accepted by every tool)`);
        if (n.value === "linux/arm") notes.push("add the variant: linux/arm/v7 or linux/arm/v6");
        if (n.value === "linux/arm64/v8") notes.push("arm64 does not need /v8 (it is the default variant)");
        return { input: clip(p, 60), normalized: n.value, known: known || n.value === "linux/arm64", notes };
      }),
    }),
  }),
  "docker-image-multi-architecture-build-generator": mk({
    kh: "កម្មវិធីបង្កើត Build រូបភាពពហុស្ថាបត្យកម្ម Docker",
    ov: [
      "Generates the commands to build and push a multi-platform image with Buildx: create a docker-container builder, build for the chosen platforms with an optional registry cache, push the manifest list and inspect the result. Installing QEMU emulators needs a privileged helper and is only included when you tick it.",
      "បង្កើតពាក្យបញ្ជាដើម្បី build និង push រូបភាពពហុប្រព័ន្ធជាមួយ Buildx៖ បង្កើត builder docker-container build សម្រាប់ប្រព័ន្ធដែលបានជ្រើស ជាមួយ registry cache ជាជម្រើស push បញ្ជី manifest និងពិនិត្យលទ្ធផល។ ការដំឡើង QEMU emulator ត្រូវការ helper ឯកសិទ្ធិ ហើយត្រូវបានរួមបញ្ចូលតែពេលអ្នកធីកប៉ុណ្ណោះ។",
    ],
    use: [
      "Use it for CI or a laptop that builds amd64 and arm64 images in one go.",
      "ប្រើសម្រាប់ CI ឬកុំព្យូទ័រយួរដៃដែល build រូបភាព amd64 និង arm64 ក្នុងពេលតែមួយ។",
    ],
    lim: GEN,
    input: false,
    opts: [
      O.shell,
      O.multiline,
      tx("image", "ghcr.io/example/app:1.0.0", "Image name and tag to push.", "ឈ្មោះរូបភាព និង tag ដែលត្រូវ push។"),
      tx("platforms", "linux/amd64,linux/arm64", "Platforms, separated by commas.", "ប្រព័ន្ធ បំបែកដោយសញ្ញាក្បៀស។"),
      tx("context", ".", "Build context.", "context របស់ build។"),
      tx("file", "", "Dockerfile path (empty: Dockerfile).", "ផ្លូវ Dockerfile (ទទេ៖ Dockerfile)។"),
      tx("builder", "multiarch", "Name of the buildx builder to create.", "ឈ្មោះ buildx builder ដែលត្រូវបង្កើត។"),
      bo("cache", true, "Use a registry cache (image:buildcache).", "ប្រើ registry cache (image:buildcache)។"),
      bo(
        "qemu",
        false,
        "Include the tonistiigi/binfmt installer (runs a privileged container once; needed only on hosts without emulation).",
        "រួមបញ្ចូលកម្មវិធីដំឡើង tonistiigi/binfmt (រត់ container ឯកសិទ្ធិម្តង៖ ត្រូវការតែលើម៉ាស៊ីនដែលគ្មានការក្លែងធ្វើ)។",
      ),
    ],
    s: [
      {
        image: "ghcr.io/example/app:1.0.0",
        platforms: "linux/amd64,linux/arm64",
        context: ".",
        file: "",
        builder: "multiarch",
        cache: true,
        qemu: false,
      },
      {
        image: "registry.example.com/team/api:2.1",
        platforms: "linux/amd64,linux/arm64,linux/arm/v7",
        context: "./api",
        file: "api/Dockerfile",
        builder: "ci",
        cache: false,
        qemu: true,
        shell: "powershell",
      },
    ],
    rel: ["docker-buildx-command-generator", "docker-image-platform-validator", "docker-image-manifest-generator"],
    refs: ["buildkit", "build-cache", ...REFS],
    run: (o) => {
      const shell = o.choice("shell", SHELL, "bash");
      const image = (o.str("image", "") ?? "").trim();
      const r = parseImageRef(image);
      if (r.issues.length || !r.tag) fail("badInput", { message: r.issues[0] ?? "give the image with a tag (name:tag)" });
      const plats = (o.str("platforms", "") ?? "")
        .split(",")
        .map((p) => normalizePlatform(p.trim()).value)
        .filter(Boolean);
      for (const p of plats) if (!PLATFORMS.has(p)) fail("badInput", { message: `unknown platform ${clip(p, 30)}` });
      if (plats.length === 0) fail("emptyInput", { name: "platform" });
      const b = (o.str("builder", "multiarch") ?? "multiarch").trim();
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(b)) fail("badInput", { message: "bad builder name" });
      const ml = o.bool("multiline", true);
      const out_: string[] = [...need(shell, "Log in to the registry first: docker login ... --password-stdin")];
      if (o.bool("qemu", false))
        out_.push(
          ...need(shell, "WARNING: this runs a privileged container once to register emulators (binfmt_misc)"),
          joinCommand(["docker", "run", "--privileged", "--rm", "tonistiigi/binfmt", "--install", "all"], shell, false),
        );
      out_.push(joinCommand(["docker", "buildx", "create", "--name", b, "--driver", "docker-container", "--use"], shell, false));
      const cacheRef = `${r.repository ? image.slice(0, image.lastIndexOf(":")) : image}:buildcache`;
      out_.push(
        joinCommand(
          [
            "docker",
            "buildx",
            "build",
            "--platform",
            plats.join(","),
            "--tag",
            image,
            ...((o.str("file", "") ?? "").trim() ? ["--file", (o.str("file", "") ?? "").trim()] : []),
            ...(o.bool("cache", true)
              ? ["--cache-from", `type=registry,ref=${cacheRef}`, "--cache-to", `type=registry,ref=${cacheRef},mode=max`]
              : []),
            "--push",
            (o.str("context", ".") ?? ".").trim() || ".",
          ],
          shell,
          ml,
        ),
        joinCommand(["docker", "buildx", "imagetools", "inspect", image], shell, false),
      );
      return out(out_.join(nl(shell)), shell === "bash" ? "multiarch.sh" : shell === "powershell" ? "multiarch.ps1" : "multiarch.cmd");
    },
  }),
  "docker-image-tag-comparison": mk({
    kh: "កម្មវិធីប្រៀបធៀប Tag រូបភាព Docker",
    ov: [
      "Compares two lists of tags (for example from two registries or two dates): tags only in one list, shared tags, SemVer ordering with the highest version, and floating tags that need a digest to be compared.",
      "ប្រៀបធៀបបញ្ជី tag ពីរ (ឧទាហរណ៍ពី registry ពីរ ឬកាលបរិច្ឆេទពីរ)៖ tag តែក្នុងបញ្ជីមួយ tag ចែករំលែក ការតម្រៀប SemVer ជាមួយកំណែខ្ពស់បំផុត និង tag អណ្តែតដែលត្រូវការ digest ដើម្បីប្រៀបធៀប។",
    ],
    use: [
      "Use it to see which versions a mirror is missing or which release is newest.",
      "ប្រើដើម្បីមើលថាកំណែណាដែល mirror បាត់ ឬការចេញផ្សាយណាថ្មីបំផុត។",
    ],
    lim: limit(
      "Only names are compared: two equal tag names can point to different images (use the digest), and a tag that is not SemVer cannot be ordered.",
      "មានតែឈ្មោះប៉ុណ្ណោះត្រូវបានប្រៀបធៀប៖ ឈ្មោះ tag ស្មើគ្នាពីរអាចចង្អុលទៅរូបភាពផ្សេងគ្នា (ប្រើ digest) ហើយ tag ដែលមិនមែន SemVer មិនអាចតម្រៀបបានទេ។",
      ["pasted"],
    ),
    opts: [ta("other", "The second tag list, one per line.", "បញ្ជី tag ទីពីរ មួយក្នុងមួយបន្ទាត់។")],
    s: [
      { input: "1.0.0\n1.1.0\n1.2.0-rc.1\nlatest", other: "1.0.0\n1.1.0\n1.1.1\nstable" },
      { input: "v2.0.0\nv10.0.0\nv9.1.0", other: "v2.0.0" },
    ],
    rel: ["docker-image-tag-validator", "docker-image-tag-generator", "docker-registry-image-tag-viewer"],
    refs: REFS,
    run: (o, t) => {
      const a = unique(lines(requireText(t, "tag")));
      const b = unique(lines(o.str("other", "", false, null, 2_000_000) ?? ""));
      if (b.length === 0) fail("emptyInput", { name: "second tag list" });
      const sort = (x: string[]): string[] => x.filter((v) => semver(v)).sort((p, q) => compareSemver(q, p) ?? 0);
      const fl = (x: string[]): string[] => x.filter((v) => !semver(v));
      return {
        first: a.length,
        second: b.length,
        onlyInFirst: a.filter((x) => !b.includes(x)),
        onlyInSecond: b.filter((x) => !a.includes(x)),
        shared: a.filter((x) => b.includes(x)),
        semverFirst: sort(a),
        semverSecond: sort(b),
        highest: { first: sort(a)[0] ?? null, second: sort(b)[0] ?? null },
        notSemver: unique([...fl(a), ...fl(b)]),
        note: "tags that are not SemVer (latest, stable, ...) move over time: compare their digests",
      };
    },
  }),
  "docker-image-dependency-analyzer": mk({
    kh: "កម្មវិធីវិភាគ Dependency រូបភាព Docker",
    ov: [
      "Lists what a Dockerfile depends on: base images and the stages that build on each other, COPY --from sources, OS packages installed with apt-get or apk (and whether they are version-pinned), Python and Node packages, and files downloaded by URL.",
      "រាយអ្វីដែល Dockerfile ពឹងផ្អែក៖ រូបភាពមូលដ្ឋាន និងដំណាក់កាលដែលពឹងលើគ្នា ប្រភព COPY --from កញ្ចប់ OS ដែលដំឡើងដោយ apt-get ឬ apk (និងថាតើវាត្រូវបានខ្ទាស់កំណែឬអត់) កញ្ចប់ Python និង Node និងឯកសារដែលទាញតាម URL។",
    ],
    use: ["Use it to see the supply chain of an image before you scan or pin it.", "ប្រើដើម្បីមើលខ្សែសង្វាក់ផ្គត់ផ្គង់នៃរូបភាពមុនស្កេន ឬខ្ទាស់វា។"],
    lim: limit(
      "Package names are read from the command text; packages pulled in by requirements files, lock files or package dependencies are not expanded and no version is looked up.",
      "ឈ្មោះកញ្ចប់ត្រូវបានអានពីអត្ថបទពាក្យបញ្ជា៖ កញ្ចប់ដែលទាញដោយឯកសារ requirements ឯកសារ lock ឬ dependency របស់កញ្ចប់មិនត្រូវបានពង្រីកទេ ហើយគ្មានកំណែណាត្រូវបានស្វែងរកទេ។",
      ["static"],
    ),
    s: [{ input: DF }, { input: DF2 }],
    rel: ["docker-image-base-image-analyzer", "dockerfile-dependency-analyzer", "docker-image-optimization-advisor"],
    refs: ["dockerfile-reference", "dockerfile-best-practices"],
    run: (_o, t) => {
      const df = parseDockerfile(requireText(t, "Dockerfile"));
      const pk: { manager: string; name: string; pinned: boolean }[] = [];
      const urls: string[] = [];
      const copies: { stage: number; from: string }[] = [];
      for (const ins of allInstructions(df)) {
        if (ins.cmd === "COPY") {
          const f = flagOf(ins, "from");
          if (f) copies.push({ stage: ins.stage, from: f });
        }
        if (ins.cmd === "ADD")
          for (const s of copyWords(ins).sources) if (/^https?:/.test(s)) urls.push(s.replace(/\/\/[^/@]*@/, "//***@"));
        if (ins.cmd !== "RUN") continue;
        for (const seg of shellSegments(commandText(ins))) {
          const w = seg.split(/\s+/).filter(Boolean);
          const i = w.findIndex((x) => x === "install" || x === "add");
          if (i < 0) continue;
          const tool = w[0] === "sudo" ? w[1] : w[0];
          const manager =
            tool === "apt-get" || tool === "apt"
              ? "apt"
              : tool === "apk"
                ? "apk"
                : tool === "pip" || tool === "pip3"
                  ? "pip"
                  : tool === "npm" || tool === "yarn"
                    ? "npm"
                    : tool === "dnf" || tool === "yum"
                      ? "dnf"
                      : "";
          if (!manager) continue;
          for (const x of w.slice(i + 1)) {
            if (x.startsWith("-") || x.startsWith("$") || (x.includes("/") && manager !== "npm") || x === "&&") continue;
            pk.push({
              manager,
              name: x.replace(/[=<>~].*$/, ""),
              pinned:
                manager === "apt"
                  ? x.includes("=")
                  : manager === "pip"
                    ? /==/.test(x)
                    : manager === "apk"
                      ? /[=~]/.test(x)
                      : manager === "npm"
                        ? /@\d/.test(x)
                        : /-\d/.test(x),
            });
          }
        }
        for (const m of commandText(ins).matchAll(/(?:curl|wget)\b[^|;&]*?(https?:\/\/[^\s'"|;&]+)/g))
          urls.push(m[1].replace(/\/\/[^/@]*@/, "//***@"));
      }
      return {
        stages: df.stages.map((s, i) => ({ index: i, name: s.name || null, base: s.base })),
        bases: resolveBases(df).map((b) => ({ image: b.image, stageReference: b.isStage, pinnedByDigest: b.ref?.digest ? true : false })),
        copyFromStages: copies,
        packages: pk,
        unpinnedPackages: pk.filter((p) => !p.pinned).length,
        downloads: unique(urls),
      };
    },
  }),
  "docker-image-base-image-analyzer": mk({
    kh: "កម្មវិធីវិភាគរូបភាពមូលដ្ឋាន Docker",
    ov: [
      "Reviews the base images in a Dockerfile: official or not, tag or digest pinning, floating tags, and the family (Alpine with musl, Debian/Ubuntu with glibc, slim, distroless, scratch, Windows) with what each choice means for compatibility and size.",
      "ពិនិត្យរូបភាពមូលដ្ឋានក្នុង Dockerfile៖ ផ្លូវការឬអត់ ការខ្ទាស់ tag ឬ digest tag អណ្តែត និងគ្រួសារ (Alpine ជាមួយ musl Debian/Ubuntu ជាមួយ glibc slim distroless scratch Windows) ជាមួយអ្វីដែលជម្រើសនីមួយៗមានន័យសម្រាប់ភាពឆបគ្នា និងទំហំ។",
    ],
    use: ["Use it before choosing or changing a FROM line.", "ប្រើមុនជ្រើសរើស ឬផ្លាស់ប្តូរបន្ទាត់ FROM។"],
    lim: limit(
      "No registry is contacted: tag age, vulnerabilities and end-of-life dates are not known here, so check them with your scanner (for example docker scout) and the distribution's own lifecycle page.",
      "គ្មាន registry ត្រូវបានទាក់ទងទេ៖ អាយុ tag ភាពងាយរងគ្រោះ និងកាលបរិច្ឆេទផុតកំណត់មិនត្រូវបានដឹងទីនេះទេ ដូច្នេះសូមពិនិត្យជាមួយឧបករណ៍ស្កេនរបស់អ្នក (ឧទាហរណ៍ docker scout) និងទំព័រវដ្តជីវិតរបស់ distribution។",
      ["static"],
    ),
    s: [{ input: DF }, { input: DF2 }],
    rel: ["docker-image-dependency-analyzer", "dockerfile-base-image-extractor", "docker-image-optimization-advisor"],
    refs: ["dockerfile-best-practices", "docker-scout", "docker-hub"],
    run: (_o, t) => ({
      bases: resolveBases(parseDockerfile(requireText(t, "Dockerfile"))).map((b) => {
        const r = b.ref;
        const tag = r?.tag ?? "";
        const family = /alpine/.test(b.image)
          ? "Alpine (musl libc, small, some glibc binaries will not run)"
          : /distroless/.test(b.image)
            ? "distroless (no shell or package manager, very small attack surface)"
            : /ubi|rhel|centos|rocky|alma/.test(b.image)
              ? "Red Hat family (glibc, dnf)"
              : /ubuntu/.test(b.image)
                ? "Ubuntu (glibc, apt)"
                : /debian|bookworm|bullseye|buster|trixie/.test(b.image)
                  ? "Debian (glibc, apt)"
                  : /nanoserver|servercore|windows/.test(b.image)
                    ? "Windows container (needs a Windows host)"
                    : /busybox/.test(b.image)
                      ? "BusyBox (tiny, limited tools)"
                      : b.isScratch
                        ? "scratch (empty: static binaries only)"
                        : "unknown family";
        const notes: string[] = [];
        if (b.isStage) notes.push("builds on an earlier stage");
        if (r && r.implicitLatest) notes.push("no tag: resolves to :latest");
        if (tag === "latest") notes.push("floating tag latest");
        if (r && !r.digest && !b.isStage && !b.isScratch) notes.push("not pinned by digest (tags can be re-pushed)");
        if (/slim/.test(tag)) notes.push("slim variant: fewer build tools than the full image");
        if (b.unresolved.length) notes.push(`uses variables that are not resolved: ${b.unresolved.join(", ")}`);
        return {
          stage: b.stage.name || b.stage.index,
          image: b.image,
          official: r ? r.isHub && !r.repository.includes("/") : null,
          registry: r?.domain ?? null,
          tag: tag || null,
          digestPinned: Boolean(r?.digest),
          family: b.isStage ? "an earlier stage" : family,
          notes,
        };
      }),
    }),
  }),
};
