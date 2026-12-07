/* All 20 Project & Productivity Tools (100% browser-side, port of proj_tools.py). */
import { PDFDocument, rgb, StandardFonts } from "@cantoo/pdf-lib";
import DecimalBase from "decimal.js";
import catalog from "../../../../../shadowtools-backend/src/main/resources/catalog/project-productivity-tools.json";
import { addDays, daysInMonth, fromOrdinal, iso, parseIsoDate, toOrdinal, weekday, type Ymd } from "../shared/dates";
import { buildPdfDoc, parseHexColor, safeText, wrapLines } from "../shared/pdf-doc";
import { commaNum, formatG, pyFixed, pyRound } from "../shared/py";
import { csvRead } from "../shared/pytext";
import { FileOut, TextOut } from "../shared/report";
import { linesOf, xErr, xkitEngine } from "../shared/xkit";

const MM = 72 / 25.4;
const Dec = DecimalBase.clone({ precision: 28, rounding: DecimalBase.ROUND_HALF_EVEN });
const q2 = (x: DecimalBase) => x.toDecimalPlaces(2, DecimalBase.ROUND_HALF_EVEN).toFixed(2);
const commaStr = (s: string) => {
  const [i, f] = s.split(".");
  const neg = i.startsWith("-");
  const body = (neg ? i.slice(1) : i).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + body + (f !== undefined ? `.${f}` : "");
};
const rPy = (x: number, nd = 2) => Number(pyRound(x, nd));
const fN = (x: number, nd: number) => pyFixed(x, nd);
const gFmt = (x: number) => formatG(x, 6);

const MONTHS_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WDAYS_FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseDate(v: string, label = "The date"): Ymd {
  const s = String(v ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw xErr("INVALID_DATE", `${label} must be YYYY-MM-DD, not '${s.slice(0, 20)}'.`);
  const d = parseIsoDate(s);
  if (!d) throw xErr("INVALID_DATE", `${label} is not a valid date.`);
  return d;
}

function isoWeekKey(d: Ymd): string {
  const ord = toOrdinal(d);
  const wd = weekday(d);
  const thu = fromOrdinal(ord + (3 - wd));
  const jan4 = { y: thu.y, m: 1, d: 4 };
  const mon1Ord = toOrdinal(jan4) - weekday(jan4);
  const wk = Math.floor((ord - wd - mon1Ord) / 7) + 1;
  return `${thu.y}-${wk}`;
}

function parseNum(v: unknown, label = "A number", lo?: number, hi?: number): number {
  const s = String(v ?? "").trim().replace(/,/g, "");
  const x = s === "" ? NaN : Number(s);
  if (Number.isNaN(x)) throw xErr("INVALID_NUMBER", `${label} must be a number, not '${String(v).slice(0, 20)}'.`);
  if (!Number.isFinite(x) || (lo !== undefined && x < lo) || (hi !== undefined && x > hi)) {
    throw xErr("INVALID_NUMBER", `${label} must be between ${lo} and ${hi}.`);
  }
  return x;
}

function splitParts(ln: string, n: number, label: string, sep = "|"): string[] {
  const parts = ln.split(sep).map((x) => x.trim());
  if (parts.length < n) throw xErr("INVALID_LINE", `'${ln.slice(0, 40)}' needs ${n} parts separated by ${sep}: ${label}`);
  return parts;
}

const htmlEsc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

function csvEncode(rows: string[][], lineterminator = "\r\n"): string {
  return (
    rows
      .map((r) =>
        r
          .map((c) => {
            const s = String(c);
            return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(","),
      )
      .join(lineterminator) + lineterminator
  );
}

function parseTable(raw: string, header = true, minCols = 2, label = "rows") {
  const rows = csvRead(String(raw ?? "").trim()).filter((r) => r.some((c) => c.trim()));
  if (!rows.length) throw xErr("EMPTY_INPUT", `Please paste at least one row of ${label}.`);
  const heads = header ? rows[0].map((c) => c.trim()) : [];
  const data = header ? rows.slice(1) : rows;
  if (!data.length) throw xErr("EMPTY_INPUT", `Please include data rows below the header for ${label}.`);
  if (Math.max(...data.map((r) => r.length)) < minCols) {
    throw xErr("TOO_FEW_COLUMNS", `Expected at least ${minCols} columns in ${label}.`);
  }
  return { heads, rows: data };
}

function findCol(heads: string[], names: string[], required = true): number {
  const low = heads.map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"));
  for (const n of names) {
    const i = low.indexOf(n);
    if (i >= 0) return i;
  }
  if (required) throw xErr("MISSING_COLUMN", `Could not find a '${names[0]}' column in: ${heads.join(", ")}`);
  return -1;
}

function parseHm(s: string, where: string): number {
  const parts = s.trim().split(":");
  if (parts.length !== 2 || !/^-?\d+$/.test(parts[0].trim()) || !/^-?\d+$/.test(parts[1].trim())) {
    throw xErr("INVALID_TIME", `${where}: '${s.slice(0, 10)}' is not a time like 09:30.`);
  }
  const h = Number(parts[0].trim());
  const m = Number(parts[1].trim());
  if (!(h >= 0 && h <= 24 && m >= 0 && m < 60)) {
    throw xErr("INVALID_TIME", `${where}: '${s.slice(0, 10)}' is not a real time.`);
  }
  return h * 60 + m;
}

function addWorkingDays(start: Ymd, n: number, weekends: boolean): Ymd {
  let d = start;
  while (!weekends && weekday(d) >= 5) d = addDays(d, 1);
  let k = 0;
  while (k < n) {
    d = addDays(d, 1);
    if (weekends || weekday(d) < 5) k++;
  }
  return d;
}

function normCdf(x: number, mean: number, sd: number): number {
  const z = (x - mean) / (sd * Math.SQRT2);
  const t = 1 / (1 + 0.3275911 * Math.abs(z));
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-z * z);
  return 0.5 * (1 + (z >= 0 ? y : -y));
}

async function svgToPngBlob(svg: string, w: number, h: number, scale: number): Promise<Blob> {
  if (typeof document === "undefined" || typeof Image === "undefined") {
    throw xErr("RENDER_FAILED", "The matrix could not be drawn as a PNG. Try SVG.");
  }
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("img load failed"));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d ctx");
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, w, h);
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!pngBlob) throw new Error("toBlob failed");
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const RATINGS: [number, number, string, string][] = [
  [1, 4, "Low", "#4ADE80"],
  [5, 9, "Medium", "#FACC15"],
  [10, 16, "High", "#FB923C"],
  [17, 25, "Critical", "#EF4444"],
];
const getRating = (score: number) => RATINGS.find(([lo, hi]) => score >= lo && score <= hi)!;

