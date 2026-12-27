/* systemd unit file helpers: INI-style parser that keeps order and repeated keys, known [Timer] keys, and text builders for .timer and .service files. */

export interface UnitLine {
  line: number;
  section: string;
  key: string;
  value: string;
}
export interface UnitFile {
  sections: string[];
  entries: UnitLine[];
  problems: string[];
}

export function parseUnit(text: string): UnitFile {
  const entries: UnitLine[] = [];
  const sections: string[] = [];
  const problems: string[] = [];
  let section = "";
  const rows = text.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < rows.length; i++) {
    let l = rows[i].trim();
    if (l === "" || l.startsWith("#") || l.startsWith(";")) continue;
    // line continuation
    while (l.endsWith("\\") && i + 1 < rows.length) {
      l = `${l.slice(0, -1)} ${rows[++i].trim()}`;
    }
    const sec = /^\[([^\]]+)\]$/.exec(l);
    if (sec) {
      section = sec[1];
      if (!sections.includes(section)) sections.push(section);
      continue;
    }
    const kv = /^([A-Za-z][A-Za-z0-9]*)\s*=\s*(.*)$/.exec(l);
    if (!kv) {
      problems.push(`line ${i + 1}: not a section header and not Key=Value`);
      continue;
    }
    if (section === "") problems.push(`line ${i + 1}: ${kv[1]}= appears before any [Section]`);
    entries.push({ line: i + 1, section, key: kv[1], value: kv[2] });
  }
  return { sections, entries, problems };
}

export const get = (u: UnitFile, section: string, key: string): string[] =>
  u.entries.filter((e) => e.section === section && e.key === key).map((e) => e.value);

export const TIMER_KEYS = [
  "OnActiveSec",
  "OnBootSec",
  "OnStartupSec",
  "OnUnitActiveSec",
  "OnUnitInactiveSec",
  "OnCalendar",
  "AccuracySec",
  "RandomizedDelaySec",
  "FixedRandomDelay",
  "OnClockChange",
  "OnTimezoneChange",
  "Unit",
  "Persistent",
  "WakeSystem",
  "RemainAfterElapse",
  "DeferReactivation",
  "OnSuccess",
];
export const TRIGGER_KEYS = [
  "OnActiveSec",
  "OnBootSec",
  "OnStartupSec",
  "OnUnitActiveSec",
  "OnUnitInactiveSec",
  "OnCalendar",
  "OnClockChange",
  "OnTimezoneChange",
];
export const SERVICE_KEYS = [
  "Type",
  "ExecStart",
  "ExecStartPre",
  "ExecStartPost",
  "ExecStop",
  "ExecReload",
  "User",
  "Group",
  "WorkingDirectory",
  "Environment",
  "EnvironmentFile",
  "TimeoutStartSec",
  "TimeoutStopSec",
  "Restart",
  "Nice",
  "IOSchedulingClass",
  "IOSchedulingPriority",
  "CPUQuota",
  "MemoryMax",
  "StandardOutput",
  "StandardError",
  "SyslogIdentifier",
  "NoNewPrivileges",
  "PrivateTmp",
  "ProtectSystem",
  "ProtectHome",
  "ReadWritePaths",
  "ReadOnlyPaths",
  "PrivateDevices",
  "ProtectKernelTunables",
  "ProtectControlGroups",
  "RestrictAddressFamilies",
  "CapabilityBoundingSet",
  "RemainAfterExit",
  "UMask",
  "LockPersonality",
  "MemoryDenyWriteExecute",
  "RestrictNamespaces",
  "SystemCallFilter",
  "StateDirectory",
  "RuntimeDirectory",
  "LogsDirectory",
  "CacheDirectory",
  "ConfigurationDirectory",
  "ProtectKernelModules",
  "RestrictRealtime",
  "PrivateUsers",
];
export const UNIT_KEYS = [
  "Description",
  "Documentation",
  "After",
  "Before",
  "Wants",
  "Requires",
  "Requisite",
  "BindsTo",
  "PartOf",
  "Conflicts",
  "OnFailure",
  "OnSuccess",
  "ConditionPathExists",
  "ConditionPathIsDirectory",
  "ConditionHost",
  "ConditionACPower",
  "AssertPathExists",
  "StartLimitIntervalSec",
  "StartLimitBurst",
  "RefuseManualStart",
  "RefuseManualStop",
];

