/* Docker Tools: Dockerfile generators and the editor. Every output is a complete, valid Dockerfile (or instruction) that the shared parser re-reads in the tests. */
import { tokenizeWords } from "./dockerfile-more-p2";
import { dockerfileMorePart1 } from "./dockerfile-more-p2";
import { clip } from "../core/docker-common";
import { printDockerfile, resolveBases, type Instruction } from "../core/dockerfile";
import { labelLine, OCI_LABELS } from "../core/dockerfile-gen";
import { limit, mk, se, tx, type DockerTool } from "../core/kit";
import { fail } from "../core/errors";
import { out } from "../core/spec";
import { REFS, parse } from "./dockerfile-more-p1";
export * from "./dockerfile-more-p1";
export * from "./dockerfile-more-p2";

export const dockerfileMore: Record<string, DockerTool> = {
  ...dockerfileMorePart1,
  "dockerfile-label-generator": mk({
    kh: "កម្មវិធីបង្កើត LABEL របស់ Dockerfile",
    ov: [
      "Writes a LABEL instruction with the standard OCI image annotations (title, description, version, authors, source, licenses...) and any extra key=value labels, quoted correctly.",
      "សរសេរពាក្យបញ្ជា LABEL ជាមួយចំណារពន្យល់រូបភាព OCI ស្តង់ដារ (title description version authors source licenses...) និង label key=value បន្ថែម ដោយដាក់សញ្ញាសម្រង់ត្រឹមត្រូវ។",
    ],
    use: [
      "Use it so registries and scanners can show who built an image, from which source, under which licence.",
      "ប្រើដើម្បីឲ្យ registry និងឧបករណ៍ស្កេនអាចបង្ហាញអ្នក build រូបភាព ពីប្រភពណា និងក្រោមអាជ្ញាបណ្ណអ្វី។",
    ],
    lim: limit(
      "Labels are free text: nothing checks that the licence id, URL or version is true. Do not put secrets in labels; they are visible in docker inspect.",
      "Label ជាអត្ថបទសេរី៖ គ្មានអ្វីពិនិត្យថាលេខសម្គាល់អាជ្ញាបណ្ណ URL ឬកំណែជាការពិតទេ។ កុំដាក់ព័ត៌មានសម្ងាត់ក្នុង label វាអាចមើលឃើញក្នុង docker inspect។",
      ["generated"],
    ),
    opts: [
      tx("title", "myapp", "org.opencontainers.image.title", "org.opencontainers.image.title (ឈ្មោះរូបភាព)"),
      tx("description", "", "org.opencontainers.image.description", "org.opencontainers.image.description (ការពិពណ៌នា)"),
      tx("version", "1.0.0", "org.opencontainers.image.version", "org.opencontainers.image.version (កំណែ)"),
      tx("authors", "", "org.opencontainers.image.authors", "org.opencontainers.image.authors (អ្នកនិពន្ធ)"),
      tx("source", "", "org.opencontainers.image.source (repository URL)", "org.opencontainers.image.source (URL ប្រភព repository)"),
      tx("licenses", "", "org.opencontainers.image.licenses (SPDX id such as MIT)", "org.opencontainers.image.licenses (SPDX id ដូចជា MIT)"),
    ],
    s: [
      { input: "com.example.team=platform", title: "myapp", version: "2.1.0", source: "https://github.com/example/myapp", licenses: "MIT" },
      { input: "com.example.team=platform\ncom.example.tier=backend", title: "api", description: "Orders API", authors: "Platform team" },
    ],
    rel: ["dockerfile-generator", "dockerfile-linter", "docker-image-metadata-viewer"],
    refs: ["oci-annotations", ...REFS],
    run: (o, text) => {
      const pairs: [string, string][] = [];
      for (const k of ["title", "description", "version", "authors", "source", "licenses"]) {
        const v = (o.str(k, "") ?? "").trim();
        if (v !== "") pairs.push([OCI_LABELS[k], v]);
      }
      for (const l of text
        .split("\n")
        .map((x) => x.trim())
        .filter((x) => x && !x.startsWith("#"))) {
        const i = l.indexOf("=");
        if (i <= 0) fail("badInput", { message: `label ${clip(l, 30)}` });
        pairs.push([l.slice(0, i).trim(), l.slice(i + 1)]);
      }
      if (pairs.length === 0) fail("badInput", { message: "empty" });
      return out(`${labelLine(pairs)}\n`, "label.Dockerfile");
    },
  }),
  "dockerfile-editor": mk({
    kh: "កម្មវិធីកែសម្រួល Dockerfile",
    ov: [
      "Applies one structured edit to a Dockerfile: change a base image, set USER or WORKDIR, add ENV, LABEL, EXPOSE or HEALTHCHECK lines, replace CMD or ENTRYPOINT, or remove every instruction of one kind. The result is re-printed in the standard format.",
      "អនុវត្តការកែសម្រួលតាមរចនាសម្ព័ន្ធមួយលើ Dockerfile៖ ប្តូររូបភាពមូលដ្ឋាន កំណត់ USER ឬ WORKDIR បន្ថែម ENV LABEL EXPOSE ឬ HEALTHCHECK ជំនួស CMD ឬ ENTRYPOINT ឬលុបពាក្យបញ្ជាទាំងអស់នៃប្រភេទមួយ។ លទ្ធផលត្រូវបានបោះពុម្ពឡើងវិញក្នុងទម្រង់ស្តង់ដារ។",
    ],
    use: [
      "Use it for quick, safe changes without hand-editing, for example bumping the base image in many stages.",
      "ប្រើសម្រាប់ការផ្លាស់ប្តូររហ័ស និងសុវត្ថិភាពដោយមិនកែដោយដៃ ឧទាហរណ៍ការបង្កើនកំណែរូបភាពមូលដ្ឋានក្នុងដំណាក់កាលច្រើន។",
    ],
    lim: limit(
      "Comments above an instruction stay with it, but free-standing comments between instructions may move. Only the final stage is edited for USER, CMD, ENTRYPOINT, EXPOSE and HEALTHCHECK unless the operation says all stages.",
      "មតិយោបល់នៅពីលើពាក្យបញ្ជានៅជាមួយវា ប៉ុន្តែមតិយោបល់ឯករាជ្យរវាងពាក្យបញ្ជាអាចផ្លាស់ទី។ មានតែដំណាក់កាលចុងក្រោយប៉ុណ្ណោះត្រូវបានកែសម្រាប់ USER CMD ENTRYPOINT EXPOSE និង HEALTHCHECK លុះត្រាតែប្រតិបត្តិការប្រាប់ថាគ្រប់ដំណាក់កាល។",
      ["static"],
    ),
    opts: [
      se(
        "operation",
        [
          "setBaseImage",
          "setUser",
          "setWorkdir",
          "addEnv",
          "addLabel",
          "addExpose",
          "setCmd",
          "setEntrypoint",
          "setHealthcheck",
          "removeInstruction",
        ],
        "setBaseImage",
        "The edit to make.",
        "ការកែសម្រួលដែលត្រូវធ្វើ។",
      ),
      tx(
        "value",
        "",
        "Value for the operation: image, user, path, KEY=value, port, command line, HEALTHCHECK arguments, or the instruction name to remove.",
        "តម្លៃសម្រាប់ប្រតិបត្តិការ៖ រូបភាព អ្នកប្រើ ផ្លូវ KEY=value ច្រក បន្ទាត់ពាក្យបញ្ជា អាគុយម៉ង់ HEALTHCHECK ឬឈ្មោះពាក្យបញ្ជាដែលត្រូវលុប។",
      ),
      tx(
        "stage",
        "",
        "Stage name or number for setBaseImage (empty: every stage that uses an image).",
        "ឈ្មោះ ឬលេខដំណាក់កាលសម្រាប់ setBaseImage (ទទេ៖ គ្រប់ដំណាក់កាលដែលប្រើរូបភាព)។",
      ),
    ],
    s: [
      {
        input: 'FROM node:20 AS build\nRUN npm ci\nFROM node:20-alpine\nCMD ["node", "a.js"]',
        operation: "setBaseImage",
        value: "node:22",
      },
      { input: 'FROM alpine:3.20\nCMD ["sh"]', operation: "addEnv", value: "TZ=UTC" },
    ],
    rel: ["dockerfile-formatter", "dockerfile-linter", "dockerfile-generator"],
    refs: REFS,
    run: (o, text) => {
      const df = parse(text);
      const op = o.str("operation", "setBaseImage") ?? "setBaseImage";
      const value = (o.str("value", "") ?? "").trim();
      if (value === "") fail("badInput", { message: "value" });
      const last = df.stages[df.stages.length - 1];
      if (!last) fail("badInput", { message: "no FROM" });
      const mkIns = (cmd: string, args: string, json: string[] | null = null): Instruction => ({
        cmd,
        args: json ? JSON.stringify(json) : args,
        flags: [],
        json,
        badJson: false,
        heredocs: [],
        line: 0,
        endLine: 0,
        comments: [],
        stage: last.index,
      });
      const wordsOf = (v: string): string[] => tokenizeWords(v);
      if (op === "setBaseImage") {
        const want = (o.str("stage", "") ?? "").trim();
        const bases = resolveBases(df);
        for (const b of bases) {
          if (b.isStage || b.isScratch) continue;
          if (want !== "" && b.stage.name !== want && String(b.stage.index) !== want) continue;
          b.stage.from.args = b.stage.from.args.replace(b.stage.base, value);
          b.stage.base = value;
        }
      } else {
        const rm = (c: string): void => {
          last.instructions = last.instructions.filter((i) => i.cmd !== c);
        };
        if (op === "setUser") {
          rm("USER");
          last.instructions.push(mkIns("USER", value));
        } else if (op === "setWorkdir") {
          last.instructions.unshift(mkIns("WORKDIR", value));
        } else if (op === "addEnv")
          last.instructions.splice(
            Math.max(
              0,
              last.instructions.findIndex((i) => ["CMD", "ENTRYPOINT"].includes(i.cmd)),
            ),
            0,
            mkIns("ENV", value),
          );
        else if (op === "addLabel") last.instructions.push(mkIns("LABEL", value));
        else if (op === "addExpose") last.instructions.push(mkIns("EXPOSE", value));
        else if (op === "setCmd") {
          rm("CMD");
          last.instructions.push(mkIns("CMD", "", wordsOf(value)));
        } else if (op === "setEntrypoint") {
          rm("ENTRYPOINT");
          last.instructions.push(mkIns("ENTRYPOINT", "", wordsOf(value)));
        } else if (op === "setHealthcheck") {
          rm("HEALTHCHECK");
          last.instructions.push(mkIns("HEALTHCHECK", value));
        } else if (op === "removeInstruction") {
          const c = value.toUpperCase();
          for (const s of df.stages) s.instructions = s.instructions.filter((i) => i.cmd !== c);
          df.globalArgs = df.globalArgs.filter((i) => i.cmd !== c);
        }
      }
      df.instructions = [...df.globalArgs, ...df.stages.flatMap((s) => [s.from, ...s.instructions])];
      return out(printDockerfile(df, { wrapRun: false }), "Dockerfile", { operation: op });
    },
  }),
};
