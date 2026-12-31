/* Docker Tools: troubleshooting tools that read inspect JSON or generate scripts and reports. */
import { dur, num, obj, parseInspect, renderFindings, scan, str, ALL_RULES } from "../core/c-diag";
import {
  bo,
  docLines,
  host,
  ident,
  inputD,
  invalid,
  lim,
  lines,
  nu,
  pick,
  port,
  redact,
  shellOpt,
  tool,
  tx,
  type DockerTool,
  type Pair,
} from "../core/c-kit";
import { Script, type Flavor } from "../core/c-script";
import { out } from "../core/spec";

// ------------------------------------------------------------------------------------------------- exit codes
const SIGNALS: Record<number, string> = {
  1: "SIGHUP",
  2: "SIGINT",
  3: "SIGQUIT",
  4: "SIGILL",
  6: "SIGABRT",
  7: "SIGBUS",
  8: "SIGFPE",
  9: "SIGKILL",
  11: "SIGSEGV",
  13: "SIGPIPE",
  14: "SIGALRM",
  15: "SIGTERM",
};
const CODES: Record<number, [Pair, Pair, Pair]> = {
  0: [
    ["success", "ជោគជ័យ"],
    [
      "The process finished successfully. A container that exits 0 completed its job.",
      "ដំណើរការបានបញ្ចប់ដោយជោគជ័យ។ container ដែលចេញ 0 បានបញ្ចប់ការងារ។",
    ],
    ["Normal for one-shot jobs. A service should keep a foreground process.", "ធម្មតាសម្រាប់ការងារម្តង។ service គួររក្សាដំណើរការនៅផ្ទៃមុខ។"],
  ],
  1: [
    ["general error", "កំហុសទូទៅ"],
    [
      "The application exited with an error. Docker adds nothing: the program decided.",
      "កម្មវិធីចេញដោយមានកំហុស។ Docker មិនបន្ថែមអ្វីទេ៖ កម្មវិធីបានសម្រេច។",
    ],
    ["Read docker logs NAME.", "អាន docker logs NAME។"],
  ],
  2: [
    ["misuse / usage error", "កំហុសក្នុងការប្រើប្រាស់"],
    [
      "Many programs and shells use 2 for wrong arguments or a syntax error in a script.",
      "កម្មវិធី និង shell ជាច្រើនប្រើ 2 សម្រាប់អាគុយម៉ង់ខុស ឬកំហុសវាក្យសម្ព័ន្ធក្នុងស្គ្រីប។",
    ],
    ["Check CMD/ENTRYPOINT arguments and the script syntax.", "ពិនិត្យអាគុយម៉ង់ CMD/ENTRYPOINT និងវាក្យសម្ព័ន្ធស្គ្រីប។"],
  ],
  125: [
    ["docker run failed", "docker run បរាជ័យ"],
    [
      "The Docker daemon could not run the container (invalid flag, daemon error).",
      "Docker daemon មិនអាចដំណើរការ container (ទង់មិនត្រឹមត្រូវ កំហុស daemon)។",
    ],
    ["Read the error printed by docker run itself, and docker run --help.", "អានកំហុសដែល docker run បោះពុម្ពខ្លួនឯង និង docker run --help។"],
  ],
  126: [
    ["command not executable", "មិនអាចប្រតិបត្តិពាក្យបញ្ជាបាន"],
    [
      "The command exists but cannot be executed: missing execute permission, wrong format, or it is a directory.",
      "ពាក្យបញ្ជាមាន ប៉ុន្តែមិនអាចប្រតិបត្តិ៖ ខ្វះសិទ្ធិប្រតិបត្តិ ទម្រង់ខុស ឬជាថត។",
    ],
    ["chmod +x the file (or COPY --chmod=755).", "chmod +x ឯកសារ (ឬ COPY --chmod=755)។"],
  ],
  127: [
    ["command not found", "រកពាក្យបញ្ជាមិនឃើញ"],
    [
      "The command in CMD or ENTRYPOINT does not exist in the image or is not on PATH.",
      "ពាក្យបញ្ជាក្នុង CMD ឬ ENTRYPOINT មិនមានក្នុង image ឬមិនស្ថិតលើ PATH។",
    ],
    [
      "docker run --rm --entrypoint sh IMAGE -c 'which CMD'. Check multi-stage COPY and CRLF line endings.",
      "docker run --rm --entrypoint sh IMAGE -c 'which CMD'។ ពិនិត្យ COPY multi-stage និងចុងបន្ទាត់ CRLF។",
    ],
  ],
  128: [
    ["invalid exit argument", "អាគុយម៉ង់របស់ exit មិនត្រឹមត្រូវ"],
    ["Rarely seen: an invalid argument to exit.", "កម្រឃើញ៖ អាគុយម៉ង់មិនត្រឹមត្រូវទៅ exit។"],
    ["Check the entrypoint script.", "ពិនិត្យស្គ្រីប entrypoint។"],
  ],
  134: [
    ["SIGABRT (128+6)", "SIGABRT (128+6)"],
    [
      "The program called abort(): a failed assertion, a glibc 'double free' or similar.",
      "កម្មវិធីហៅ abort()៖ assertion បរាជ័យ 'double free' របស់ glibc ឬស្រដៀងគ្នា។",
    ],
    [
      "Read the lines before the crash in docker logs; check native libraries and musl vs glibc.",
      "អានបន្ទាត់មុនការគាំងក្នុង docker logs៖ ពិនិត្យបណ្ណាល័យ native និង musl ធៀប glibc។",
    ],
  ],
  137: [
    ["SIGKILL (128+9)", "SIGKILL (128+9)"],
    [
      "The process was killed: the kernel OOM killer (memory limit), docker kill, or docker stop after its timeout expired.",
      "ដំណើរការត្រូវបានសម្លាប់៖ OOM killer របស់ kernel (ដែនកំណត់អង្គចងចាំ) docker kill ឬ docker stop បន្ទាប់ពី timeout ផុត។",
    ],
    [
      "docker inspect --format '{{.State.OOMKilled}}' NAME. true means memory; false means a stop timeout or kill: handle SIGTERM and use exec-form CMD.",
      "docker inspect --format '{{.State.OOMKilled}}' NAME។ true មានន័យថាអង្គចងចាំ៖ false មានន័យថា timeout នៃការបញ្ឈប់ ឬ kill៖ ដោះស្រាយ SIGTERM ហើយប្រើ CMD exec form។",
    ],
  ],
  139: [
    ["SIGSEGV (128+11)", "SIGSEGV (128+11)"],
    [
      "Segmentation fault: a crash in native code, often a binary built for another libc or architecture, or a bad native module.",
      "Segmentation fault៖ ការគាំងក្នុងកូដ native ជាញឹកញាប់ binary ដែល build សម្រាប់ libc ឬ architecture ផ្សេង ឬម៉ូឌុល native អាក្រក់។",
    ],
    [
      "Rebuild native modules inside the same base image; check musl vs glibc and --platform.",
      "Rebuild ម៉ូឌុល native ក្នុង base image ដូចគ្នា៖ ពិនិត្យ musl ធៀប glibc និង --platform។",
    ],
  ],
  141: [
    ["SIGPIPE (128+13)", "SIGPIPE (128+13)"],
    [
      "The process wrote to a closed pipe (for example a command piped into head).",
      "ដំណើរការសរសេរទៅ pipe ដែលបានបិទ (ឧទាហរណ៍ពាក្យបញ្ជាដែល pipe ទៅ head)។",
    ],
    ["Usually harmless in scripts; handle the closed pipe or ignore it.", "ជាធម្មតាមិនបង្កគ្រោះថ្នាក់ក្នុងស្គ្រីប៖ ដោះស្រាយ pipe ដែលបិទ ឬមិនអើពើ។"],
  ],
  143: [
    ["SIGTERM (128+15)", "SIGTERM (128+15)"],
    [
      "The process received the polite stop signal (docker stop, Compose down, orchestrator). Many runtimes (JVM, Node without a handler) report 143 for a normal shutdown.",
      "ដំណើរការទទួលសញ្ញាបញ្ឈប់ដោយសុភាព (docker stop, Compose down, orchestrator)។ runtime ជាច្រើន (JVM, Node ដោយគ្មាន handler) រាយការណ៍ 143 សម្រាប់ការបិទធម្មតា។",
    ],
    [
      "Normally not an error. If it was not you who stopped it, look at who sent the signal (orchestrator, health check, another script).",
      "ជាធម្មតាមិនមែនកំហុសទេ។ ប្រសិនបើមិនមែនអ្នកដែលបញ្ឈប់វា មើលថាអ្នកណាផ្ញើសញ្ញា (orchestrator, health check, ស្គ្រីបផ្សេង)។",
    ],
  ],
  255: [
    ["exit status out of range / generic failure", "ស្ថានភាពចាកចេញលើសដែនកំណត់ ឬបរាជ័យទូទៅ"],
    [
      "Many tools use 255 for a fatal error (ssh, PHP, some runtimes); it can also be -1 wrapped around.",
      "ឧបករណ៍ជាច្រើនប្រើ 255 សម្រាប់កំហុសធ្ងន់ធ្ងរ (ssh, PHP, runtime ខ្លះ)៖ វាក៏អាចជា -1 ដែលរុំជុំវិញ។",
    ],
    ["Read docker logs NAME for the tool's own message.", "អាន docker logs NAME សម្រាប់សាររបស់ឧបករណ៍ខ្លួនឯង។"],
  ],
};