/** Escapes a value for use in a unit file: % becomes %% (specifier escape). Newlines are rejected by the caller. */
export const unitEsc = (s: string): string => s.replace(/%/g, "%%");

/** True for an absolute path or one of the allowed command prefixes (- @ : + !) followed by an absolute path. */
export const absCommand = (cmd: string): boolean => /^[-@:+!]*\/[^\s]*/.test(cmd.trim());

export interface TimerParts {
  description: string;
  triggers: string[];
  persistent?: boolean;
  accuracy?: string;
  randomized?: string;
  fixedRandom?: boolean;
  unit?: string;
  wakeSystem?: boolean;
  after?: string[];
}

/** Builds the text of a .timer unit. */
export function timerText(t: TimerParts): string {
  const L = ["[Unit]", `Description=${unitEsc(t.description)}`];
  if (t.after && t.after.length) L.push(`After=${t.after.join(" ")}`);
  L.push("", "[Timer]", ...t.triggers);
  if (t.accuracy) L.push(`AccuracySec=${t.accuracy}`);
  if (t.randomized) L.push(`RandomizedDelaySec=${t.randomized}`);
  if (t.fixedRandom) L.push("FixedRandomDelay=true");
  if (t.persistent !== undefined) L.push(`Persistent=${t.persistent ? "true" : "false"}`);
  if (t.wakeSystem) L.push("WakeSystem=true");
  if (t.unit) L.push(`Unit=${t.unit}`);
  L.push("", "[Install]", "WantedBy=timers.target");
  return `${L.join("\n")}\n`;
}

export interface ServiceParts {
  description: string;
  exec: string;
  user?: string;
  group?: string;
  workdir?: string;
  envFile?: string;
  env?: string[];
  type?: string;
  timeout?: string;
  harden?: boolean;
  readWrite?: string[];
  after?: string[];
  wants?: string[];
  onFailure?: string;
  nice?: number;
  identifier?: string;
}

/** Builds the text of a oneshot .service unit (no [Install] section: a timer starts it). */
export function serviceText(s: ServiceParts): string {
  const unit = ["[Unit]", `Description=${unitEsc(s.description)}`];
  if (s.after?.length) unit.push(`After=${s.after.join(" ")}`);
  if (s.wants?.length) unit.push(`Wants=${s.wants.join(" ")}`);
  if (s.onFailure) unit.push(`OnFailure=${s.onFailure}`);
  const svc = ["[Service]", `Type=${s.type ?? "oneshot"}`, `ExecStart=${unitEsc(s.exec)}`];
  if (s.user) svc.push(`User=${s.user}`);
  if (s.group) svc.push(`Group=${s.group}`);
  if (s.workdir) svc.push(`WorkingDirectory=${s.workdir}`);
  for (const e of s.env ?? []) svc.push(`Environment=${e.includes(" ") ? `"${e.replace(/"/g, "")}"` : e}`);
  if (s.envFile) svc.push(`EnvironmentFile=${s.envFile}`);
  if (s.timeout) svc.push(`TimeoutStartSec=${s.timeout}`);
  if (s.nice !== undefined && s.nice !== 0) svc.push(`Nice=${s.nice}`);
  if (s.identifier) svc.push(`SyslogIdentifier=${s.identifier}`);
  if (s.harden) {
    svc.push(
      "# Hardening: remove any line that stops your script from working.",
      "NoNewPrivileges=true",
      "PrivateTmp=true",
      "ProtectSystem=strict",
      "ProtectHome=read-only",
      "ProtectKernelTunables=true",
      "ProtectControlGroups=true",
      "ProtectKernelModules=true",
      "RestrictSUIDSGID=true",
      "LockPersonality=true",
      "RestrictRealtime=true",
    );
    if (s.readWrite?.length) svc.push(`ReadWritePaths=${s.readWrite.join(" ")}`);
  }
  return `${unit.join("\n")}\n\n${svc.join("\n")}\n`;
}
