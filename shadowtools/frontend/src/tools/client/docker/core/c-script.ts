/* Builds the same script for bash and PowerShell from one description: quoting, error checks and branches are handled here. */
export type Flavor = "bash" | "powershell";
export interface Ref {
  ref: string;
}
export interface Cat {
  cat: readonly (string | Ref)[];
}
export type Arg = string | Ref | Cat;
export const ref = (name: string): Ref => ({ ref: name });
export const cat = (...parts: (string | Ref)[]): Cat => ({ cat: parts });

const SAFE = /^[A-Za-z0-9_@%+=:,./-]+$/;
/** POSIX shell quoting of one word. */
export const shq = (s: string): string => (s === "" ? "''" : SAFE.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
/** PowerShell single-quoted string. */
const PS_SAFE = /^[A-Za-z0-9_./:=+-]+$/;
export const psq = (s: string): string => (PS_SAFE.test(s) ? s : `'${s.replace(/'/g, "''")}'`);
const dqBash = (s: string) => s.replace(/[\\$`"]/g, "\\$&");
const dqPs = (s: string) => s.replace(/[`$"]/g, "`$&");

export class Script {
  private out: string[] = [];
  private depth = 0;
  constructor(
    readonly f: Flavor,
    title: string,
    strict = true,
  ) {
    if (f === "bash") {
      this.out.push("#!/usr/bin/env bash", `# ${title}`);
      if (strict) this.out.push("set -euo pipefail");
    } else {
      this.out.push(`# ${title}`);
      if (strict) this.out.push("$ErrorActionPreference = 'Stop'");
    }
    this.out.push("");
  }
  get bash() {
    return this.f === "bash";
  }
  private push(line: string) {
    this.out.push(line === "" ? "" : `${"  ".repeat(this.depth)}${line}`);
  }
  /** Renders an argument for this shell. */
  arg(a: Arg): string {
    if (typeof a === "string") return this.bash ? shq(a) : psq(a);
    if ("ref" in a) return this.bash ? `"\${${a.ref}}"` : `$${a.ref}`;
    const body = a.cat
      .map((p) => (typeof p === "string" ? (this.bash ? dqBash(p) : dqPs(p)) : this.bash ? `\${${p.ref}}` : `$($${p.ref})`))
      .join("");
    return `"${body}"`;
  }
  private words(args: readonly Arg[]): string {
    return args.map((a) => this.arg(a)).join(" ");
  }
  comment(text: string): this {
    for (const l of text.split("\n")) this.push(`# ${l}`.trimEnd());
    return this;
  }
  blank(): this {
    this.push("");
    return this;
  }
  raw(line: string): this {
    this.push(line);
    return this;
  }
  /** Variable assignment; `value` is a literal or an expression of this script (Ref/Cat). */
  set(name: string, value: Arg): this {
    this.push(this.bash ? `${name}=${this.arg(value)}` : `$${name} = ${this.arg(value)}`);
    return this;
  }
  /** Variable with an environment default: bash ${NAME:-default}; PowerShell $env:NAME or default. */
  setEnv(name: string, envName: string, def: string): this {
    this.push(
      this.bash ? `${name}="\${${envName}:-${dqBash(def)}}"` : `$${name} = if ($env:${envName}) { $env:${envName} } else { ${psq(def)} }`,
    );
    return this;
  }
  echo(text: Arg): this {
    this.push(this.bash ? `echo ${this.arg(text)}` : `Write-Host ${this.arg(text)}`);
    return this;
  }
  /** A native command that must succeed. */
  run(cmd: string, ...args: Arg[]): this {
    this.push([cmd, this.words(args)].filter(Boolean).join(" "));
    if (!this.bash) this.push(`if ($LASTEXITCODE -ne 0) { throw "${cmd} failed with exit code $LASTEXITCODE" }`);
    return this;
  }
  docker(...args: Arg[]): this {
    return this.run("docker", ...args);
  }
  /** Runs a command and ignores its result (used for best-effort steps). */
  tolerate(cmd: string, ...args: Arg[]): this {
    this.push(
      this.bash ? `${[cmd, this.words(args)].join(" ")} || true` : `${[cmd, this.words(args)].join(" ")}; $global:LASTEXITCODE = 0`,
    );
    return this;
  }
  /** Captures stdout of a command into a variable. */
  capture(name: string, cmd: string, ...args: Arg[]): this {
    const c = [cmd, this.words(args)].join(" ");
    this.push(this.bash ? `${name}="$(${c})"` : `$${name} = (${c})`);
    if (!this.bash) this.push(`if ($LASTEXITCODE -ne 0) { throw "${cmd} failed with exit code $LASTEXITCODE" }`);
    return this;
  }
  /** if <command succeeds> { ok } else { fail }. Output of the command is hidden. */
  branch(cmd: string, args: readonly Arg[], ok: (() => void) | null, otherwise?: (() => void) | null): this {
    const c = [cmd, this.words(args)].join(" ");
    if (this.bash) {
      this.push(`if ${c} >/dev/null 2>&1; then`);
      this.depth++;
      if (ok) ok();
      else this.push(":");
      this.depth--;
      if (otherwise) {
        this.push("else");
        this.depth++;
        otherwise();
        this.depth--;
      }
      this.push("fi");
    } else {
      this.push(`${c} *> $null`);
      this.push("if ($LASTEXITCODE -eq 0) {");
      this.depth++;
      if (ok) ok();
      this.depth--;
      if (otherwise) {
        this.push("} else {");
        this.depth++;
        otherwise();
        this.depth--;
      }
      this.push("}");
    }
    return this;
  }
  /** Condition on a variable holding text: non-empty. */
  ifSet(name: string, body: () => void): this {
    this.push(this.bash ? `if [ -n "\${${name}:-}" ]; then` : `if ($${name}) {`);
    this.depth++;
    body();
    this.depth--;
    this.push(this.bash ? "fi" : "}");
    return this;
  }
  /** Aborts with a message when the environment variable is empty. */
  requireEnv(envName: string): this {
    if (this.bash) this.push(`: "\${${envName}:?${envName} must be set}"`);
    else this.push(`if (-not $env:${envName}) { throw '${envName} must be set' }`);
    return this;
  }
  forEach(varName: string, values: readonly string[], body: () => void): this {
    if (this.bash) {
      this.push(`for ${varName} in ${values.map(shq).join(" ")}; do`);
      this.depth++;
      body();
      this.depth--;
      this.push("done");
    } else {
      this.push(`foreach ($${varName} in @(${values.map(psq).join(", ")})) {`);
      this.depth++;
      body();
      this.depth--;
      this.push("}");
    }
    return this;
  }
  sleep(seconds: number): this {
    this.push(this.bash ? `sleep ${seconds}` : `Start-Sleep -Seconds ${seconds}`);
    return this;
  }
  /** Waits until a container reports healthy (or running when it has no health check), up to `timeout` seconds; on failure runs `onFail` and exits 1. */
  waitHealthy(container: Arg, timeout: number, onFail?: () => void): this {
    const c = this.arg(container);
    const tpl = "{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}";
    if (this.bash) {
      this.push(`for _ in $(seq 1 ${Math.ceil(timeout / 2)}); do`);
      this.push(`  state="$(docker inspect --format '${tpl}' ${c} 2>/dev/null || true)"`);
      this.push('  if [ "$state" = "healthy" ] || [ "$state" = "running" ]; then break; fi');
      this.push("  sleep 2");
      this.push("done");
      this.push('if [ "$state" != "healthy" ] && [ "$state" != "running" ]; then');
      this.depth++;
      this.push(`echo "container did not become healthy within ${timeout}s (state: $state)" >&2`);
      onFail?.();
      this.push("exit 1");
      this.depth--;
      this.push("fi");
    } else {
      this.push("$state = ''");
      this.push(`for ($i = 0; $i -lt ${Math.ceil(timeout / 2)}; $i++) {`);
      this.push(`  $state = docker inspect --format '${tpl}' ${c} 2>$null`);
      this.push("  if ($state -eq 'healthy' -or $state -eq 'running') { break }");
      this.push("  Start-Sleep -Seconds 2");
      this.push("}");
      this.push("if ($state -ne 'healthy' -and $state -ne 'running') {");
      this.depth++;
      this.push(`Write-Host "container did not become healthy within ${timeout}s (state: $state)"`);
      onFail?.();
      this.push("exit 1");
      this.depth--;
      this.push("}");
    }
    return this;
  }
  die(message: string): this {
    this.push(this.bash ? `echo ${shq(message)} >&2` : `Write-Error ${psq(message)}`);
    this.push("exit 1");
    return this;
  }
  toString(): string {
    return `${this.out.join("\n").replace(/\n+$/, "")}\n`;
  }
}

/** Splits a command line for display: one option per line with continuation characters. */
export function wrapCmd(parts: readonly string[], flavor: Flavor, indent = "  "): string {
  const cont = flavor === "bash" ? " \\" : " `";
  return parts.map((p, i) => (i === 0 ? p : `${indent}${p}`)).join(`${cont}\n`);
}