function describeCode(n: number): { name: Pair; why: Pair; todo: Pair } {
  const known = CODES[n];
  if (known) return { name: known[0], why: known[1], todo: known[2] };
  if (n > 128 && n < 256) {
    const sig = SIGNALS[n - 128];
    const en = sig ?? `signal ${n - 128}`;
    const kh = sig ?? `សញ្ញា ${n - 128}`;
    return {
      name: [`${en} (128+${n - 128})`, `${kh} (128+${n - 128})`],
      why: [
        `The process was ended by signal ${n - 128} (${en}): exit code = 128 + signal number.`,
        `ដំណើរការត្រូវបានបញ្ចប់ដោយ signal ${n - 128} (${kh})៖ exit code = 128 + លេខ signal។`,
      ],
      todo: [
        `Find who or what sent ${en}: docker events, the orchestrator, or a crash (docker logs).`,
        `រកអ្នក ឬអ្វីដែលផ្ញើ ${kh}៖ docker events, orchestrator ឬការគាំង (docker logs)។`,
      ],
    };
  }
  return {
    name: ["application-defined", "កំណត់ដោយកម្មវិធី"],
    why: [
      "Codes from 3 to 124 are chosen by the application: Docker gives them no meaning.",
      "កូដពី 3 ដល់ 124 ត្រូវបានជ្រើសដោយកម្មវិធី៖ Docker មិនផ្តល់អត្ថន័យទេ។",
    ],
    todo: ["Read the application's documentation for this code and docker logs NAME.", "អានឯកសារកម្មវិធីសម្រាប់កូដនេះ និង docker logs NAME។"],
  };
}

export const exitCodeText = (n: number): string => describeCode(n).name[0];

// ------------------------------------------------------------------------------------------------- units
const UNIT: Record<string, number> = { b: 1, kb: 1e3, mb: 1e6, gb: 1e9, kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4 };
const toBytes = (v: string, u: string): number => Number(v) * (UNIT[u.toLowerCase()] ?? 1);
const mib = (b: number) => `${Math.round((b / 1024 ** 2) * 10) / 10} MiB`;