export const PROJ_ENGINES = xkitEngine(catalog, {
  "timesheet-billable-hours-generator": async (p) => {
    const days = new Map<string, [Ymd, [DecimalBase, string, boolean][]]>();
    const rows: [Ymd, string, number, string, DecimalBase, boolean][] = [];
    const lns = linesOf(p.entries, 500);
    for (let i = 0; i < lns.length; i++) {
      const pr = splitParts(lns[i], 3, "date | start-end | break | project | billable");
      const [dS, span, brk] = pr;
      const proj = pr[3] ?? "";
      const bill = pr[4] ?? "yes";
      const d = parseDate(dS, `The date on line ${i + 1}`);
      const dash = span.indexOf("-");
      const a = dash >= 0 ? span.slice(0, dash) : span;
      const b = dash >= 0 ? span.slice(dash + 1) : "";
      const s = parseHm(a, `Line ${i + 1} start`);
      const e = parseHm(b, `Line ${i + 1} end`);
      if (e <= s) throw xErr("INVALID_TIME", `Line ${i + 1}: the end time must be after the start time.`);
      const br = Math.trunc(parseNum(brk || "0", `The break on line ${i + 1}`, 0, 1440));
      if (br >= e - s) throw xErr("INVALID_TIME", `Line ${i + 1}: the break is longer than the shift.`);
      const hrs = new Dec(e - s - br).div(60);
      const billable = ["yes", "y", "true", "1", ""].includes(bill.trim().toLowerCase());
      const key = iso(d);
      if (!days.has(key)) days.set(key, [d, []]);
      days.get(key)![1].push([hrs, proj, billable]);
      rows.push([d, `${a.trim()}-${b.trim()}`, br, proj, hrs, billable]);
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please add at least one entry.");
    const dl = new Dec(String(p.daily_limit));
    const wl = new Dec(String(p.weekly_limit));
    const perDay: Record<string, unknown>[] = [];
    const weeklyReg: Record<string, DecimalBase> = {};
    let regTotal = new Dec(0);
    let otTotal = new Dec(0);
    let billReg = new Dec(0);
    let billOt = new Dec(0);
    for (const key of Array.from(days.keys()).sort()) {
      const [d, items] = days.get(key)!;
      const tot = items.reduce((a, [h]) => a.plus(h), new Dec(0));
      const bil = items.reduce((a, [h, , b]) => (b ? a.plus(h) : a), new Dec(0));
      let ot = tot.gt(dl) ? tot.minus(dl) : new Dec(0);
      let reg = tot.minus(ot);
      const wk = isoWeekKey(d);
      const usedWk = weeklyReg[wk] ?? new Dec(0);
      const room = wl.gt(usedWk) ? wl.minus(usedWk) : new Dec(0);
      if (reg.gt(room)) {
        ot = ot.plus(reg.minus(room));
        reg = room;
      }
      weeklyReg[wk] = usedWk.plus(reg);
      const share = tot.isZero() ? new Dec(0) : bil.div(tot);
      regTotal = regTotal.plus(reg);
      otTotal = otTotal.plus(ot);
      billReg = billReg.plus(reg.mul(share));
      billOt = billOt.plus(ot.mul(share));
      perDay.push({
        date: key,
        weekday: WDAYS_SHORT[weekday(d)],
        hours: q2(tot),
        regular: q2(reg),
        overtime: q2(ot),
        "billable hours": q2(bil),
      });
    }
    const rate = new Dec(String(p.rate));
    const amount = billReg.mul(rate).plus(billOt.mul(rate).mul(new Dec(String(p.ot_mult))));
    const cur = String(p.currency).trim();
    const summary = {
      totalHours: q2(regTotal.plus(otTotal)),
      regularHours: q2(regTotal),
      overtimeHours: q2(otTotal),
      billableHours: q2(billReg.plus(billOt)),
      billableAmount: !rate.isZero() ? `${cur}${commaStr(q2(amount))}` : "no rate given",
      daysWorked: perDay.length,
    };
    const sortedRows = [...rows].sort((a, b) => toOrdinal(a[0]) - toOrdinal(b[0]));
    if (p.format === "csv") {
      const csvRows: string[][] = [
        ["date", "time", "break_min", "project", "hours", "billable"],
        ...sortedRows.map(([d, span, br, proj, h, bl]) => [iso(d), span, String(br), proj, q2(h), bl ? "yes" : "no"]),
        [],
        ["total hours", summary.totalHours, "overtime", summary.overtimeHours, "billable", summary.billableHours],
      ];
      return new TextOut(csvEncode(csvRows), "timesheet.csv", "text/csv", summary);
    }
    if (p.format === "pdf") {
      const tr = sortedRows.map(([d, span, , proj, h, bl]) => [iso(d), span, proj || "-", q2(h), bl ? "yes" : "no"]);
      const pdf = await buildPdfDoc({
        title: "Timesheet",
        fromBlock: p.name,
        toBlock: "",
        meta: [
          ["From", iso(sortedRows[0][0])],
          ["To", iso(sortedRows[sortedRows.length - 1][0])],
        ],
        columns: ["Date", "Time", "Project", "Hours", "Billable"],
        rows: tr,
        colWidths: [0.18, 0.22, 0.32, 0.14, 0.14],
        totalsRows: [
          ["Regular hours", summary.regularHours],
          ["Overtime hours", summary.overtimeHours],
          ["Billable hours", summary.billableHours],
          ...(!rate.isZero() ? ([["Billable amount", summary.billableAmount]] as [string, string][]) : []),
        ],
        footer: "Timesheet",
      });
      return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "timesheet.pdf", summary);
    }
    return { answer: `${summary.totalHours} hours, ${summary.overtimeHours} overtime`, ...summary, byDay: perDay };
  },

  "project-milestone-deadline-planner": (p) => {
    const start = parseDate(p.start, "The start date");
    const tasks: Record<string, { name: string; dur: number; deps: string[]; es: number; ef: number; ls: number; lf: number; slack: number }> = {};
    const order: string[] = [];
    const lns = linesOf(p.tasks, 500);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_LINE", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: id | name | working days | depends on.`);
      const tid = parts[0];
      if (!tid || tid in tasks) throw xErr("DUPLICATE_ID", `The task id '${tid.slice(0, 20)}' on line ${i + 1} is empty or used twice.`);
      const dur = Math.trunc(parseNum(parts[2], `The duration on line ${i + 1}`, 0, 3650));
      const deps = (parts[3] ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      tasks[tid] = { name: parts[1], dur, deps, es: 0, ef: 0, ls: 0, lf: 0, slack: 0 };
      order.push(tid);
    }
    if (!order.length) throw xErr("EMPTY_INPUT", "Please add at least one task.");
    for (const tid of order) {
      for (const dep of tasks[tid].deps) {
        if (!(dep in tasks)) throw xErr("UNKNOWN_DEPENDENCY", `Task ${tid} depends on '${dep.slice(0, 20)}', which is not in the list.`);
        if (dep === tid) throw xErr("CYCLE", `Task ${tid} depends on itself.`);
      }
    }
    const state: Record<string, number> = {};
    const topo: string[] = [];
    const visit = (x: string, trail: string[]) => {
      if (state[x] === 2) return;
      if (state[x] === 1) throw xErr("CYCLE", `The dependencies form a loop: ${[...trail, x].join(" -> ")}`);
      state[x] = 1;
      for (const d of tasks[x].deps) visit(d, [...trail, x]);
      state[x] = 2;
      topo.push(x);
    };
    for (const x of order) visit(x, []);
    for (const x of topo) {
      const t = tasks[x];
      t.es = t.deps.length ? Math.max(...t.deps.map((d) => tasks[d].ef)) : 0;
      t.ef = t.es + t.dur;
    }
    const end = Math.max(...order.map((x) => tasks[x].ef));
    const succ: Record<string, string[]> = {};
    for (const x of order) succ[x] = order.filter((y) => tasks[y].deps.includes(x));
    for (const x of [...topo].reverse()) {
      const t = tasks[x];
      t.lf = succ[x].length ? Math.min(...succ[x].map((s) => tasks[s].ls)) : end;
      t.ls = t.lf - t.dur;
      t.slack = t.ls - t.es;
    }
    const crit = order.filter((x) => tasks[x].slack === 0);
    const idxOf = new Map(order.map((k, i) => [k, i]));
    const rows = [...order]
      .sort((a, b) => tasks[a].es - tasks[b].es || idxOf.get(a)! - idxOf.get(b)!)
      .map((x) => {
        const t = tasks[x];
        const sd = t.es ? addWorkingDays(start, t.es, p.weekends) : addWorkingDays(start, 0, p.weekends);
        const fd = t.dur ? addWorkingDays(start, Math.max(t.ef - 1, 0), p.weekends) : sd;
        return {
          id: x,
          task: t.name,
          days: t.dur,
          start: iso(sd),
          finish: iso(fd),
          "slack days": t.slack,
          critical: t.slack === 0 ? "yes" : "",
          type: t.dur === 0 ? "milestone" : "task",
        };
      });
    const finish = addWorkingDays(start, Math.max(end - 1, 0), p.weekends);
    const d: Record<string, unknown> = {
      answer: `Project ends ${iso(finish)} after ${end} working days; critical path ${crit.join(" > ")}`,
      projectStart: iso(addWorkingDays(start, 0, p.weekends)),
      projectEnd: iso(finish),
      totalWorkingDays: end,
      criticalPath: crit.join(" > "),
      schedule: rows,
    };
    if (String(p.deadline).trim()) {
      const dl = parseDate(p.deadline, "The deadline");
      const diff = toOrdinal(dl) - toOrdinal(finish);
      d.deadlineCheck = diff >= 0 ? `On time: ${diff} calendar days to spare` : `LATE by ${-diff} calendar days`;
    }
    return d;
  },

  "sprint-velocity-capacity-planner": (p) => {
    const rows: Record<string, unknown>[] = [];
    let fullH = 0;
    let capH = 0;
    let fullD = 0;
    let availD = 0;
    const lns = linesOf(p.members, 100);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_LINE", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: name | days in sprint | days off.`);
      const days = parseNum(parts[1], `Days on line ${i + 1}`, 0, 60);
      const off = parseNum(parts[2], `Days off on line ${i + 1}`, 0, 60);
      if (off > days) throw xErr("INVALID_LINE", `Line ${i + 1}: days off cannot be more than the sprint days.`);
      const hpd = parts.length > 3 && parts[3] ? parseNum(parts[3], `Hours per day on line ${i + 1}`, 0.5, 24) : 6.0;
      const cap = (days - off) * hpd * p.focus;
      fullH += days * hpd * p.focus;
      capH += cap;
      fullD += days;
      availD += days - off;
      rows.push({ member: parts[0], "available days": gFmt(days - off), "focus hours": fN(cap, 1) });
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please add at least one team member.");
    const vel = String(p.velocities)
      .replace(/[\n;]/g, ",")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => parseNum(x, "A velocity", 0, 10000));
    const ratio = fullD ? availD / fullD : 0;
    const d: Record<string, unknown> = {
      teamFocusHours: rPy(capH, 1),
      fullAttendanceHours: rPy(fullH, 1),
      availability: `${fN(ratio * 100, 1)}%`,
      members: rows,
    };
    if (p.hours_per_point) d.pointsFromHours = Math.floor(capH / p.hours_per_point);
    let answer: string;
    if (vel.length) {
      const last = vel.slice(-p.window);
      const avg = last.reduce((a, b) => a + b, 0) / last.length;
      const sd = last.length > 1 ? Math.sqrt(last.reduce((a, v) => a + (v - avg) ** 2, 0) / last.length) : 0.0;
      const commit = avg * ratio;
      d.sprintsUsed = last.length;
      d.averageVelocity = rPy(avg, 2);
      d.velocityStdDev = rPy(sd, 2);
      d.suggestedCommitment = Math.floor(commit);
      d.likelyRange = `${Math.max(0, Math.floor(commit - sd * ratio))} to ${Math.ceil(commit + sd * ratio)}`;
      answer = `Commit to about ${Math.floor(commit)} points (${fN(ratio * 100, 0)}% availability)`;
    } else {
      answer = `Capacity ${fN(capH, 1)} focus hours`;
    }
    return { answer, ...d };
  },

  "raci-responsibility-matrix-builder": (p) => {
    const { heads, rows } = parseTable(p.matrix, true, 2, "matrix");
    const roles = heads.slice(1).map((h) => h.trim());
    const issues: string[] = [];
    const table: string[][] = [];
    const counts: Record<string, number> = { R: 0, A: 0, C: 0, I: 0 };
    const roleload: Record<string, number> = Object.fromEntries(roles.map((r) => [r, 0]));
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const n = i + 2;
      const cells = Array.from({ length: roles.length }, (_, j) => String(r[j + 1] ?? "").trim().toUpperCase().replace(/ /g, ""));
      roles.forEach((rl_, j) => {
        const c = cells[j];
        const clean = c.replace(/\//g, "");
        for (const ch of clean) {
          if (!"RACI".includes(ch)) {
            issues.push(`Row ${n} (${String(r[0]).slice(0, 30)}): '${c}' under ${rl_} has a letter that is not R, A, C or I.`);
            break;
          }
        }
        for (const ch of new Set(clean)) {
          if ("RACI".includes(ch)) {
            counts[ch]++;
            if ("RA".includes(ch)) roleload[rl_]++;
          }
        }
      });
      const a = cells.filter((c) => c.includes("A")).length;
      const rr = cells.filter((c) => c.includes("R")).length;
      if (a === 0) issues.push(`'${String(r[0]).slice(0, 30)}' has no Accountable (A).`);
      if (a > 1) issues.push(`'${String(r[0]).slice(0, 30)}' has ${a} Accountable roles; there must be exactly one.`);
      if (rr === 0) issues.push(`'${String(r[0]).slice(0, 30)}' has no Responsible (R).`);
      table.push([String(r[0]).trim(), ...cells]);
    }
    if (!table.length) throw xErr("EMPTY_INPUT", "The matrix has no task rows.");
    for (const [rl_, cnt] of Object.entries(roleload)) {
      if (cnt === 0) issues.push(`${rl_} has no R or A on any task (check whether this role is needed).`);
    }
    const head = ["Task", ...roles];
    const md =
      `| ${head.join(" | ")} |\n|${"---|".repeat(head.length)}\n` +
      `${table.map((r) => `| ${r.map((c) => c.replace(/\|/g, "/")).join(" | ")} |`).join("\n")}\n`;
    const htm =
      `<table>\n<thead><tr>${head.map((h) => `<th>${htmlEsc(h)}</th>`).join("")}</tr></thead>\n<tbody>\n` +
      `${table.map((r) => `<tr>${r.map((c) => `<td>${htmlEsc(c)}</td>`).join("")}</tr>`).join("\n")}\n</tbody>\n</table>\n`;
    const meta = { tasks: table.length, roles: roles.length, problems: issues.length, valid: !issues.length };
    if (p.format === "md") return new TextOut(md, "raci-matrix.md", "text/markdown", meta);
    if (p.format === "html") return new TextOut(htm, "raci-matrix.html", "text/html", meta);
    if (p.format === "csv") return new TextOut(csvEncode([head, ...table]), "raci-matrix.csv", "text/csv", meta);
    const d: Record<string, unknown> = {
      answer: !issues.length ? "The matrix is valid" : `${issues.length} problem(s) found`,
      valid: !issues.length ? "yes" : "no",
      tasks: table.length,
      roles: roles.length,
      responsible: counts.R,
      accountable: counts.A,
      consulted: counts.C,
      informed: counts.I,
    };
    if (issues.length) d.problemList = issues.slice(0, 100).map((x) => ({ problem: x }));
    d.markdownTable = md.trimEnd();
    return d;
  },

  "pert-three-point-estimator": (p) => {
    const rows: Record<string, unknown>[] = [];
    let totE = 0;
    let totV = 0;
    const lns = linesOf(p.tasks, 300);
    for (let i = 0; i < lns.length; i++) {
      const [n, oS, mS, peS] = splitParts(lns[i], 4, "name | optimistic | most likely | pessimistic");
      const o = parseNum(oS, `Optimistic on line ${i + 1}`, 0, 1e9);
      const m = parseNum(mS, `Most likely on line ${i + 1}`, 0, 1e9);
      const pe = parseNum(peS, `Pessimistic on line ${i + 1}`, 0, 1e9);
      if (!(o <= m && m <= pe)) {
        throw xErr("INVALID_ESTIMATE", `Line ${i + 1} ('${n.slice(0, 30)}'): the estimates must go optimistic <= most likely <= pessimistic.`);
      }
      const e = (o + 4 * m + pe) / 6;
      const sd = (pe - o) / 6;
      totE += e;
      totV += sd * sd;
      rows.push({
        task: n,
        optimistic: gFmt(o),
        "most likely": gFmt(m),
        pessimistic: gFmt(pe),
        expected: fN(e, 2),
        "std dev": fN(sd, 2),
        "95% range": `${fN(Math.max(e - 1.96 * sd, o), 2)} to ${fN(Math.min(e + 1.96 * sd, pe), 2)}`,
      });
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please add at least one task.");
    const sd = Math.sqrt(totV);
    const u = String(p.unit).trim() || "units";
    const d: Record<string, unknown> = {
      answer: `Expected ${fN(totE, 2)} ${u}, 95% between ${fN(Math.max(totE - 1.96 * sd, 0), 2)} and ${fN(totE + 1.96 * sd, 2)}`,
      expectedTotal: `${fN(totE, 2)} ${u}`,
      totalStdDev: fN(sd, 2),
      range68: `${fN(Math.max(totE - sd, 0), 2)} to ${fN(totE + sd, 2)}`,
      range95: `${fN(Math.max(totE - 1.96 * sd, 0), 2)} to ${fN(totE + 1.96 * sd, 2)}`,
      tasks: rows,
    };
    if (p.deadline && sd > 0) d.chanceToMeetDeadline = `${fN(normCdf(p.deadline, totE, sd) * 100, 1)}%`;
    else if (p.deadline) d.chanceToMeetDeadline = totE <= p.deadline ? "100%" : "0%";
    return d;
  },

  "meeting-agenda-minutes-formatter": async (p) => {
    const d = parseDate(p.date, "The date");
    const att = String(p.attendees).replace(/,/g, "\n").split("\n").map((a) => a.trim()).filter(Boolean);
    const agenda = linesOf(p.agenda, 100);
    const decisions = linesOf(p.decisions, 100);
    const acts: [string, string, string][] = [];
    const aLns = linesOf(p.actions, 100);
    for (let i = 0; i < aLns.length; i++) {
      const parts = aLns[i].split("|").map((x) => x.trim());
      const o = parts[0] ?? "";
      const t = parts[1] ?? "";
      const due = parts[2] ?? "";
      if (due) parseDate(due, `The due date on action ${i + 1}`);
      acts.push([o, t, due]);
    }
    const meta = { attendees: att.length, agendaItems: agenda.length, decisions: decisions.length, actionItems: acts.length };
    if (p.format === "pdf") {
      const pdf = await buildPdfDoc({
        title: "Meeting minutes",
        fromBlock: p.title,
        toBlock: "",
        meta: [
          ["Date", iso(d)],
          ["When / where", p.time],
        ],
        columns: acts.length ? ["Owner", "Action", "Due"] : undefined,
        rows: acts.length ? acts.map(([o, t, due]) => [o, t, due || "-"]) : undefined,
        colWidths: [0.2, 0.62, 0.18],
        sections: [
          ["Attendees", att.join(", ")],
          ["Agenda", agenda.map((a, i) => `${i + 1}. ${a}`).join("\n")],
          ["Discussion", p.notes],
          ["Decisions", decisions.map((x) => `- ${x}`).join("\n")],
        ],
        footer: String(p.title).slice(0, 80),
        accent: "#374151",
      });
      return new FileOut(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), "meeting-minutes.pdf", meta);
    }
    const out = [`# ${p.title}`, "", `**Date:** ${iso(d)}${String(p.time).trim() ? `  \n**When / where:** ${p.time}` : ""}`, ""];
    if (att.length) out.push("## Attendees", "", ...att.map((a) => `- ${a}`), "");
    if (agenda.length) out.push("## Agenda", "", ...agenda.map((a, i) => `${i + 1}. ${a}`), "");
    if (String(p.notes).trim()) out.push("## Discussion", "", String(p.notes).trim(), "");
    if (decisions.length) out.push("## Decisions", "", ...decisions.map((x) => `- ${x}`), "");
    if (acts.length) out.push("## Action items", "", "| Owner | Action | Due |", "|---|---|---|", ...acts.map(([o, t, due]) => `| ${o} | ${t.replace(/\|/g, "/")} | ${due || "-"} |`), "");
    return new TextOut(out.join("\n"), "meeting-minutes.md", "text/markdown", meta);
  },

  "eisenhower-task-prioritizer": (p) => {
    const t = p.threshold;
    const quad: Record<string, [string, number, number][]> = { "1 Do first": [], "2 Schedule": [], "3 Delegate": [], "4 Eliminate": [] };
    const lns = linesOf(p.tasks, 300);
    for (let i = 0; i < lns.length; i++) {
      const [n, uS, imS] = splitParts(lns[i], 3, "name | urgency | importance");
      const u = parseNum(uS, `Urgency on line ${i + 1}`, 1, 10);
      const im = parseNum(imS, `Importance on line ${i + 1}`, 1, 10);
      const k = u >= t && im >= t ? "1 Do first" : im >= t ? "2 Schedule" : u >= t ? "3 Delegate" : "4 Eliminate";
      quad[k].push([n, u, im]);
    }
    const total = Object.values(quad).reduce((a, v) => a + v.length, 0);
    if (!total) throw xErr("EMPTY_INPUT", "Please add at least one task.");
    const advice: Record<string, string> = {
      "1 Do first": "Do these now.",
      "2 Schedule": "Block time in your calendar.",
      "3 Delegate": "Hand off or batch these.",
      "4 Eliminate": "Drop or postpone these.",
    };
    const d: Record<string, unknown> = {
      answer: `${quad["1 Do first"].length} to do first, ${quad["2 Schedule"].length} to schedule, ${quad["3 Delegate"].length} to delegate, ${quad["4 Eliminate"].length} to drop`,
      tasks: total,
    };
    const order: Record<string, unknown>[] = [];
    for (const [k, v] of Object.entries(quad)) {
      v.sort((a, b) => (b[2] * 2 + b[1]) - (a[2] * 2 + a[1]) || a[0].localeCompare(b[0]));
      d[`${k.slice(2).toLowerCase().replace(/ /g, "")}Count`] = v.length;
      v.forEach(([n, u, im], idx) => {
        order.push({ quadrant: k.slice(2), rank: idx + 1, task: n, urgency: gFmt(u), importance: gFmt(im), advice: advice[k] });
      });
    }
    d.plan = order;
    return d;
  },

  "habit-tracker-printable-pdf": async (p) => {
    const habits = linesOf(p.habits, 40);
    if (!habits.length) throw xErr("EMPTY_INPUT", "Please add at least one habit.");
    const s = String(p.month).trim();
    let ndays: number;
    let first: Ymd;
    let label: string;
    try {
      if (p.span === "month") {
        const y = Number(s.slice(0, 4));
        const m = Number(s.slice(5, 7));
        if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) throw new Error();
        ndays = daysInMonth(y, m);
        first = { y, m, d: 1 };
        label = `${MONTHS_FULL[m - 1]} ${y}`;
      } else {
        const d = parseIsoDate(s.length === 10 ? s : `${s}-01`);
        if (!d) throw new Error();
        first = d;
        ndays = 7;
        label = `Week of ${iso(first)}`;
      }
    } catch {
      throw xErr("INVALID_DATE", "Enter a month like 2026-02 or a week start like 2026-02-02.");
    }
    const [W, H] = p.paper === "LETTER" ? [792, 612] : [841.89, 595.28];
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const page = pdf.addPage([W, H]);
    const m = 12 * MM;
    const acc = parseHexColor(p.accent);
    page.drawText(safeText(String(p.title).slice(0, 60)), { x: m, y: H - m - 6, size: 18, font: bold, color: acc });
    page.drawText(safeText(label), { x: m, y: H - m - 22, size: 11, font, color: rgb(0.3, 0.3, 0.3) });
    const nrows = habits.length + p.extra_rows;
    const namew = 58 * MM;
    const top = H - m - 34;
    const cw = (W - 2 * m - namew) / ndays;
    const rh = Math.min(11 * MM, (top - m - 8 * MM) / (nrows + 1));
    for (let d_ = 0; d_ < ndays; d_++) {
      const dd = addDays(first, d_);
      const x = m + namew + d_ * cw;
      page.drawRectangle({ x, y: top - rh, width: cw, height: rh, color: acc });
      const lbl = p.span === "month" ? String(dd.d) : `${WDAYS_SHORT[weekday(dd)]} ${dd.d}`;
      page.drawText(lbl, { x: x + cw / 2 - bold.widthOfTextAtSize(lbl, 7) / 2, y: top - rh / 2 + 1, size: 7, font: bold, color: rgb(1, 1, 1) });
    }
    page.drawRectangle({ x: m, y: top - rh, width: namew, height: rh, color: acc });
    page.drawText("Habit", { x: m + 3, y: top - rh / 2 - 3, size: 9, font: bold, color: rgb(1, 1, 1) });
    for (let r = 0; r < nrows; r++) {
      const y = top - (r + 2) * rh;
      page.drawRectangle({ x: m, y, width: namew, height: rh, borderWidth: 0.4, borderColor: rgb(0.6, 0.6, 0.6) });
      if (r < habits.length) page.drawText(safeText(habits[r].slice(0, 38)), { x: m + 3, y: y + rh / 2 - 3, size: 9, font, color: rgb(0.1, 0.1, 0.1) });
      for (let d_ = 0; d_ < ndays; d_++) {
        page.drawRectangle({ x: m + namew + d_ * cw, y, width: cw, height: rh, borderWidth: 0.4, borderColor: rgb(0.6, 0.6, 0.6) });
      }
    }
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "habit-tracker.pdf", {
      habits: habits.length,
      days: ndays,
      period: label,
    });
  },

  "daily-weekly-planner-pdf": async (p) => {
    const d0 = parseDate(p.date, "The date");
    if (p.end_hour <= p.start_hour) throw xErr("INVALID_HOURS", "The last hour must be after the first hour.");
    const weekly = p.kind === "weekly";
    const [W, H] = p.paper === "LETTER" ? (weekly ? [792, 612] : [612, 792]) : weekly ? [841.89, 595.28] : [595.28, 841.89];
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const page = pdf.addPage([W, H]);
    const m = 12 * MM;
    const acc = parseHexColor(p.accent);
    const goals = linesOf(p.goals, 3);
    page.drawText(safeText(String(p.title).slice(0, 50)), { x: m, y: H - m - 6, size: 18, font: bold, color: acc });
    const sub = weekly ? `Week of ${iso(d0)}` : `${WDAYS_FULL[weekday(d0)]}, ${String(d0.d).padStart(2, "0")} ${MONTHS_FULL[d0.m - 1]} ${d0.y}`;
    page.drawText(safeText(sub), { x: m, y: H - m - 22, size: 11, font, color: rgb(0.3, 0.3, 0.3) });
    let y = H - m - 34;
    if (goals.length || !weekly) {
      page.drawText("TOP 3 GOALS", { x: m, y, size: 10, font: bold, color: acc });
      for (let i = 0; i < 3; i++) {
        const yy = y - 14 - i * 14;
        page.drawRectangle({ x: m, y: yy - 2, width: 8, height: 8, borderWidth: 0.6, borderColor: rgb(0, 0, 0) });
        page.drawLine({ start: { x: m + 14, y: yy - 2 }, end: { x: W - m, y: yy - 2 }, thickness: 0.5, color: rgb(0.7, 0.7, 0.7) });
        if (i < goals.length) page.drawText(safeText(goals[i].slice(0, 90)), { x: m + 16, y: yy, size: 10, font, color: rgb(0.1, 0.1, 0.1) });
      }
      y -= 62;
    }
    const step = Number(p.step);
    const nSlots = Math.floor(((p.end_hour - p.start_hour) * 60) / step);
    const slots = Array.from({ length: nSlots }, (_, k) => p.start_hour * 60 + k * step);
    const notesH = weekly ? 0 : 34 * MM;
    const rh = (y - m - notesH) / (slots.length + (weekly ? 1 : 0));
    const timew = 16 * MM;
    const cols = weekly ? 7 : 1;
    const cw = (W - 2 * m - timew) / cols;
    if (weekly) {
      for (let k = 0; k < 7; k++) {
        const dd = addDays(d0, k);
        const x = m + timew + k * cw;
        page.drawRectangle({ x, y: y - rh, width: cw, height: rh, color: acc });
        const lbl = `${WDAYS_SHORT[weekday(dd)]} ${dd.d}`;
        page.drawText(lbl, { x: x + cw / 2 - bold.widthOfTextAtSize(lbl, 8) / 2, y: y - rh / 2 - 3, size: 8, font: bold, color: rgb(1, 1, 1) });
      }
      y -= rh;
    }
    slots.forEach((mins, i) => {
      const yy = y - (i + 1) * rh;
      page.drawText(`${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`, {
        x: m,
        y: yy + rh / 2 - 3,
        size: 8,
        font,
        color: rgb(0.2, 0.2, 0.2),
      });
      for (let k = 0; k < cols; k++) {
        page.drawRectangle({ x: m + timew + k * cw, y: yy, width: cw, height: rh, borderWidth: 0.4, borderColor: rgb(0.65, 0.65, 0.65) });
      }
    });
    if (!weekly) {
      page.drawText("NOTES", { x: m, y: m + notesH - 12, size: 10, font: bold, color: acc });
      for (let k = 1; k < 5; k++) {
        const ny = m + notesH - 12 - k * 6 * MM;
        page.drawLine({ start: { x: m, y: ny }, end: { x: W - m, y: ny }, thickness: 0.5, color: rgb(0.65, 0.65, 0.65) });
      }
    }
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), `${p.kind}-planner.pdf`, {
      blocks: slots.length,
      kind: p.kind,
    });
  },

  "okr-goal-progress-calculator": (p) => {
    if (p.risk >= p.good) throw xErr("INVALID_THRESHOLDS", "The at-risk percentage must be lower than the on-track percentage.");
    const { heads, rows } = parseTable(p.rows, true, 5, "key results");
    const oi = findCol(heads, ["objective", "goal"]);
    const ki = findCol(heads, ["key_result", "kr", "key"]);
    const si = findCol(heads, ["start", "baseline"]);
    const ci = findCol(heads, ["current", "now", "actual"]);
    const ti = findCol(heads, ["target", "goal_value", "end"]);
    const wi = findCol(heads, ["weight", "w"], false);
    const objs: Record<string, [number, number][]> = {};
    const order: string[] = [];
    const status = (x: number) => (x >= p.good ? "on track" : x >= p.risk ? "at risk" : "off track");
    const krs = rows.map((r, idx) => {
      const n = idx + 2;
      const s_ = parseNum(r[si], `Start on row ${n}`);
      const c_ = parseNum(r[ci], `Current on row ${n}`);
      const t_ = parseNum(r[ti], `Target on row ${n}`);
      const w = wi >= 0 && String(r[wi] ?? "").trim() ? parseNum(r[wi], `Weight on row ${n}`, 0.01, 1000) : 1.0;
      if (s_ === t_) throw xErr("INVALID_TARGET", `Row ${n}: the start and the target are the same, so progress cannot be measured.`);
      let pr = ((c_ - s_) / (t_ - s_)) * 100;
      pr = p.cap ? Math.max(0.0, Math.min(pr, 100.0)) : Math.max(pr, 0.0);
      const o = String(r[oi]).trim();
      if (!(o in objs)) {
        objs[o] = [];
        order.push(o);
      }
      objs[o].push([pr, w]);
      return { objective: o, "key result": String(r[ki]).trim(), "progress %": fN(pr, 1), weight: gFmt(w), status: status(pr) };
    });
    let ts = 0;
    const summ = order.map((o) => {
      const w = objs[o].reduce((a, x) => a + x[1], 0);
      const pr = objs[o].reduce((a, x) => a + x[0] * x[1], 0) / w;
      ts += pr;
      return { objective: o, "progress %": fN(pr, 1), "key results": objs[o].length, status: status(pr) };
    });
    const overall = ts / order.length;
    return {
      answer: `Overall ${fN(overall, 1)}% (${status(overall)})`,
      overallProgress: `${fN(overall, 1)}%`,
      overallStatus: status(overall),
      objectives: summ,
      keyResults: krs,
    };
  },

  "checklist-markdown-to-printable-pdf": async (p) => {
    const items: [string, number, string, boolean][] = [];
    for (const rawLn of String(p.items).replace(/\r/g, "").split("\n").slice(0, 1000)) {
      if (!rawLn.trim()) continue;
      const t = rawLn.replace(/\t/g, "  ");
      const ind = Math.floor((t.length - t.replace(/^ +/, "").length) / 2);
      let s = t.trim();
      if (s.startsWith("#")) {
        items.push(["h", 0, s.replace(/^[# ]+/, "").trim(), false]);
        continue;
      }
      let done = false;
      const donePres = ["- [x]", "- [X]", "* [x]", "* [X]"];
      const dp = donePres.find((pre) => s.startsWith(pre));
      if (dp) {
        done = true;
        s = s.slice(dp.length);
      } else {
        const todoPres = ["- [ ]", "* [ ]", "- ", "* ", "[ ]"];
        const tp = todoPres.find((pre) => s.startsWith(pre));
        if (tp) s = s.slice(tp.length);
      }
      items.push(["i", Math.min(ind, 6), s.trim(), done]);
    }
    if (!items.some(([k]) => k === "i")) throw xErr("EMPTY_INPUT", "Please add at least one checklist item.");
    const [W, H] = p.paper === "LETTER" ? [612, 792] : [595.28, 841.89];
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page = pdf.addPage([W, H]);
    const m = 18 * MM;
    const acc = parseHexColor(p.accent);
    const size = p.font;
    let y = H - m - 8;
    page.drawText(safeText(String(p.title).slice(0, 60)), { x: m, y, size: 20, font: bold, color: acc });
    page.drawLine({ start: { x: m, y: y - 8 }, end: { x: W - m, y: y - 8 }, thickness: 1.5, color: acc });
    y -= 30;
    let boxes = 0;
    for (const [kind, ind, txt, done] of items) {
      const fnt = kind === "h" ? bold : font;
      const fs = kind === "h" ? size + 3 : size;
      const x0 = m + ind * 8 * MM;
      const avail = W - m - (x0 + (kind === "h" ? 0 : size + 8));
      const wrapped = wrapLines(txt, fnt, fs, avail);
      const lines = wrapped.length ? wrapped : [""];
      const need = lines.length * fs * 1.35 + (kind === "h" ? 8 : 3);
      if (y - need < m) {
        page = pdf.addPage([W, H]);
        y = H - m;
      }
      if (kind === "h") y -= 6;
      lines.forEach((w, k) => {
        page.drawText(w, {
          x: x0 + (kind === "h" ? 0 : size + 8),
          y: y - k * fs * 1.35,
          size: fs,
          font: fnt,
          color: kind === "h" ? acc : rgb(0.1, 0.1, 0.1),
        });
      });
      if (kind === "i") {
        const bs = size * 0.85;
        page.drawRectangle({ x: x0, y: y - 1, width: bs, height: bs, borderWidth: 0.8, borderColor: rgb(0.2, 0.2, 0.2) });
        boxes++;
        if (done && p.show_done) {
          page.drawLine({ start: { x: x0 + 1.5, y: y + bs / 2 - 1 }, end: { x: x0 + bs * 0.4, y: y + 0.5 }, thickness: 1.6, color: acc });
          page.drawLine({ start: { x: x0 + bs * 0.4, y: y + 0.5 }, end: { x: x0 + bs - 1, y: y + bs - 2 }, thickness: 1.6, color: acc });
        }
      }
      y -= need;
    }
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "checklist.pdf", {
      items: boxes,
      headings: items.filter(([k]) => k === "h").length,
      ticked: items.filter(([k, , , d]) => k === "i" && d).length,
    });
  },

  "team-standup-report-formatter": (p) => {
    const d = parseDate(p.date, "The date");
    const mem: [string, string[], string[], string[]][] = [];
    const lns = linesOf(p.members, 100);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_LINE", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: name | yesterday | today | blockers.`);
      const items = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean);
      const bl = items(parts[3] ?? "").filter((b) => !["none", "no", "n/a", "-", "nothing"].includes(b.toLowerCase()));
      mem.push([parts[0], items(parts[1]), items(parts[2]), bl]);
    }
    if (!mem.length) throw xErr("EMPTY_INPUT", "Please add at least one team member.");
    const b = ({ slack: ["*", "*", "\u2022"], markdown: ["**", "**", "-"], plain: ["", "", "-"] } as Record<string, [string, string, string]>)[p.style];
    const h = (s: string) => `${b[0]}${s}${b[1]}`;
    const dFmt = `${WDAYS_SHORT[weekday(d)]} ${String(d.d).padStart(2, "0")} ${MONTHS_SHORT[d.m - 1]} ${d.y}`;
    const out: string[] = [h(`${p.team} standup - ${dFmt}`), ""];
    const blk = mem.flatMap(([n, , , bl]) => bl.map((x): [string, string] => [n, x]));
    if (p.blockers_first && blk.length) {
      out.push(h("Blockers"), ...blk.map(([n, x]) => `${b[2]} ${n}: ${x}`), "");
    }
    for (const [n, y, t, bl] of mem) {
      out.push(h(n));
      if (y.length) out.push("Yesterday:", ...y.map((x) => `  ${b[2]} ${x}`));
      if (t.length) out.push("Today:", ...t.map((x) => `  ${b[2]} ${x}`));
      if (bl.length && !p.blockers_first) out.push("Blockers:", ...bl.map((x) => `  ${b[2]} ${x}`));
      out.push("");
    }
    return { answer: `${mem.length} members, ${blk.length} blocker(s)`, members: mem.length, blockers: blk.length, digest: out.join("\n").trimEnd() };
  },

  "risk-matrix-score-calculator": async (p) => {
    const risks: { name: string; l: number; i: number; owner: string; score: number; id?: string }[] = [];
    const lns = linesOf(p.risks, 200);
    for (let i = 0; i < lns.length; i++) {
      const parts = lns[i].split("|").map((x) => x.trim());
      if (parts.length < 3) throw xErr("INVALID_LINE", `Line ${i + 1} ('${lns[i].slice(0, 40)}') needs: name | likelihood | impact.`);
      const l_ = parseNum(parts[1], `Likelihood on line ${i + 1}`, 1, 5);
      const im = parseNum(parts[2], `Impact on line ${i + 1}`, 1, 5);
      if (l_ !== Math.trunc(l_) || im !== Math.trunc(im)) {
        throw xErr("INVALID_NUMBER", `Line ${i + 1}: likelihood and impact must be whole numbers from 1 to 5.`);
      }
      risks.push({ name: parts[0], l: Math.trunc(l_), i: Math.trunc(im), owner: parts[3] ?? "", score: Math.trunc(l_ * im) });
    }
    if (!risks.length) throw xErr("EMPTY_INPUT", "Please add at least one risk.");
    const ranked = [...risks].sort((a, b) => b.score - a.score || b.i - a.i || a.name.localeCompare(b.name));
    ranked.forEach((r, n) => {
      r.id = `R${n + 1}`;
    });
    const reg = ranked.map((r) => ({
      id: r.id!,
      risk: r.name,
      likelihood: r.l,
      impact: r.i,
      score: r.score,
      rating: getRating(r.score)[2],
      owner: r.owner,
    }));
    const counts = Object.fromEntries(RATINGS.map(([, , n]) => [n, ranked.filter((r) => getRating(r.score)[2] === n).length]));
    const meta = {
      risks: risks.length,
      highestScore: ranked[0].score,
      ...Object.fromEntries(Object.entries(counts).map(([k, v]) => [k.toLowerCase(), v])),
    };
    if (p.format === "json") {
      return {
        answer: `Top risk: ${ranked[0].name} (score ${ranked[0].score}, ${getRating(ranked[0].score)[2]})`,
        averageScore: rPy(risks.reduce((a, r) => a + r.score, 0) / risks.length, 2),
        ...Object.fromEntries(Object.entries(counts).map(([k, v]) => [`${k.toLowerCase()}Risks`, v])),
        register: reg,
      };
    }
    const cell = 78;
    const left = 70;
    const top = 40;
    const W = left + 5 * cell + 200;
    const H = top + 5 * cell + 60;
    const svg: string[] = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="DejaVu Sans, Arial, sans-serif"><rect width="${W}" height="${H}" fill="#ffffff"/>`,
      `<text x="${left}" y="24" font-size="16" font-weight="bold" fill="#111827">Risk matrix</text>`,
    ];
    const cellrisks: Record<string, string[]> = {};
    for (const r of ranked) {
      const k = `${r.l},${r.i}`;
      (cellrisks[k] ??= []).push(r.id!);
    }
    for (let li = 5; li >= 1; li--) {
      for (let ii = 1; ii <= 5; ii++) {
        const x = left + (ii - 1) * cell;
        const y = top + (5 - li) * cell;
        svg.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${getRating(li * ii)[3]}" stroke="#ffffff" stroke-width="2" opacity="0.85"/>`);
        const ids = cellrisks[`${li},${ii}`] ?? [];
        ids.slice(0, 6).forEach((rid, k) => {
          svg.push(`<text x="${x + 8 + (k % 3) * 24}" y="${y + 22 + Math.floor(k / 3) * 18}" font-size="13" font-weight="bold" fill="#111827">${rid}</text>`);
        });
        if (ids.length > 6) svg.push(`<text x="${x + 8}" y="${y + cell - 8}" font-size="11" fill="#111827">+${ids.length - 6} more</text>`);
      }
    }
    for (let k = 1; k <= 5; k++) {
      svg.push(
        `<text x="${left - 10}" y="${top + (5 - k) * cell + cell / 2 + 4}" font-size="12" text-anchor="end" fill="#374151">${k}</text><text x="${left + (k - 1) * cell + cell / 2}" y="${top + 5 * cell + 18}" font-size="12" text-anchor="middle" fill="#374151">${k}</text>`,
      );
    }
    svg.push(
      `<text x="${left + 2.5 * cell}" y="${top + 5 * cell + 40}" font-size="12" text-anchor="middle" fill="#374151">Impact</text><text x="16" y="${top + 2.5 * cell}" font-size="12" text-anchor="middle" fill="#374151" transform="rotate(-90 16 ${top + 2.5 * cell})">Likelihood</text>`,
    );
    const lx = left + 5 * cell + 24;
    svg.push(`<text x="${lx}" y="${top + 12}" font-size="12" font-weight="bold" fill="#111827">Risks</text>`);
    ranked.slice(0, 20).forEach((r, k) => {
      svg.push(`<text x="${lx}" y="${top + 32 + k * 18}" font-size="11" fill="#111827">${r.id} ${htmlEsc(r.name.slice(0, 22))} (${r.score})</text>`);
    });
    svg.push("</svg>");
    const s = svg.join("\n");
    if (p.format === "png") return new FileOut(await svgToPngBlob(s, W, H, 2), "risk-matrix.png", meta);
    return new TextOut(s, "risk-matrix.svg", "image/svg+xml", meta);
  },

  "decision-weighted-scoring-matrix": (p) => {
    const crit: [string, number][] = [];
    const lns = linesOf(p.criteria, 30);
    for (let i = 0; i < lns.length; i++) {
      const [n, wS] = splitParts(lns[i], 2, "name | weight");
      crit.push([n, parseNum(wS, `The weight on line ${i + 1}`, 0, 1e6)]);
    }
    const tw = crit.reduce((a, [, w]) => a + w, 0);
    if (!crit.length || tw <= 0) throw xErr("NO_CRITERIA", "Add at least one criterion with a weight above zero.");
    const { heads, rows } = parseTable(p.scores, true, 2, "scores");
    if (heads.length - 1 !== crit.length) throw xErr("COLUMN_MISMATCH", `There are ${crit.length} criteria but ${heads.length - 1} score columns.`);
    const res = rows.map((r, idx) => {
      const n = idx + 2;
      const sc = r.slice(1, crit.length + 1).map((v) => parseNum(v, `The score on row ${n}`, 0, p.scale));
      if (sc.length < crit.length) throw xErr("COLUMN_MISMATCH", `Row ${n} has fewer scores than criteria.`);
      const contrib = sc.map((s, j) => (s * crit[j][1]) / tw);
      const tot = contrib.reduce((a, b) => a + b, 0);
      return { option: String(r[0]).trim(), score: tot, pct: (tot / p.scale) * 100, contrib };
    });
    if (res.length < 2) throw xErr("TOO_FEW", "Add at least two options to compare.");
    res.sort((a, b) => b.score - a.score);
    const table = res.map((r, i) => ({
      rank: i + 1,
      option: r.option,
      [`weighted score (of ${gFmt(p.scale)})`]: fN(r.score, 2),
      percent: `${fN(r.pct, 1)}%`,
      "behind winner": fN(res[0].score - r.score, 2),
      ...Object.fromEntries(crit.map(([n], j) => [n, fN(r.contrib[j], 2)])),
    }));
    const gap = res[0].score - res[1].score;
    return {
      answer: `${res[0].option} wins with ${fN(res[0].score, 2)} of ${gFmt(p.scale)}`,
      winner: res[0].option,
      winnerScore: fN(res[0].score, 2),
      marginOverSecond: fN(gap, 2),
      closeCall: gap / p.scale < 0.05 ? "yes: under 5% of the scale" : "no",
      weights: crit.map(([n, w]) => `${n} ${fN((w / tw) * 100, 0)}%`).join(", "),
      ranking: table,
    };
  },

  "pomodoro-session-log-calculator": (p) => {
    const t = parseHm(p.start, "Start time");
    if (t >= 24 * 60) throw xErr("INVALID_TIME", "Start time must be before 24:00.");
    const fmt = (m: number) =>
      `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}${m >= 24 * 60 ? " (+1 day)" : ""}`;
    const plan: Record<string, unknown>[] = [];
    let work = 0;
    let brk = 0;
    let cur = t;
    for (let i = 1; i <= p.count; i++) {
      plan.push({ block: `Pomodoro ${i}`, from: fmt(cur), to: fmt(cur + p.work) });
      cur += p.work;
      work += p.work;
      if (i < p.count) {
        const isLong = i % p.long_every === 0;
        const b = isLong ? p.long_break : p.short_break;
        plan.push({ block: isLong ? "Long break" : "Short break", from: fmt(cur), to: fmt(cur + b) });
        cur += b;
        brk += b;
      }
    }
    const total = cur - t;
    return {
      answer: `${p.count} pomodoros take ${Math.floor(total / 60)}h ${total % 60}m, finishing at ${fmt(cur)}`,
      focusMinutes: work,
      breakMinutes: brk,
      totalMinutes: total,
      finish: fmt(cur),
      focusRatio: `${fN((work / total) * 100, 1)}%`,
      longBreaks: Math.floor((p.count - 1) / p.long_every),
      task: String(p.task).trim(),
      schedule: plan,
    };
  },

  "kanban-wip-limit-throughput-calculator": (p) => {
    let { wip: w, throughput: th, cycle: ct } = p;
    if (p.solve === "cycle") ct = w / th;
    else if (p.solve === "wip") w = th * ct;
    else th = w / ct;
    const out: Record<string, unknown> = {
      answer: `Cycle time ${fN(ct, 2)} weeks (${fN(ct * 7, 1)} days), WIP ${fN(w, 2)}, throughput ${fN(th, 2)} per week`,
      solved: p.solve,
      wip: rPy(w, 2),
      throughputPerWeek: rPy(th, 2),
      cycleTimeWeeks: rPy(ct, 2),
      cycleTimeDays: rPy(ct * 7, 1),
      tip: "To finish work faster, lower WIP. Little's Law: cycle time = WIP / throughput.",
    };
    const cols: Record<string, unknown>[] = [];
    let breaches = 0;
    const lns = linesOf(p.columns, 30);
    for (let i = 0; i < lns.length; i++) {
      const parts = splitParts(lns[i], 3, "name | cards now | WIP limit (0 = no limit)");
      const n = Math.trunc(parseNum(parts[1], `Cards on line ${i + 1}`, 0, 100000));
      const lim = Math.trunc(parseNum(parts[2], `The limit on line ${i + 1}`, 0, 100000));
      const st = lim === 0 ? "no limit" : n > lim ? "OVER the limit" : n === lim ? "at the limit" : "ok";
      if (st.startsWith("OVER")) breaches++;
      cols.push({ column: parts[0], cards: n, limit: lim || "none", status: st });
    }
    if (cols.length) {
      out.columns = cols;
      out.limitsBroken = breaches;
    }
    return out;
  },

  "meeting-cost-calculator": (p) => {
    let hourly = 0;
    let heads = 0;
    const rows: Record<string, unknown>[] = [];
    const lns = linesOf(p.people, 50);
    for (let i = 0; i < lns.length; i++) {
      const parts = splitParts(lns[i], 3, "role | how many | cost per hour");
      const n = Math.trunc(parseNum(parts[1], `The number on line ${i + 1}`, 1, 10000));
      const r = parseNum(parts[2], `The rate on line ${i + 1}`, 0, 100000);
      hourly += n * r;
      heads += n;
      rows.push({ role: parts[0], people: n, "cost per hour": gFmt(r) });
    }
    if (!rows.length) throw xErr("EMPTY_INPUT", "Please add at least one attendee line.");
    if (p.trim > p.minutes) throw xErr("INVALID_TRIM", "You cannot cut more minutes than the meeting lasts.");
    const cur = String(p.currency).trim();
    const one = (hourly * p.minutes) / 60;
    const yearly = one * p.per_week * p.weeks;
    const saved = ((hourly * p.trim) / 60) * p.per_week * p.weeks;
    return {
      answer: `One meeting costs ${cur}${commaNum(one, 2)}; ${cur}${commaNum(yearly, 2)} a year`,
      attendees: heads,
      costPerHourOfRoom: fN(hourly, 2),
      costPerMinute: fN(hourly / 60, 2),
      costPerMeeting: fN(one, 2),
      costPerYear: fN(yearly, 2),
      meetingsPerYear: rPy(p.per_week * p.weeks, 1),
      personHoursPerYear: rPy(((heads * p.minutes) / 60) * p.per_week * p.weeks, 1),
      savedPerYearByTrimming: fN(saved, 2),
      roles: rows,
    };
  },

  "story-point-velocity-forecaster": (p) => {
    const vel = String(p.velocities)
      .replace(/[\n;]/g, ",")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => parseNum(x, "A velocity", 0, 10000));
    if (!vel.length) throw xErr("EMPTY_INPUT", "Please enter at least one past velocity.");
    const use = vel.slice(-p.window);
    if (Math.min(...use) <= 0) throw xErr("INVALID_VELOCITY", "Velocities must be above zero to make a forecast.");
    const d0 = parseDate(p.start, "The start date");
    const avg = use.reduce((a, b) => a + b, 0) / use.length;
    const sc: Record<string, { velocity: number; sprints: number; finish: string }> = {};
    for (const [nm, v] of [
      ["best", Math.max(...use)],
      ["likely", avg],
      ["worst", Math.min(...use)],
    ] as [string, number][]) {
      const n = Math.ceil(p.remaining / v);
      sc[nm] = { velocity: rPy(v, 2), sprints: n, finish: iso(addDays(d0, n * p.sprint_weeks * 7)) };
    }
    return {
      answer: `About ${sc.likely.sprints} sprints; likely done by ${sc.likely.finish}`,
      sprintsUsed: use.length,
      averageVelocity: rPy(avg, 2),
      best: sc.best,
      likely: sc.likely,
      worst: sc.worst,
      spreadSprints: sc.worst.sprints - sc.best.sprints,
      note: "A forecast, not a promise. Re-run it after each sprint.",
    };
  },

  "retrospective-action-board-formatter": (p) => {
    const good: string[] = [];
    const bad: string[] = [];
    const acts: { action: string; owner: string; due: string }[] = [];
    const lns = linesOf(p.notes, 300);
    for (let i = 0; i < lns.length; i++) {
      const t = lns[i].trim();
      if (t[0] === "+") good.push(t.slice(1).trim());
      else if (t[0] === "-") bad.push(t.slice(1).trim());
      else if (t[0] === ">") {
        const parts = [...t.slice(1).split("|").map((x) => x.trim()), "", ""];
        if (!parts[0]) throw xErr("INVALID_LINE", `Line ${i + 1}: an action needs some text after >.`);
        if (parts[2]) parseDate(parts[2], `The due date on line ${i + 1}`);
        acts.push({ action: parts[0], owner: parts[1] || "Unassigned", due: parts[2] || "No date" });
      } else {
        throw xErr("INVALID_LINE", `Line ${i + 1} ('${t.slice(0, 30)}') must start with +, - or >.`);
      }
    }
    if (!good.length && !bad.length && !acts.length) throw xErr("EMPTY_INPUT", "Please add some notes.");
    const s = String(p.sprint).trim() || "Retrospective";
    const meta = {
      wentWell: good.length,
      toImprove: bad.length,
      actions: acts.length,
      unassigned: acts.filter((a) => a.owner === "Unassigned").length,
      improveWithoutAction: Math.max(0, bad.length - acts.length),
    };
    const md =
      `# ${s} retrospective\n\n## What went well\n${good.map((x) => `- ${x}\n`).join("")}` +
      `\n## What to improve\n${bad.map((x) => `- ${x}\n`).join("")}` +
      `\n## Action items\n\n| Done | Action | Owner | Due |\n|---|---|---|---|\n${acts.map((a) => `| [ ] | ${a.action} | ${a.owner} | ${a.due} |\n`).join("")}`;
    if (p.format === "md") return new TextOut(md, "retro-board.md", "text/markdown", meta);
    if (p.format === "html") {
      const h =
        `<h1>${htmlEsc(s)} retrospective</h1>\n<h2>What went well</h2>\n<ul>${good.map((x) => `<li>${htmlEsc(x)}</li>`).join("")}</ul>\n` +
        `<h2>What to improve</h2>\n<ul>${bad.map((x) => `<li>${htmlEsc(x)}</li>`).join("")}</ul>\n` +
        `<h2>Action items</h2>\n<table><tr><th>Action</th><th>Owner</th><th>Due</th></tr>${acts.map((a) => `<tr><td>${htmlEsc(a.action)}</td><td>${htmlEsc(a.owner)}</td><td>${htmlEsc(a.due)}</td></tr>`).join("")}</table>\n`;
      return new TextOut(h, "retro-board.html", "text/html", meta);
    }
    if (p.format === "csv") {
      const csvStr = csvEncode([["Action", "Owner", "Due", "Done"], ...acts.map((a) => [a.action, a.owner, a.due, "no"])], "\n");
      return new TextOut(csvStr, "retro-actions.csv", "text/csv", meta);
    }
    return { answer: `${good.length} good, ${bad.length} to improve, ${acts.length} actions`, ...meta, actionItems: acts, markdown: md.trimEnd() };
  },

  "swot-analysis-matrix-pdf": async (p) => {
    const quads: [string, string, string][] = [
      ["Strengths", "strengths", "#16A34A"],
      ["Weaknesses", "weaknesses", "#DC2626"],
      ["Opportunities", "opportunities", "#2563EB"],
      ["Threats", "threats", "#D97706"],
    ];
    const data: Record<string, string[]> = {};
    for (const [, k] of quads) data[k] = linesOf(p[k], 13);
    if (!Object.values(data).some((v) => v.length > 0)) throw xErr("EMPTY_INPUT", "Please add at least one item in any box.");
    if (Object.values(data).some((v) => v.length > 12)) throw xErr("TOO_MANY_ITEMS", "Each box can hold at most 12 items.");
    const pg = p.paper === "LETTER" ? [612, 792] : [595.28, 841.89];
    const [W, H] = p.orientation === "landscape" ? [Math.max(...pg), Math.min(...pg)] : [Math.min(...pg), Math.max(...pg)];
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const page = pdf.addPage([W, H]);
    const m = 14 * MM;
    page.drawText(safeText((String(p.title).trim() || "SWOT analysis").slice(0, 70)), { x: m, y: H - m - 4, size: 18, font: bold });
    const top = H - m - 14 * MM;
    const bw = (W - 2 * m - 6 * MM) / 2;
    const bh = (top - m - 6 * MM) / 2;
    quads.forEach(([lab, k, col], i) => {
      const x = m + (i % 2) * (bw + 6 * MM);
      const y = top - (Math.floor(i / 2) + 1) * bh - Math.floor(i / 2) * 6 * MM;
      const c = parseHexColor(col);
      page.drawRectangle({ x, y: y + bh - 9 * MM, width: bw, height: 9 * MM, color: c });
      page.drawText(lab, { x: x + 4 * MM, y: y + bh - 6.3 * MM, size: 12, font: bold, color: rgb(1, 1, 1) });
      page.drawRectangle({ x, y, width: bw, height: bh, borderWidth: 1.2, borderColor: c });
      let yy = y + bh - 15 * MM;
      for (const it of data[k]) {
        const parts = wrapLines(it, font, 10, bw - 12 * MM);
        for (let j = 0; j < parts.length; j++) {
          if (yy < y + 3 * MM) break;
          page.drawText(`${j === 0 ? "- " : ""}${parts[j]}`, { x: x + 4 * MM + (j === 0 ? 0 : 3 * MM), y: yy, size: 10, font, color: rgb(0.1, 0.1, 0.12) });
          yy -= 13;
        }
      }
    });
    return new FileOut(new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "swot-analysis.pdf", {
      strengths: data.strengths.length,
      weaknesses: data.weaknesses.length,
      opportunities: data.opportunities.length,
      threats: data.threats.length,
      pages: 1,
    });
  },
});
