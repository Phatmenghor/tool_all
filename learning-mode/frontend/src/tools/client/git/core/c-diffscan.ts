/* A small unified-diff reader for the review and security tools: file list, counts, added/removed lines with line numbers, and the text
 * outside the diff (commit headers and messages of `git show`, `git log -p`, `git format-patch`). It follows the hunk counters, so a content line
 * that starts with "--- " is not mistaken for a file header. It does not apply patches. */

export interface DiffFile {
  path: string;
  oldPath: string;
  status: "added" | "deleted" | "modified" | "renamed" | "binary";
  added: number;
  removed: number;
  binary: boolean;
  hunks: number;
  modeChange: string;
}
export interface DiffLine {
  file: string;
  /** Line number in the new file (added lines) or the old file (removed lines). */
  line: number;
  text: string;
}
export interface DiffScan {
  files: DiffFile[];
  added: DiffLine[];
  removed: DiffLine[];
  /** Lines outside any file diff (commit headers, messages, patch e-mail headers), with their 1-based line numbers in the input. */
  outside: { line: number; text: string }[];
}

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
const clip = (p: string): string => p.replace(/^"|"$/g, "").replace(/^[ab]\//, "");

export function scanDiff(lines: readonly string[], keepLines = 200_000): DiffScan {
  const res: DiffScan = { files: [], added: [], removed: [], outside: [] };
  let cur: DiffFile | null = null;
  let oldLeft = 0;
  let newLeft = 0;
  let oldNo = 0;
  let newNo = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    if (cur && (oldLeft > 0 || newLeft > 0)) {
      const c = l[0];
      if (c === "+" && newLeft > 0) {
        cur.added += 1;
        newLeft -= 1;
        if (res.added.length < keepLines) res.added.push({ file: cur.path, line: newNo, text: l.slice(1) });
        newNo += 1;
        continue;
      }
      if (c === "-" && oldLeft > 0) {
        cur.removed += 1;
        oldLeft -= 1;
        if (res.removed.length < keepLines) res.removed.push({ file: cur.path, line: oldNo, text: l.slice(1) });
        oldNo += 1;
        continue;
      }
      if ((c === " " || l === "") && oldLeft > 0 && newLeft > 0) {
        oldLeft -= 1;
        newLeft -= 1;
        oldNo += 1;
        newNo += 1;
        continue;
      }
      if (c === "\\") continue;
    }
    if (l.startsWith("diff --git ")) {
      const m = /^diff --git (?:"?a\/(.+?)"?) (?:"?b\/(.+?)"?)$/.exec(l);
      cur = {
        path: m ? m[2] : l.slice(11),
        oldPath: m ? m[1] : "",
        status: "modified",
        added: 0,
        removed: 0,
        binary: false,
        hunks: 0,
        modeChange: "",
      };
      res.files.push(cur);
      oldLeft = newLeft = 0;
      continue;
    }
    if (cur && !oldLeft && !newLeft) {
      if (l.startsWith("new file mode")) cur.status = "added";
      else if (l.startsWith("deleted file mode")) cur.status = "deleted";
      else if (l.startsWith("rename from ")) {
        cur.status = "renamed";
        cur.oldPath = l.slice(12);
      } else if (l.startsWith("rename to ")) cur.path = l.slice(10);
      else if (l.startsWith("old mode ")) cur.modeChange = `${l.slice(9)} ->`;
      else if (l.startsWith("new mode ")) cur.modeChange = `${cur.modeChange} ${l.slice(9)}`.trim();
      else if (l.startsWith("Binary files") || l.startsWith("GIT binary patch")) {
        cur.binary = true;
        if (cur.status === "modified") cur.status = "binary";
      } else if (l.startsWith("+++ ")) {
        const p = l.slice(4).split("\t")[0];
        if (p !== "/dev/null") cur.path = clip(p);
        continue;
      } else if (l.startsWith("--- ")) {
        const p = l.slice(4).split("\t")[0];
        if (p !== "/dev/null") cur.oldPath = clip(p);
        continue;
      }
    }
    const h = HUNK.exec(l);
    if (h) {
      if (!cur) {
        cur = { path: "(unknown)", oldPath: "", status: "modified", added: 0, removed: 0, binary: false, hunks: 0, modeChange: "" };
        res.files.push(cur);
      }
      cur.hunks += 1;
      oldNo = Number(h[1]);
      newNo = Number(h[3]);
      oldLeft = h[2] === undefined ? 1 : Number(h[2]);
      newLeft = h[4] === undefined ? 1 : Number(h[4]);
      continue;
    }
    if (!cur || l.startsWith("From ") || /^[A-Za-z-]+: /.test(l) || l === "" || l.startsWith("    ") || l.startsWith("commit ")) {
      if (res.outside.length < keepLines) res.outside.push({ line: i + 1, text: l });
      if (l.startsWith("From ") || l.startsWith("commit ")) cur = null;
    }
  }
  return res;
}

/** Plain list of paths (one per line, or `git diff --name-only` / `--name-status` / `--stat` lines). */
export function pathsFromText(lines: readonly string[]): string[] {
  const set = new Set<string>();
  for (const raw of lines) {
    let l = raw.trim();
    if (!l || l.startsWith("#")) continue;
    const st = /^[AMDRCTU]\d*\t(.+)$/.exec(l);
    if (st) l = st[1].split("\t").pop() ?? l;
    const stat = /^(.+?)\s+\|\s+\d+/.exec(l);
    if (stat) l = stat[1].trim();
    const num = /^(?:\d+|-)\t(?:\d+|-)\t(.+)$/.exec(l);
    if (num) l = num[1];
    l = l.replace(/^"|"$/g, "").replace(/\{.*? => (.*?)\}/, "$1");
    if (l.includes(" => ")) l = l.split(" => ").pop() ?? l;
    if (l) set.add(l);
  }
  return [...set];
}