const NAME_OF = (c: Record<string, unknown>) => str(c.Name).replace(/^\//, "") || str(c.Id).slice(0, 12) || "(unnamed)";

export const troubleshootingMore: Record<string, DockerTool> = {
  "docker-container-exit-code-lookup": tool({
    kh: "ឧបករណ៍ស្វែងរក Exit Code របស់ Docker Container",
    ov: [
      "Explains Docker container exit codes (0, 1, 125, 126, 127, 137, 139, 143 and any 128+signal) and what to check next. Paste a code or a docker ps line such as Exited (137).",
      "ពន្យល់ exit code របស់ Docker container (0, 1, 125, 126, 127, 137, 139, 143 និង 128+signal ណាមួយ) និងអ្វីដែលត្រូវពិនិត្យបន្ទាប់។ បិទភ្ជាប់កូដ ឬបន្ទាត់ docker ps ដូចជា Exited (137)។",
    ],
    use: [
      "Use it when docker ps -a shows Exited (N) and you do not know what N means.",
      "ប្រើវាពេល docker ps -a បង្ហាញ Exited (N) ហើយអ្នកមិនដឹងថា N មានន័យអ្វី។",
    ],
    limit: lim(
      "Codes above 128 mean 128 plus a signal number, but an application may also choose any code itself; confirm in the logs. Only the numbers you paste are looked up.",
      "កូដលើស 128 មានន័យថា 128 បូកលេខ signal ប៉ុន្តែកម្មវិធីក៏អាចជ្រើសកូដណាមួយខ្លួនឯងដែរ៖ បញ្ជាក់ក្នុង log។ មានតែលេខដែលអ្នកបិទភ្ជាប់ប៉ុណ្ណោះត្រូវបានស្វែងរក។",
    ),
    input: true,
    options: [
      inputD(
        "An exit code (137) or text containing codes, for example: Exited (137) 3 minutes ago.",
        "exit code (137) ឬអត្ថបទដែលមានកូដ ឧទាហរណ៍៖ Exited (137) 3 minutes ago។",
      ),
    ],
    samples: [{ input: "Exited (137) 3 minutes ago" }, { input: "0\n1\n127\n143\n139\n42\n200" }],
    related: ["docker-exit-code-reference", "docker-container-oom-error-analyzer", "docker-container-restart-loop-analyzer"],
    refs: ["run-reference", "resource-constraints"],
    run: (_o, text) => {
      const all = docLines(text);
      const codes: number[] = [];
      for (const l of all)
        for (const m of l.slice(0, 2000).matchAll(/(?<![\d.])(\d{1,3})(?![\d.])/g)) {
          const n = Number(m[1]);
          if (n >= 0 && n <= 255 && !codes.includes(n)) codes.push(n);
          if (codes.length >= 30) break;
        }
      if (!codes.length) invalid("no exit code between 0 and 255 found");
      const L = [`# ${pick(["Exit codes", "កូដចាកចេញ"])}`, ""];
      for (const n of codes) {
        const d = describeCode(n);
        L.push(`## ${n}: ${pick(d.name)}`, "", pick(d.why), "", `${pick(["Next step", "ជំហានបន្ទាប់"])}: ${pick(d.todo)}`, "");
      }
      L.push(
        pick([
          "Read-only check: docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Error}}' NAME",
          "ពិនិត្យអានតែប៉ុណ្ណោះ៖ docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Error}}' NAME",
        ]),
      );
      return out(L.join("\n"), "exit-codes.md", { codes: codes.length }, "text/markdown");
    },
  }),
  "docker-container-restart-loop-analyzer": tool({
    kh: "ឧបករណ៍វិភាគ Container Restart Loop",
    ov: [
      "Reads docker inspect JSON (or docker ps text) of a container that keeps restarting and reports the last exit code, OOM state, restart count, restart policy and how long it ran before crashing.",
      "អាន JSON របស់ docker inspect (ឬអត្ថបទ docker ps) នៃ container ដែលបន្តចាប់ផ្តើមឡើងវិញ ហើយរាយការណ៍ exit code ចុងក្រោយ ស្ថានភាព OOM ចំនួនចាប់ផ្តើមឡើងវិញ គោលនយោបាយចាប់ផ្តើមឡើងវិញ និងរយៈពេលដែលវាដំណើរការមុនគាំង។",
    ],
    use: [
      "Use it when a container shows Restarting (1) or the restart count keeps growing.",
      "ប្រើវាពេល container បង្ហាញ Restarting (1) ឬចំនួនចាប់ផ្តើមឡើងវិញបន្តកើនឡើង។",
    ],
    limit: lim(
      "Only the fields State, RestartCount and HostConfig.RestartPolicy are read. The environment variables, mounts and other data in the paste are ignored and never shown. Durations come from the timestamps in your paste.",
      "មានតែវាល State, RestartCount និង HostConfig.RestartPolicy ប៉ុណ្ណោះត្រូវបានអាន។ អថេរបរិស្ថាន mount និងទិន្នន័យផ្សេងក្នុងអ្វីដែលបិទភ្ជាប់ត្រូវបានមិនអើពើ ហើយមិនដែលបង្ហាញទេ។ រយៈពេលមកពីត្រាពេលវេលាក្នុងអ្វីដែលអ្នកបិទភ្ជាប់។",
      "pasted",
    ),
    sensitive: true,
    input: true,
    options: [
      inputD(
        "Output of docker inspect NAME (JSON), or docker ps -a lines and logs.",
        "លទ្ធផលនៃ docker inspect NAME (JSON) ឬបន្ទាត់ docker ps -a និង log។",
      ),
    ],
    samples: [
      {
        input: JSON.stringify([
          {
            Name: "/worker",
            RestartCount: 12,
            State: {
              Status: "restarting",
              ExitCode: 1,
              OOMKilled: false,
              Error: "",
              StartedAt: "2026-01-01T10:00:00.000000000Z",
              FinishedAt: "2026-01-01T10:00:02.500000000Z",
            },
            HostConfig: { RestartPolicy: { Name: "always", MaximumRetryCount: 0 } },
          },
        ]),
      },
      { input: 'CONTAINER ID   IMAGE   COMMAND   STATUS\n4f3a2b1c   acme/api   "node server.js"   Restarting (137) 5 seconds ago' },
    ],
    related: ["docker-restart-policy-reference", "docker-container-oom-error-analyzer", "docker-container-exit-code-lookup"],
    refs: ["run-reference", "resource-constraints"],
    run: (_o, text) => {
      const objs = parseInspect(text);
      const facts: string[] = [];
      if (objs?.length) {
        for (const c of objs) {
          const st = obj(c.State);
          const pol = obj(obj(c.HostConfig).RestartPolicy);
          const code = num(st.ExitCode);
          const start = Date.parse(str(st.StartedAt));
          const end = Date.parse(str(st.FinishedAt));
          const ran = Number.isFinite(start) && Number.isFinite(end) && end >= start ? (end - start) / 1000 : null;
          facts.push(
            `## ${NAME_OF(c)}`,
            "",
            "| | |",
            "| --- | --- |",
            `| status | ${str(st.Status) || "?"} |`,
            `| exit code | ${code ?? "?"}${code === null ? "" : ` (${pick(describeCode(code).name)})`} |`,
            `| OOMKilled | ${String(st.OOMKilled ?? "?")} |`,
            `| restart count | ${num(c.RestartCount) ?? "?"} |`,
            `| restart policy | ${str(pol.Name) || "?"}${num(pol.MaximumRetryCount) ? ` (max ${num(pol.MaximumRetryCount)})` : ""} |`,
            `| last run lasted | ${ran === null ? "?" : `${Math.round(ran * 10) / 10}s`} |`,
            `| error | ${redact(str(st.Error)).slice(0, 200) || "-"} |`,
            "",
          );
          const notes: string[] = [];
          if (st.OOMKilled === true)
            notes.push(
              pick([
                "It was killed for memory: raise the limit only after finding the cause (see the OOM analyzer).",
                "វាត្រូវបានសម្លាប់ដោយសារអង្គចងចាំ៖ បង្កើនដែនកំណត់តែក្រោយរកមូលហេតុ (មើលឧបករណ៍វិភាគ OOM)។",
              ]),
            );
          if (ran !== null && ran < 10)
            notes.push(
              pick([
                "It ran under 10 seconds: it fails at start. Docker's restart back-off only resets after 10 seconds of uptime, so delays keep growing.",
                "វាដំណើរការក្រោម ១០ វិនាទី៖ វាបរាជ័យពេលចាប់ផ្តើម។ ការពន្យារពេលនៃការចាប់ផ្តើមឡើងវិញរបស់ Docker កំណត់ឡើងវិញតែក្រោយ ១០ វិនាទី ដូច្នេះការពន្យារបន្តកើន។",
              ]),
            );
          if (code === 0 && ["always", "unless-stopped"].includes(str(pol.Name)))
            notes.push(
              pick([
                "Exit 0 with always/unless-stopped restarts a finished job forever: use on-failure or no for one-shot jobs.",
                "Exit 0 ជាមួយ always/unless-stopped ចាប់ផ្តើមការងារដែលបានបញ្ចប់ឡើងវិញជានិច្ច៖ ប្រើ on-failure ឬ no សម្រាប់ការងារម្តង។",
              ]),
            );
          if (code !== null) notes.push(pick(describeCode(code).todo));
          notes.push(
            pick([
              "Stop the loop while debugging: docker update --restart=no NAME, then docker logs --tail 100 NAME.",
              "បញ្ឈប់វង់ពេល debug៖ docker update --restart=no NAME បន្ទាប់មក docker logs --tail 100 NAME។",
            ]),
          );
          notes.forEach((n, i) => facts.push(`${i + 1}. ${n}`));
          facts.push("");
        }
      }
      const r = scan(text, ["restart", "startup", "oom", "permission"]);
      return out(
        renderFindings("Container Restart Loop Analysis", objs?.length ? { findings: [], lineCount: r.lineCount } : r, facts),
        "restart-loop.md",
        { containers: objs?.length ?? 0 },
        "text/markdown",
      );
    },
  }),
  "docker-container-oom-error-analyzer": tool({
    kh: "ឧបករណ៍វិភាគកំហុស OOM របស់ Container",
    ov: [
      "Reads docker inspect JSON and docker stats text to show whether a container was OOM-killed, its memory limit and how close the pasted usage is to it, and matches OOM messages from Java, Node and the kernel.",
      "អាន JSON របស់ docker inspect និងអត្ថបទ docker stats ដើម្បីបង្ហាញថា container ត្រូវបានសម្លាប់ដោយ OOM ដែនកំណត់អង្គចងចាំរបស់វា និងការប្រើដែលបានបិទភ្ជាប់ជិតវាប៉ុណ្ណា ហើយផ្គូផ្គងសារ OOM ពី Java, Node និង kernel។",
    ],
    use: [
      "Use it for exit code 137 and 'Killed' messages before you raise a memory limit.",
      "ប្រើវាសម្រាប់ exit code 137 និងសារ 'Killed' មុនបង្កើនដែនកំណត់អង្គចងចាំ។",
    ],
    limit: lim(
      "A single docker stats sample shows one moment, not the peak that caused the kill. Numbers are only those in your paste; nothing is estimated. Environment variables in inspect output are ignored.",
      "គំរូ docker stats តែមួយបង្ហាញពេលតែមួយ មិនមែនកំពូលដែលបណ្តាលឱ្យសម្លាប់ទេ។ លេខគឺមានតែក្នុងអ្វីដែលអ្នកបិទភ្ជាប់៖ គ្មានអ្វីត្រូវបានប៉ាន់ស្មានទេ។ អថេរបរិស្ថានក្នុងលទ្ធផល inspect ត្រូវបានមិនអើពើ។",
      "pasted",
    ),
    sensitive: true,
    input: true,
    options: [
      inputD(
        "docker inspect JSON, docker stats --no-stream text, and/or log lines.",
        "JSON docker inspect អត្ថបទ docker stats --no-stream និង/ឬបន្ទាត់ log។",
      ),
    ],
    samples: [
      {
        input: JSON.stringify([
          {
            Name: "/api",
            State: { ExitCode: 137, OOMKilled: true },
            HostConfig: { Memory: 536870912, MemorySwap: 1073741824, MemoryReservation: 0 },
          },
        ]),
      },
      {
        input:
          'CONTAINER   NAME   CPU %   MEM USAGE / LIMIT   MEM %\n4f3a2b1c   api   2.10%   498.2MiB / 512MiB   97.30%\nException in thread "main" java.lang.OutOfMemoryError: Java heap space',
      },
    ],
    related: ["docker-resource-limit-reference", "docker-container-exit-code-lookup", "docker-swarm-resource-limit-generator"],
    refs: ["resource-constraints", "run-reference"],
    run: (_o, text) => {
      const facts: string[] = [];
      const objs = parseInspect(text);
      for (const c of objs ?? []) {
        const st = obj(c.State);
        const hc = obj(c.HostConfig);
        const mem = num(hc.Memory);
        facts.push(
          `## ${NAME_OF(c)}`,
          "",
          "| | |",
          "| --- | --- |",
          `| OOMKilled | ${String(st.OOMKilled ?? "?")} |`,
          `| exit code | ${num(st.ExitCode) ?? "?"} |`,
          `| memory limit | ${mem === null ? "?" : mem === 0 ? "none (the host's memory is the limit)" : mib(mem)} |`,
          `| memory + swap | ${num(hc.MemorySwap) === null ? "?" : num(hc.MemorySwap) === -1 ? "unlimited swap" : num(hc.MemorySwap) === 0 ? "default" : mib(num(hc.MemorySwap)!)} |`,
          `| soft reservation | ${num(hc.MemoryReservation) ? mib(num(hc.MemoryReservation)!) : "none"} |`,
          "",
        );
        if (st.OOMKilled === true)
          facts.push(
            pick([
              "The kernel OOM killer ended this container's process. If the limit is none, the whole host ran out of memory.",
              "OOM killer របស់ kernel បញ្ចប់ដំណើរការនៃ container នេះ។ ប្រសិនបើគ្មានដែនកំណត់ អង្គចងចាំទាំងអស់របស់ host អស់។",
            ]),
            "",
          );
        else if (num(st.ExitCode) === 137)
          facts.push(
            pick([
              "Exit 137 with OOMKilled=false: the process was killed by docker kill or a stop timeout, not by memory.",
              "Exit 137 ជាមួយ OOMKilled=false៖ ដំណើរការត្រូវបានសម្លាប់ដោយ docker kill ឬ timeout នៃការបញ្ឈប់ មិនមែនដោយអង្គចងចាំទេ។",
            ]),
            "",
          );
      }
      for (const line of docLines(text).slice(0, 5000)) {
        const m = /([\d.]+)\s*(B|[KMGT]i?B)\s*\/\s*([\d.]+)\s*(B|[KMGT]i?B)/.exec(line.slice(0, 1000));
        if (!m) continue;
        const used = toBytes(m[1], m[2]);
        const lim2 = toBytes(m[3], m[4]);
        if (lim2 > 0 && Number.isFinite(used)) {
          const pct = Math.round((used / lim2) * 1000) / 10;
          facts.push(
            `- ${pick(["Pasted usage", "ការប្រើដែលបានបិទភ្ជាប់"])}: ${m[1]}${m[2]} / ${m[3]}${m[4]} = ${pct}%${pct >= 90 ? pick([" (close to the limit)", " (ជិតដែនកំណត់)"]) : ""}`,
          );
        }
      }
      const r = scan(text, ["oom"]);
      return out(renderFindings("Container OOM Analysis", r, facts), "oom-analysis.md", { oom: facts.length > 0 }, "text/markdown");
    },
  }),
  "docker-container-health-check-error-analyzer": tool({
    kh: "ឧបករណ៍វិភាគកំហុស Health Check របស់ Container",
    ov: [
      "Reads docker inspect JSON of a container and reports its health status, failing streak, the configured health check and the last probe outputs, then matches known health check problems.",
      "អាន JSON របស់ docker inspect នៃ container ហើយរាយការណ៍ស្ថានភាពសុខភាព ចំនួនបរាជ័យជាប់គ្នា health check ដែលបានកំណត់ និងលទ្ធផល probe ចុងក្រោយ បន្ទាប់មកផ្គូផ្គងបញ្ហា health check ដែលស្គាល់។",
    ],
    use: [
      "Use it when docker ps shows (unhealthy) or a dependent service waits forever.",
      "ប្រើវាពេល docker ps បង្ហាញ (unhealthy) ឬ service ដែលពឹងផ្អែករង់ចាំជារៀងរហូត។",
    ],
    limit: lim(
      "Only State.Health and Config.Healthcheck are read; probe output is masked for credentials and cut to 300 characters. It cannot tell whether the application itself is healthy.",
      "មានតែ State.Health និង Config.Healthcheck ប៉ុណ្ណោះត្រូវបានអាន៖ លទ្ធផល probe ត្រូវបានបិទបាំងព័ត៌មានសម្ងាត់ និងកាត់ត្រឹម 300 តួអក្សរ។ វាមិនអាចប្រាប់ថាកម្មវិធីខ្លួនឯងមានសុខភាពល្អឬអត់ទេ។",
      "pasted",
    ),
    sensitive: true,
    input: true,
    options: [
      inputD("docker inspect NAME output (JSON), or health check error text.", "លទ្ធផល docker inspect NAME (JSON) ឬអត្ថបទកំហុស health check។"),
    ],
    samples: [
      {
        input: JSON.stringify([
          {
            Name: "/api",
            Config: {
              Healthcheck: {
                Test: ["CMD", "curl", "-f", "http://localhost:3000/health"],
                Interval: 30e9,
                Timeout: 3e9,
                Retries: 3,
                StartPeriod: 0,
              },
            },
            State: {
              Status: "running",
              Health: {
                Status: "unhealthy",
                FailingStreak: 5,
                Log: [
                  {
                    ExitCode: -1,
                    Output:
                      'OCI runtime exec failed: exec failed: unable to start container process: exec: "curl": executable file not found in $PATH',
                  },
                ],
              },
            },
          },
        ]),
      },
      { input: "CONTAINER ID   STATUS\n4f3a2b1c   Up 2 minutes (health: starting)" },
    ],
    related: ["docker-health-check-reference", "docker-swarm-health-check-generator", "docker-compose-dependency-error-analyzer"],
    refs: ["dockerfile-reference", "compose-file"],
    run: (_o, text) => {
      const facts: string[] = [];
      for (const c of parseInspect(text) ?? []) {
        const st = obj(c.State);
        const h = obj(st.Health);
        const cfg = obj(obj(c.Config).Healthcheck);
        const log = Array.isArray(h.Log) ? h.Log : [];
        facts.push(
          `## ${NAME_OF(c)}`,
          "",
          "| | |",
          "| --- | --- |",
          `| health status | ${str(h.Status) || "none (no health check configured)"} |`,
          `| failing streak | ${num(h.FailingStreak) ?? "?"} |`,
          `| test | ${Array.isArray(cfg.Test) ? redact(cfg.Test.map(String).join(" ")).slice(0, 200) : "?"} |`,
          `| interval / timeout | ${dur(num(cfg.Interval))} / ${dur(num(cfg.Timeout))} |`,
          `| retries / start period | ${num(cfg.Retries) ?? "default 3"} / ${dur(num(cfg.StartPeriod))} |`,
          "",
        );
        log.slice(-3).forEach((e, i) => {
          const en = obj(e);
          facts.push(
            `- ${pick(["probe", "probe"])} ${i + 1}: exit ${num(en.ExitCode) ?? "?"}, ${redact(str(en.Output).replace(/\s+/g, " ").trim()).slice(0, 300) || "(no output)"}`,
          );
        });
        const t = num(cfg.Timeout);
        const iv = num(cfg.Interval);
        if (t !== null && iv !== null && t >= iv)
          facts.push(
            pick([
              "Note: the timeout is not shorter than the interval; probes can overlap.",
              "ចំណាំ៖ timeout មិនខ្លីជាង interval ទេ៖ probe អាចត្រួតគ្នា។",
            ]),
          );
        if (!Object.keys(cfg).length)
          facts.push(
            pick([
              "No health check is configured for this container: add HEALTHCHECK or healthcheck: before depending on health.",
              "គ្មាន health check ត្រូវបានកំណត់សម្រាប់ container នេះទេ៖ បន្ថែម HEALTHCHECK ឬ healthcheck: មុនពឹងផ្អែកលើសុខភាព។",
            ]),
          );
        facts.push("");
      }
      const logText = (parseInspect(text) ?? [])
        .flatMap((c) =>
          Array.isArray(obj(obj(c.State).Health).Log) ? (obj(obj(c.State).Health).Log as unknown[]).map((e) => str(obj(e).Output)) : [],
        )
        .join("\n");
      const r = scan(`${text}\n${logText}`, ["health", "dependency"]);
      return out(renderFindings("Container Health Check Analysis", r, facts), "health-analysis.md", {}, "text/markdown");
    },
  }),
  "docker-container-connectivity-diagnostic-generator": tool({
    kh: "ឧបករណ៍បង្កើតស្គ្រីបវិនិច្ឆ័យការតភ្ជាប់ Container",
    ov: [
      "Generates a read-only script (bash or PowerShell) that, from inside a running container, resolves each host:port you list and tests the TCP connection, and prints the container's networks.",
      "បង្កើតស្គ្រីបអានតែប៉ុណ្ណោះ (bash ឬ PowerShell) ដែលពីក្នុង container ដែលកំពុងរត់ ដោះស្រាយ host:port នីមួយៗដែលអ្នករាយ ហើយសាកល្បងការតភ្ជាប់ TCP និងបោះពុម្ព network របស់ container។",
    ],
    use: [
      "Use it to tell DNS problems from refused connections from firewalls between two services.",
      "ប្រើវាដើម្បីញែកបញ្ហា DNS ពីការតភ្ជាប់ដែលបដិសេធ ពី firewall រវាង service ពីរ។",
    ],
    limit: lim(
      "The script only reads: docker exec runs getent and a TCP probe. It needs getent and nc in the image; minimal images may lack them, then use docker run --rm --network container:NAME nicolaka/netshoot instead.",
      "ស្គ្រីបអានតែប៉ុណ្ណោះ៖ docker exec ដំណើរការ getent និង probe TCP។ វាត្រូវការ getent និង nc ក្នុង image៖ image តូចអាចខ្វះ ពេលនោះប្រើ docker run --rm --network container:NAME nicolaka/netshoot ជំនួស។",
      "generated",
    ),
    input: true,
    options: [
      inputD("One target per line as host:port, for example db:5432.", "គោលដៅមួយក្នុងមួយបន្ទាត់ជា host:port ឧទាហរណ៍ db:5432។"),
      tx("container", "web", "Name of the running container to test from.", "ឈ្មោះ container ដែលកំពុងរត់ដែលត្រូវសាកល្បងពី។"),
      shellOpt,
    ],
    samples: [{ input: "db:5432\nredis:6379" }, { input: "api.example.com:443", container: "worker", shell: "powershell" }],
    related: ["docker-container-network-error-analyzer", "docker-container-dns-error-analyzer", "docker-network-reference"],
    refs: ["networking", "cli-reference"],
    run: (o, text) => {
      const c = ident(o.str("container", "web")!, "container");
      const targets = lines(text, 100).map((l) => {
        const m = /^([A-Za-z0-9._-]+):(\d{1,5})$/.exec(l);
        if (!m) invalid(`target: ${l.slice(0, 40)}`);
        return [host(m![1]), port(Number(m![2]))] as const;
      });
      const f = o.str("shell", "bash") as Flavor;
      const s = new Script(f, `Connectivity check from container ${c} (read-only)`, false);
      const inner =
        'h="$1"; p="$2"; echo "== $h:$p"; getent hosts "$h" || echo "DNS: cannot resolve $h"; if command -v nc >/dev/null 2>&1; then nc -z -w 3 "$h" "$p" && echo "TCP: open" || echo "TCP: closed or filtered"; else echo "nc is not installed in this image"; fi';
      s.docker("inspect", "--format", "networks: {{range $k, $v := .NetworkSettings.Networks}}{{$k}}={{$v.IPAddress}} {{end}}", c);
      for (const [h, p] of targets) s.tolerate("docker", "exec", c, "sh", "-c", inner, "sh", h, String(p));
      return out(s.toString(), f === "bash" ? "connectivity.sh" : "connectivity.ps1", { targets: targets.length }, "text/plain");
    },
  }),
  "docker-system-diagnostic-script-generator": tool({
    kh: "ឧបករណ៍បង្កើតស្គ្រីបវិនិច្ឆ័យប្រព័ន្ធ Docker",
    ov: [
      "Generates a script (bash or PowerShell) that collects Docker's versions, info, containers, images, networks, volumes, disk usage and recent daemon logs into one text file for support.",
      "បង្កើតស្គ្រីប (bash ឬ PowerShell) ដែលប្រមូលកំណែ info container image network volume ការប្រើថាស និង log daemon ថ្មីៗរបស់ Docker ចូលឯកសារអត្ថបទតែមួយសម្រាប់ការគាំទ្រ។",
    ],
    use: ["Use it before asking for help, so you send facts instead of guesses.", "ប្រើវាមុនសុំជំនួយ ដើម្បីអ្នកផ្ញើការពិតជំនួសការទាយ។"],
    limit: lim(
      "Every command only reads. docker inspect output (off by default) includes environment variables and container logs can contain secrets: review the file, or run it through the Troubleshooting Report Generator, before sharing.",
      "ពាក្យបញ្ជាទាំងអស់អានតែប៉ុណ្ណោះ។ លទ្ធផល docker inspect (បិទជាលំនាំដើម) រួមមានអថេរបរិស្ថាន ហើយ log container អាចមាន secret៖ ពិនិត្យឯកសារ ឬដំណើរការវាតាម Troubleshooting Report Generator មុនចែករំលែក។",
      "generated",
    ),
    options: [
      shellOpt,
      nu(
        "logLines",
        0,
        0,
        500,
        "Container log lines to include per container (0 = none; logs may hold secrets).",
        "ចំនួនបន្ទាត់ log container ក្នុងមួយ container (0 = គ្មាន៖ log អាចមាន secret)។",
      ),
      bo(
        "inspect",
        false,
        "Include docker inspect of every container (contains environment variables: review before sharing).",
        "រួមបញ្ចូល docker inspect នៃ container ទាំងអស់ (មានអថេរបរិស្ថាន៖ ពិនិត្យមុនចែករំលែក)។",
      ),
    ],
    samples: [{}, { shell: "powershell", logLines: 50 }],
    related: [
      "docker-troubleshooting-report-generator",
      "docker-installation-verification-script-generator",
      "docker-troubleshooting-reference",
    ],
    refs: ["cli-reference"],
    run: (o) => {
      const f = o.str("shell", "bash") as Flavor;
      const n = o.int("logLines", 0, 0, 500);
      const withInspect = o.bool("inspect", false);
      const bash = f === "bash";
      const cmds: [string, string][] = [
        ["docker version", "docker version"],
        ["docker info", "docker info"],
        ["docker context ls", "docker context ls"],
        ["containers", "docker ps -a --no-trunc"],
        ["images", "docker image ls"],
        ["networks", "docker network ls"],
        ["volumes", "docker volume ls"],
        ["disk usage", "docker system df"],
        ["compose projects", "docker compose ls -a"],
      ];
      const L: string[] = bash
        ? [
            "#!/usr/bin/env bash",
            "# Collect Docker diagnostics into one file (read-only).",
            'OUT="docker-diagnostics-$(date +%Y%m%d-%H%M%S).txt"',
            "{",
          ]
        : [
            "# Collect Docker diagnostics into one file (read-only).",
            '$out = "docker-diagnostics-$(Get-Date -Format yyyyMMdd-HHmmss).txt"',
            "& {",
          ];
      const sec = (title: string, cmd: string) =>
        L.push(
          bash ? `  echo; echo "=== ${title} ==="; ${cmd} 2>&1 || true` : `  Write-Output ""; Write-Output "=== ${title} ==="; ${cmd} 2>&1`,
        );
      for (const [t, c] of cmds) sec(t, c);
      if (bash) {
        sec("host", "uname -a; cat /etc/os-release 2>/dev/null | head -5");
        sec("host disk and memory", "df -h /var/lib/docker 2>/dev/null; df -i /var/lib/docker 2>/dev/null; free -m 2>/dev/null");
        sec("daemon service", "systemctl status docker --no-pager 2>/dev/null | head -20");
        sec("daemon log (last 100 lines)", "journalctl -u docker -n 100 --no-pager 2>/dev/null");
      } else {
        sec("host", "Get-ComputerInfo -Property OsName,OsVersion,OsArchitecture | Format-List");
        sec("WSL", "wsl --status");
        sec("disks", "Get-PSDrive -PSProvider FileSystem | Format-Table Name,Used,Free");
      }
      if (n > 0)
        L.push(
          bash
            ? `  for c in $(docker ps -aq); do echo; echo "=== logs: $(docker inspect --format '{{.Name}}' "$c") (last ${n}) ==="; docker logs --tail ${n} "$c" 2>&1; done`
            : `  foreach ($c in (docker ps -aq)) { Write-Output ""; Write-Output "=== logs: $c (last ${n}) ==="; docker logs --tail ${n} $c 2>&1 }`,
        );
      if (withInspect)
        L.push(
          bash
            ? '  for c in $(docker ps -aq); do echo; echo "=== inspect: $c (contains environment variables) ==="; docker inspect "$c"; done'
            : '  foreach ($c in (docker ps -aq)) { Write-Output "=== inspect: $c (contains environment variables) ==="; docker inspect $c }',
        );
      L.push(
        bash ? '} > "$OUT"' : "} | Out-File -Encoding utf8 $out",
        bash
          ? 'echo "Wrote $OUT. Review it for secrets before sharing."'
          : 'Write-Host "Wrote $out. Review it for secrets before sharing."',
      );
      return out(L.join("\n"), bash ? "docker-diagnostics.sh" : "docker-diagnostics.ps1", {}, "text/plain");
    },
  }),
  "docker-troubleshooting-report-generator": tool({
    kh: "ឧបករណ៍បង្កើតរបាយការណ៍ដោះស្រាយបញ្ហា Docker",
    ov: [
      "Turns pasted diagnostics (versions, errors, logs) into a Markdown report for an issue or a support ticket: environment lines, matched known problems with fixes, and a masked excerpt.",
      "ប្តូរការវិនិច្ឆ័យដែលបានបិទភ្ជាប់ (កំណែ កំហុស log) ទៅជារបាយការណ៍ Markdown សម្រាប់បញ្ហា ឬសំបុត្រគាំទ្រ៖ បន្ទាត់បរិស្ថាន បញ្ហាស្គាល់ដែលផ្គូផ្គងជាមួយដំណោះស្រាយ និងអត្ថបទដកស្រង់ដែលបិទបាំង។",
    ],
    use: ["Use it to prepare a clear, safe-to-share bug report.", "ប្រើវាដើម្បីរៀបចំរបាយការណ៍កំហុសច្បាស់លាស់ និងសុវត្ថិភាពក្នុងការចែករំលែក។"],
    limit: lim(
      "Passwords, tokens, keys, URLs with credentials and key=value secrets are masked by pattern, which cannot catch every secret: read the report before posting it publicly. Nothing is uploaded.",
      "ពាក្យសម្ងាត់ token សោ URL ដែលមានព័ត៌មានសម្ងាត់ និង secret key=value ត្រូវបានបិទបាំងតាមលំនាំ ដែលមិនអាចចាប់បានគ្រប់ secret៖ អានរបាយការណ៍មុនប្រកាសជាសាធារណៈ។ គ្មានអ្វីត្រូវបានផ្ទុកឡើងទេ។",
      "pasted",
    ),
    sensitive: true,
    input: true,
    options: [
      inputD("Paste docker version, docker info, the error and relevant logs.", "បិទភ្ជាប់ docker version, docker info កំហុស និង log ពាក់ព័ន្ធ។"),
      tx("title", "Container fails to start", "Short title of the problem.", "ចំណងជើងខ្លីនៃបញ្ហា។"),
      nu(
        "excerptLines",
        40,
        0,
        300,
        "Number of masked lines to include as an excerpt (0 = none).",
        "ចំនួនបន្ទាត់ដែលបិទបាំងដែលត្រូវដាក់ជាអត្ថបទដកស្រង់ (0 = គ្មាន)។",
      ),
    ],
    samples: [
      {
        input:
          "Client: Docker Engine - Community\n Version:           28.0.4\nServer:\n Server Version: 28.0.4\n Storage Driver: overlay2\n Operating System: Ubuntu 24.04 LTS\n Architecture: x86_64\nError response from daemon: Bind for 0.0.0.0:8080 failed: port is already allocated\nlogin with password=hunter2",
      },
      {
        input: "Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?",
        title: "docker ps fails",
        excerptLines: 0,
      },
    ],
    related: ["docker-system-diagnostic-script-generator", "docker-error-analyzer", "docker-troubleshooting-reference"],
    refs: ["cli-reference"],
    run: (o, text) => {
      const title = o.str("title", "Docker problem")!;
      if (title.length > 120 || /[\r\n]/.test(title)) invalid("title");
      const n = o.int("excerptLines", 40, 0, 300);
      const r = scan(text, null);
      const all = docLines(text);
      const env = all
        .map((l) => l.trim())
        .filter((l) =>
          /^(Server Version|Version|Storage Driver|Cgroup (Driver|Version)|Kernel Version|Operating System|OSType|Architecture|Docker Root Dir|Client:|Server:|Docker Engine|Context)\b/.test(
            l,
          ),
        )
        .slice(0, 25);
      const L = [`# ${redact(title)}`, "", pick(["## Environment", "## បរិស្ថាន"]), ""];
      L.push(
        ...(env.length
          ? env.map((l) => `- ${redact(l).slice(0, 160)}`)
          : [
              pick([
                "- (no docker version or info lines found in the paste)",
                "- (រកមិនឃើញបន្ទាត់ docker version ឬ docker info ក្នុងអត្ថបទដែលបានបិទភ្ជាប់)",
              ]),
            ]),
        "",
      );
      L.push(pick(["## Analysis", "## ការវិភាគ"]), "", ...renderFindings("Findings", r).split("\n").slice(2), "");
      if (n > 0) {
        L.push(
          pick(["## Excerpt (masked)", "## អត្ថបទដកស្រង់ (បានបិទបាំង)"]),
          "",
          "```",
          ...all.slice(0, n).map((l) => redact(l.slice(0, 300))),
          "```",
          "",
        );
      }
      L.push(pick([`_${ALL_RULES.length} known patterns checked._`, `_បានពិនិត្យលំនាំដែលស្គាល់ចំនួន ${ALL_RULES.length}._`]));
      return out(L.join("\n"), "docker-report.md", { findings: r.findings.length }, "text/markdown");
    },
  }),
};
