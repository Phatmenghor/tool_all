"use client";
/* Admin view of tool verification: totals, per-category progress, every tool, and one tool's real screenshots. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Pause, Play, RefreshCw, RotateCcw } from "lucide-react";
import { AppBadge } from "@/components/custom/app-badge";
import { AppButton } from "@/components/custom/app-button";
import { AppDialog, AppDialogContent, AppDialogHeader, AppDialogTitle } from "@/components/custom/app-dialog";
import { AppNativeSelect } from "@/components/custom/app-native-select";
import { AppSearchInput } from "@/components/custom/app-search-input";
import { CustomPagination } from "@/components/shared/common/custom-pagination";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import {
  fetchLive,
  fetchReport,
  fetchStatus,
  queueRetest,
  setPaused,
  STAGES,
  type Live,
  type VerificationStatus,
  type VerifiedTool,
} from "../verification";
import { Shot } from "./shot";

const PAGE_SIZE = 25;
const TONE: Record<string, string> = {
  PASS: "bg-green-500/15 text-green-800 dark:text-green-300",
  APPROVED: "bg-green-500/15 text-green-800 dark:text-green-300",
  VERIFIED: "bg-green-500/15 text-green-800 dark:text-green-300",
  FAIL: "bg-destructive/15 text-destructive",
  FAILED: "bg-destructive/15 text-destructive",
};
const Status = ({ value }: { value: string }) => (
  <AppBadge soft className={TONE[value]}>
    {value}
  </AppBadge>
);

export function VerificationScreen() {
  const { t } = useOptionalI18n();
  const [data, setData] = useState<VerificationStatus>();
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [stage, setStage] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<VerifiedTool>();
  const [variant, setVariant] = useState("");
  // What is running right now (seconds old); the rows come from the report file (a couple of minutes old).
  const [live, setLive] = useState<Live>();
  const [paused, setLivePaused] = useState(false);
  useEffect(() => {
    const poll = () =>
      fetchLive()
        .then((d) => {
          // The supervisor rewrites this every 2 s: an old file means nothing is running, whatever it says.
          setLive(Date.now() - Date.parse(d.at) < 20_000 ? d : { ...d, state: "stopped", workers: [] });
          setLivePaused(d.state === "paused");
        })
        .catch(() => {});
    void poll();
    const timer = setInterval(poll, 3000);
    return () => clearInterval(timer);
  }, []);
  const active = useMemo(() => new Map((live?.workers ?? []).filter((w) => w.state === "active" && w.slug).map((w) => [w.slug!, w])), [live]);
  const fixing = useMemo(
    () => new Map((live?.fixes ?? []).filter((f) => f.status === "active").flatMap((f) => f.slugs.map((slug) => [slug, f.owner] as const))),
    [live],
  );
  /** Only a worker or a claimed fix counts as happening now; everything else is waiting. */
  const activity = (tool: VerifiedTool) => {
    const worker = active.get(tool.slug);
    if (worker) {
      if (["opening", "open", "render"].includes(worker.step ?? "")) return "opening";
      if (["layout", "console"].includes(worker.step ?? "")) return worker.theme === "dark" ? "checkingDark" : "checkingLight";
      return "testingNow";
    }
    if (fixing.has(tool.slug)) return "fixing";
    if (tool.stage === "RETESTING") return "queuedRetest";
    if (tool.stage === "VERIFIED" || tool.stage === "APPROVED") return "done";
    if (tool.stage === "FAILED") return "waitFix";
    if (tool.automated !== "PASS") return "waitTest";
    return tool.checks["Engine correctness"] === "PASS" ? "waitReview" : "waitOutput";
  };

  const load = useCallback(() => {
    fetchStatus()
      .then((d) => {
        setData(d);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [load]);

  const tools = useMemo(() => data?.tools ?? [], [data]);
  const categories = useMemo(() => {
    const map = new Map<string, { total: number; verified: number; failed: number; tested: number }>();
    for (const tool of tools) {
      const row = map.get(tool.category) ?? { total: 0, verified: 0, failed: 0, tested: 0 };
      row.total += 1;
      if (tool.stage === "VERIFIED") row.verified += 1;
      if (tool.stage === "FAILED") row.failed += 1;
      if (tool.automated !== "PENDING") row.tested += 1;
      map.set(tool.category, row);
    }
    return [...map].sort(([a], [b]) => a.localeCompare(b));
  }, [tools]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const found = tools.filter(
      (x) =>
        (!category || x.category === category) &&
        (!stage || x.stage === stage) &&
        (!q || x.name.toLowerCase().includes(q) || x.slug.includes(q)),
    );
    // Tools a worker or a fix is on right now come first, then the ones with open failures.
    const rank = (x: VerifiedTool) => (active.has(x.slug) ? 0 : fixing.has(x.slug) ? 1 : x.open ? 2 : 3);
    return found.sort((a, b) => rank(a) - rank(b));
  }, [tools, search, category, stage, active, fixing]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shown = rows.slice((Math.min(page, pages) - 1) * PAGE_SIZE, Math.min(page, pages) * PAGE_SIZE);
  const count = (s: string) => tools.filter((x) => x.stage === s).length;

  const act = async (work: () => Promise<unknown>) => {
    try {
      await work();
      showToast.success(t("verification.saved"));
      load();
    } catch {
      showToast.error(t("verification.actionFailed"));
    }
  };
  const exportReport = () =>
    act(async () => {
      const url = URL.createObjectURL(await fetchReport());
      const link = document.createElement("a");
      link.href = url;
      link.download = "ShadowTools_Full_Project_Verification_Report.xlsx";
      link.click();
      URL.revokeObjectURL(url);
    });

  if (failed && !data) return <p className="p-6 text-sm text-muted-foreground">{t("verification.unavailable")}</p>;
  if (!data) return <p className="p-6 text-sm text-muted-foreground">{t("verification.loading")}</p>;

  const shots = open?.variants[variant]?.shots ?? [];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{t("verification.title")}</h1>
          <p className="text-xs text-muted-foreground">
            {t("verification.updated")} {data.generated} · {data.commit}
            {paused ? ` · ${t("verification.paused")}` : ""}
            {data.queued ? ` · ${t("verification.queued")}: ${data.queued}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AppButton variant="outline" size="sm" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={load}>
            {t("verification.refresh")}
          </AppButton>
          <AppButton
            variant="outline"
            size="sm"
            leftIcon={paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            onClick={() => void act(() => setPaused(!paused).then(() => setLivePaused(!paused)))}
          >
            {t(paused ? "verification.resume" : "verification.pause")}
          </AppButton>
          <AppButton
            variant="outline"
            size="sm"
            leftIcon={<RotateCcw className="h-4 w-4" />}
            disabled={rows.length === 0 || rows.length === tools.length}
            onClick={() => void act(() => queueRetest(rows.map((x) => x.slug)))}
          >
            {t("verification.queueShown")} ({rows.length})
          </AppButton>
          <AppButton size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={() => void exportReport()}>
            {t("verification.export")}
          </AppButton>
        </div>
      </div>

      <p className="text-sm tabular-nums" data-testid="live-totals">
        <AppBadge soft data-testid="live-state">{live?.state ?? t("verification.stopped")}</AppBadge> {t("verification.workers")}: {active.size} ·{" "}
        {t("verification.total")} {tools.length} · {t("verification.pending")} {count("PENDING") + count("VISUAL REVIEW")} ·{" "}
        {t("verification.testing")} {[...active.keys()].filter((slug) => !fixing.has(slug)).length} · {t("verification.fixing")} {fixing.size} ·{" "}
        {t("verification.retesting")} {count("RETESTING")} · {t("verification.failed")} {count("FAILED")} · {t("verification.verified")}{" "}
        {count("VERIFIED")} · {t("verification.approved")} {count("APPROVED")}
        {live ? ` · ${t("verification.checks")} ${live.totals.done}/${live.totals.checks}` : ""}
      </p>

      <div className="flex flex-wrap gap-2">
        <div className="min-w-56 flex-1">
          <AppSearchInput
            value={search}
            aria-label={t("verification.search")}
            placeholder={t("verification.search")}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <AppNativeSelect
          aria-label={t("verification.category")}
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          options={[{ value: "", label: t("verification.allCategories") }, ...categories.map(([name]) => ({ value: name }))]}
        />
        <AppNativeSelect
          aria-label={t("verification.status")}
          value={stage}
          onChange={(e) => {
            setStage(e.target.value);
            setPage(1);
          }}
          options={[{ value: "", label: t("verification.allStatuses") }, ...STAGES.map((value) => ({ value }))]}
        />
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[72rem] text-sm">
          <thead className="bg-muted text-left text-xs">
            <tr>
              {["tool", "category", "status", "activity", "assigned", "browser", "output", "visualReview", "found", "fixedCount", "progress", "lastUpdated", "view"].map((key) => (
                <th key={key} className="px-3 py-2 font-medium">
                  {t(`verification.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((tool) => (
              <tr key={tool.slug} className="border-t">
                <td className="px-3 py-1.5">{tool.name}</td>
                <td className="px-3 py-1.5 text-muted-foreground">{tool.category}</td>
                <td className="px-3 py-1.5">
                  <Status value={tool.stage} />
                </td>
                <td className="px-3 py-1.5">{t(`verification.act.${activity(tool)}`)}</td>
                <td className="px-3 py-1.5 text-muted-foreground">{active.get(tool.slug)?.id ?? fixing.get(tool.slug) ?? (tool.worker || "-")}</td>
                <td className="px-3 py-1.5">
                  <Status value={tool.automated} />
                </td>
                <td className="px-3 py-1.5">
                  <Status value={tool.checks["Engine correctness"] ?? "NOT TESTED"} />
                </td>
                <td className="px-3 py-1.5">
                  <Status value={tool.visual} />
                </td>
                <td className="px-3 py-1.5 tabular-nums">{tool.found}</td>
                <td className="px-3 py-1.5 tabular-nums">{Math.max(0, tool.found - tool.open)}</td>
                <td className="px-3 py-1.5 tabular-nums">{tool.percent}%</td>
                <td className="px-3 py-1.5 text-xs text-muted-foreground">{tool.lastTested ? new Date(tool.lastTested).toLocaleString() : "-"}</td>
                <td className="px-3 py-1.5">
                  <AppButton
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setOpen(tool);
                      setVariant(Object.keys(tool.variants)[0] ?? "");
                    }}
                  >
                    {t("verification.view")}
                  </AppButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <CustomPagination currentPage={Math.min(page, pages)} totalPages={pages} onPageChange={setPage} />

      <AppDialog open={!!open} onOpenChange={(v) => !v && setOpen(undefined)}>
        <AppDialogContent className="max-h-[90vh] w-[95vw] max-w-4xl overflow-y-auto">
          {open && (
            <>
              <AppDialogHeader>
                <AppDialogTitle>{open.name}</AppDialogTitle>
              </AppDialogHeader>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Status value={open.stage} />
                <a href={`/${open.slug}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                  {t("verification.openTool")}
                </a>
                <AppButton variant="outline" size="sm" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => void act(() => queueRetest([open.slug]))}>
                  {t("verification.retest")}
                </AppButton>
              </div>
              <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                {Object.entries(open.checks).map(([name, value]) => (
                  <div key={name} className="flex items-center justify-between gap-2 border-b py-1">
                    <dt>{name}</dt>
                    <dd>
                      <Status value={value} />
                    </dd>
                  </div>
                ))}
              </dl>
              {open.performance && <p className="text-xs text-muted-foreground">{open.performance}</p>}
              {open.issues && (
                <p className="break-words text-xs">
                  <strong>{t("verification.issues")}:</strong> {open.issues}
                </p>
              )}
              {variant ? (
                <>
                  <AppNativeSelect
                    aria-label={t("verification.screen")}
                    value={variant}
                    onChange={(e) => setVariant(e.target.value)}
                    options={Object.keys(open.variants).map((value) => ({ value }))}
                  />
                  <p className="break-words text-xs text-muted-foreground">
                    {open.variants[variant]?.status} {open.variants[variant]?.note}{" "}
                    {Object.entries(open.variants[variant]?.actions ?? {}).map(([k, v]) => `${k}: ${v}`).join(", ")}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {shots.map((path) => (
                      <Shot key={path} path={path} />
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">{t("verification.noEvidence")}</p>
              )}
            </>
          )}
        </AppDialogContent>
      </AppDialog>
    </div>
  );
}
