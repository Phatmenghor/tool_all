/* Agent A: docker command generators. */
import { describe, expect, it } from "vitest";
import { parseDockerWords } from "../core/cli-flags";
import { commandWords } from "../core/docker-common";
import { commandTools } from "../tools/commands";
import { run, runAllSamples } from "./a-util";

const T = commandTools;
const words = (text: string, shell: "bash" | "powershell" | "cmd" = "bash") =>
  commandWords(
    text
      .split("\n")
      .filter((l) => !/^(#|REM )/.test(l))
      .join("\n"),
    shell,
  );

describe("command tools", () => {
  it("has the 42 manifest tools", () => expect(Object.keys(T)).toHaveLength(42));
  it("runs both samples of every tool", async () => expect(await runAllSamples(T)).toEqual([]), 60_000);

  it("every generated command re-parses as a known docker subcommand", async () => {
    for (const [slug, t] of Object.entries(T)) {
      if (!/-command-generator$/.test(slug)) continue;
      for (const s of t.samples) {
        const r = await run(t, "", s);
        const p = parseDockerWords(words(r.text));
        expect(p.known, `${slug}: ${r.text}`).toBe(true);
        expect(
          p.flags.filter((f) => !f.known),
          `${slug}: ${r.text}`,
        ).toEqual([]);
      }
    }
  });
  it("round trips run options through the parser, in all three shells", async () => {
    for (const shell of ["bash", "powershell", "cmd"] as const) {
      for (const multiline of [true, false]) {
        const r = await run(T["docker-run-command-generator"], "", {
          shell,
          multiline,
          image: "nginx:1.27-alpine",
          name: "web",
          publish: "127.0.0.1:8080:80",
          env: "A=a b c",
          command: "nginx -g 'daemon off;'",
        });
        const p = parseDockerWords(words(r.text, shell));
        expect(p.sub).toBe("run");
        expect(p.flags.find((f) => f.name === "env")?.value).toBe("A=a b c");
        expect(p.args[0]).toBe("nginx:1.27-alpine");
        expect(p.args.slice(1)).toEqual(["nginx", "-g", "daemon off;"]);
      }
    }
  });
  it("never puts secret values into the command", async () => {
    const r = await run(T["docker-run-command-generator"], "", { image: "x:1", env: "DB_PASSWORD=hunter2\nMODE=prod" });
    expect(r.text).not.toContain("hunter2");
    expect(r.text).toContain("DB_PASSWORD");
    expect(r.text).toContain("MODE=prod");
    const b = await run(T["docker-build-command-generator"], "", { buildArg: "NPM_TOKEN=abc123" });
    expect(b.text).not.toContain("abc123");
  });
  it("hostile values cannot inject shell syntax", async () => {
    for (const shell of ["bash", "powershell", "cmd"] as const) {
      const r = await run(T["docker-run-command-generator"], "", {
        shell,
        multiline: false,
        image: "x:1",
        name: "web",
        env: 'A=$(touch /tmp/x); `id` | rm -rf / & echo "hi"',
        command: "sh -c 'echo $HOME'",
      });
      const p = parseDockerWords(words(r.text, shell));
      expect(p.flags.find((f) => f.name === "env")?.value).toBe('A=$(touch /tmp/x); `id` | rm -rf / & echo "hi"');
    }
    await expect(run(T["docker-logs-command-generator"], "", { container: "web; rm -rf /" })).rejects.toThrow();
    await expect(run(T["docker-run-command-generator"], "", { image: "bad image" })).rejects.toThrow();
    await expect(run(T["docker-run-command-generator"], "", { publish: "nope" })).rejects.toThrow();
  });
  it("login never accepts or prints a password", async () => {
    for (const shell of ["bash", "powershell", "cmd"]) {
      const r = await run(T["docker-login-command-generator"], "", {
        shell,
        server: "ghcr.io",
        username: "me",
        source: "env",
        secretName: "TOKEN",
      });
      expect(r.text).toContain("--password-stdin");
      expect(r.text).not.toMatch(/ -p | --password /);
    }
    await expect(run(T["docker-login-command-generator"], "", { secretName: "ghp_abcdefghijklmnop1234567890" })).rejects.toThrow();
    await expect(run(T["docker-login-command-generator"], "", { secretName: "my pass word" })).rejects.toThrow();
  });
  it("destructive commands warn and add no force flag", async () => {
    for (const slug of ["docker-stop-command-generator", "docker-kill-command-generator", "docker-restart-command-generator"]) {
      const r = await run(T[slug], "", {});
      expect(r.text).toMatch(/WARNING/);
      expect(r.text).not.toMatch(/--force|\s-f\s/);
    }
    const down = { verb: "down", volumesDown: true };
    await expect(run(T["docker-compose-command-generator"], "", down)).rejects.toThrow();
    const ok = await run(T["docker-compose-command-generator"], "", { ...down, confirm: true });
    expect(ok.text).toContain("--volumes");
    expect(ok.text).toMatch(/WARNING/);
    expect((await run(T["docker-compose-command-generator"], "", { verb: "down" })).text).not.toContain("--volumes");
  });
  it("compose command keeps file order and validates names", async () => {
    const r = await run(T["docker-compose-command-generator"], "", {
      composeFiles: "a.yaml\nb.yaml",
      projectName: "shop",
      verb: "up",
      multiline: false,
    });
    expect(r.text.trim()).toBe("docker compose -f a.yaml -f b.yaml -p shop up --detach");
    await expect(run(T["docker-compose-command-generator"], "", { verb: "exec", services: "" })).rejects.toThrow();
    await expect(run(T["docker-compose-command-generator"], "", { services: "a;b" })).rejects.toThrow();
  });
  it("push+load and tcp contexts are flagged", async () => {
    expect((await run(T["docker-buildx-command-generator"], "", { push: true, load: true })).text).toMatch(/WARNING/);
    expect(
      (await run(T["docker-context-command-generator"], "", { action: "create", contextName: "x", host: "host=tcp://1.2.3.4:2375" })).text,
    ).toMatch(/WARNING/);
    await expect(run(T["docker-context-command-generator"], "", { action: "create", contextName: "x", host: "ssh://a" })).rejects.toThrow();
  });
});

describe("parser, validator, formatter", () => {
  const cmd = "sudo docker run -dit --name web -p 8080:80 -e API_KEY=abc123 --restart=always --rm nginx nginx -g 'daemon off;'";
  it("parser masks secrets", async () => {
    const r = await run(T["docker-command-parser"], cmd);
    expect(JSON.stringify(r.json)).not.toContain("abc123");
    expect(r.json?.prefix).toEqual(["sudo"]);
  });
  it("validator finds the real problems and stays quiet on a clean command", async () => {
    const r = await run(T["docker-command-validator"], cmd);
    const rules = (r.json?.findings as { rule: string }[]).map((f) => f.rule);
    expect(rules).toEqual(expect.arrayContaining(["restartWithRm", "secretInEnv", "publishAllInterfaces", "latestTag"]));
    expect(r.json?.valid).toBe(false);
    expect(JSON.stringify(r.json)).not.toContain("abc123");
    const clean = await run(T["docker-command-validator"], "docker run -d --name web -p 127.0.0.1:8080:80 nginx:1.27-alpine");
    expect(clean.json?.valid).toBe(true);
    expect(((clean.json?.findings as unknown[]) ?? []).length).toBe(0);
    const login = await run(T["docker-command-validator"], "docker login -u me --password hunter2 ghcr.io");
    expect(JSON.stringify(login.json)).toContain("passwordOnCommandLine");
    expect((await run(T["docker-command-validator"], "docker runn x")).json?.valid).toBe(false);
  });
  it("formatter keeps meaning and converts shells", async () => {
    const r = await run(T["docker-command-formatter"], "docker run -d -p 8080:80 --name web nginx", {
      flagStyle: "long",
      multiline: false,
    });
    expect(r.text.trim()).toBe("docker run --detach --publish 8080:80 --name web nginx");
    const ps = await run(T["docker-command-formatter"], "docker exec -it web sh -c 'echo hi there'", {
      toShell: "powershell",
      multiline: false,
    });
    expect(parseDockerWords(words(ps.text, "powershell")).args).toEqual(["web", "sh", "-c", "echo hi there"]);
    await expect(run(T["docker-command-formatter"], "docker ps | grep x")).rejects.toThrow();
  });
  it("hostile input", async () => {
    await expect(run(T["docker-command-parser"], "")).rejects.toThrow();
    await expect(run(T["docker-command-parser"], "docker run 'unclosed")).rejects.toThrow();
    await expect(run(T["docker-command-parser"], "docker run \u0000x")).rejects.toThrow();
    const huge = await run(T["docker-command-parser"], `docker run ${Array.from({ length: 5000 }, (_v, i) => `-e K${i}=v`).join(" ")} img`);
    expect((huge.json?.flags as unknown[]).length).toBe(5000);
  });
  it("builder warns on unknown flags", async () => {
    const r = await run(T["docker-command-builder"], "", { subcommand: "run", flags: "--bogus", arguments: "x:1" });
    expect(r.text).toMatch(/not in the flag table/);
  });
});
