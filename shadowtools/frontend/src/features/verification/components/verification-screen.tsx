"use client";
/* Admin view of tool verification: totals, per-category progress, every tool, and one tool's real screenshots. */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleSlash,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { AppBadge } from "@/components/custom/app-badge";
import { AppButton } from "@/components/custom/app-button";
import { AppDialog, AppDialogContent, AppDialogHeader, AppDialogTitle } from "@/components/custom/app-dialog";
import { AppIconButton } from "@/components/custom/app-icon-button";
import { AppTooltip } from "@/components/custom/app-tooltip";
import { AppSelect } from "@/components/custom/app-select";
import { AppSearchInput } from "@/components/custom/app-search-input";
import { DataTableWithPagination, type TableColumn } from "@/components/shared/common/data-table";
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
import { AiCards } from "./ai-cards";
import { Shot } from "./shot";

const ALL = "all";
const WORKING = "working";
const COMPLETED = "completed";
/** The steps an agent reports, in order (scripts/report/activity.mjs): its progress on the current tool. */
const STEPS = [
  "review",
  "test",
  "verify",
  "fix",
  "improve",
  "reuse",
  "preview",
  "themes",
  "languages",
  "responsive",
  "retest",
  "record",
  "approve",
];
type Running = {
  key: string;
  ai: string;
  agent: string;
  activity: string;
  status: string;
  progress: string;
  at: string;
  tool?: VerifiedTool;
  name: string;
};
const when = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString(undefined, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    : "-";
// Green done, red failed, orange needs attention, blue active, purple AI working, yellow queued, gray idle.
const TONES = {
  success: { icon: CheckCircle2, className: "bg-success/15 text-success" },
  error: { icon: XCircle, className: "bg-error/15 text-error" },
  warning: { icon: AlertTriangle, className: "bg-warning/15 text-warning" },
  info: { icon: Activity, className: "bg-info/15 text-info" },
  processing: { icon: Sparkles, className: "bg-processing/15 text-processing" },
  pending: { icon: Clock, className: "bg-pending/15 text-pending" },
  offline: { icon: CircleSlash, className: "bg-offline/15 text-offline" },
};
const TONE_OF: Record<string, keyof typeof TONES> = {
  PASS: "success",
  APPROVED: "success",
  VERIFIED: "success",
  FAIL: "error",
  FAILED: "error",
  BLOCKED: "warning",
  "VISUAL REVIEW": "warning",
  TESTING: "info",
  "IN PROGRESS": "info",
  FIXING: "processing",
  PENDING: "pending",
  RETESTING: "pending",
};
const Status = ({ value }: { value: string }) => {
  const { icon: Icon, className } = TONES[TONE_OF[value] ?? "offline"];
  return (
    <AppBadge soft className={`gap-1 whitespace-nowrap ${className}`}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {value}
    </AppBadge>
  );
};

export function VerificationScreen() {
  const { t } = useOptionalI18n();
  const [data, setData] = useState<VerificationStatus>();
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(ALL);
  const [stage, setStage] = useState(WORKING);
  const [who, setWho] = useState(ALL);
  const [pageSize, setPageSize] = useState(25);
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
  const active = useMemo(
    () => new Map((live?.workers ?? []).filter((w) => w.state === "active" && w.slug).map((w) => [w.slug!, w])),
    [live],
  );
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

  const working = stage === WORKING;
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const filters = useMemo(
    () => ({
      category: category === ALL ? undefined : category,
      // Under the running rows the working view lists the finished tools.
      stage: stage === ALL ? undefined : stage === WORKING ? COMPLETED : stage,
      who: who === ALL ? undefined : who,
      search: query || undefined,
    }),
    [category, stage, who, query],
  );
  const busy = [...new Set([...(live?.agents ?? []).map((a) => a.slug), ...active.keys()].filter(Boolean))].sort().join(",");
  const [named, setNamed] = useState<VerifiedTool[]>([]);
  useEffect(() => {
    if (!busy) return;
    fetchStatus({ slugs: busy })
      .then((d) => setNamed(d.tools))
      .catch(() => {});
  }, [busy, live?.statusAt]);
  const load = useCallback(() => {
    fetchStatus({ ...filters, page, size: pageSize })
      .then((d) => {
        setData(d);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [filters, page, pageSize]);
  useEffect(() => {
    // Again when the report changes, with a slow fallback for when nothing says so.
    load();
    const timer = setInterval(load, 300_000);
    return () => clearInterval(timer);
  }, [load, live?.statusAt]);

  const tools = useMemo(() => data?.tools ?? [], [data]);
  // Only what is being worked on this moment: AI agents that reported recently, and browser workers mid-check.
  const running = useMemo(() => {
    const bySlug = new Map([...tools, ...named].map((x) => [x.slug, x]));
    const entries: Running[] = [
      ...(live?.agents ?? []).map((a) => ({
        key: a.agent,
        ai: a.ai,
        agent: a.agent,
        activity: [t(`verification.step.${a.step}`), a.note].filter(Boolean).join(": "),
        status: a.step === "blocked" ? "BLOCKED" : a.step === "fix" ? "FIXING" : a.step === "retest" ? "RETESTING" : "TESTING",
        progress: STEPS.includes(a.step) ? `${STEPS.indexOf(a.step) + 1}/${STEPS.length}` : "-",
        at: a.at,
        tool: bySlug.get(a.slug),
        name: bySlug.get(a.slug)?.name ?? (a.slug || a.task || "-"),
      })),
      ...(live?.workers ?? [])
        .filter((w) => w.state === "active" && w.slug)
        .map((w) => ({
          key: w.id,
          ai: t("verification.browserWorkers"),
          agent: w.id,
          activity: [w.step, w.variant].filter(Boolean).join(" · "),
          status: "TESTING",
          progress: w.total ? `${w.done ?? 0}/${w.total}` : "-",
          at: w.at ?? "",
          tool: bySlug.get(w.slug!),
          name: bySlug.get(w.slug!)?.name ?? w.slug!,
        })),
    ];
    // Under what is running: the tools that are finished. Everything else is one filter away.
    const busy = new Set(entries.map((x) => x.tool?.slug));
    const finished = (working ? tools : [])
      .filter((x) => !busy.has(x.slug))
      .map((x) => ({
        key: x.slug,
        ai: x.ai?.join(", ") || "-",
        agent: "-",
        activity: x.lastAction || "-",
        status: x.stage,
        progress: "100%",
        at: x.lastTested,
        tool: x,
        name: x.name,
      }));
    const q = search.trim().toLowerCase();
    const ai = { Claude: "Claude", Codex: "Codex", Gemini: "Gemini" }[who];
    const shownNow = entries.filter(
      (x) =>
        (category === ALL || x.tool?.category === category) &&
        (who === ALL || (who === "browser" ? x.agent.startsWith("browser-") : !!ai && x.ai.includes(ai))) &&
        (!q || x.name.toLowerCase().includes(q) || x.agent.includes(q)),
    );
    // What runs now leads the first page; finished tools follow, page by page.
    return [...(page === 1 ? shownNow : []), ...finished];
  }, [live, tools, named, working, page, search, category, who, t]);
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pages);
  const count = (s: string) => data?.counts[s] ?? 0;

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

  if (failed && !data)
    return (
      <div className="space-y-6">
        <AiCards />
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-muted-foreground">
            {t("verification.unavailable")}
          </p>
          <AppButton variant="outline" size="sm" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={load}>
            {t("site.retry")}
          </AppButton>
        </div>
      </div>
    );

  const text = (key: string, label: string, width: string, value: (x: VerifiedTool) => string): TableColumn<VerifiedTool> => ({
    key,
    label: t(`verification.${label}`),
    maxWidth: width,
    render: (x) => (
      <AppTooltip content={value(x)}>
        <span className="block truncate">{value(x)}</span>
      </AppTooltip>
    ),
  });
  const badge = (key: string, label: string, value: (x: VerifiedTool) => string): TableColumn<VerifiedTool> => ({
    key,
    label: t(`verification.${label}`),
    render: (x) => <Status value={value(x)} />,
  });
  const columns: TableColumn<VerifiedTool>[] = [
    text("name", "tool", "18rem", (x) => x.name),
    text("worker", "assigned", "10rem", (x) => active.get(x.slug)?.id ?? fixing.get(x.slug) ?? (x.ai?.join(", ") || "-")),
    text("lastAction", "lastAction", "12rem", (x) => x.lastAction || "-"),
    text("category", "category", "11rem", (x) => x.category),
    badge("stage", "status", (x) => x.stage),
    text("activity", "activity", "14rem", (x) => t(`verification.act.${activity(x)}`)),
    badge("automated", "browser", (x) => x.automated),
    badge("output", "output", (x) => x.checks["Engine correctness"] ?? "NOT TESTED"),
    badge("visual", "visualReview", (x) => x.visual),
    text("found", "found", "6rem", (x) => String(x.found)),
    text("fixed", "fixedCount", "6rem", (x) => String(Math.max(0, x.found - x.open))),
    text("percent", "progress", "5rem", (x) => `${x.percent}%`),
    text("lastTested", "lastUpdated", "8rem", (x) => when(x.lastTested)),
    {
      key: "actions",
      label: t("verification.view"),
      isPinnedRight: true,
      truncate: false,
      render: (x) => (
        <div className="flex items-center gap-1">
          <AppTooltip content={t("verification.view")}>
            <AppIconButton
              label={t("verification.view")}
              title=""
              onClick={() => {
                setOpen(x);
                setVariant(Object.keys(x.variants)[0] ?? "");
              }}
            >
              <Eye className="h-4 w-4" />
            </AppIconButton>
          </AppTooltip>
          <AppTooltip content={t("verification.openTool")}>
            <AppIconButton label={t("verification.openTool")} title="" onClick={() => window.open(`/${x.slug}`, "_blank", "noreferrer")}>
              <ExternalLink className="h-4 w-4" />
            </AppIconButton>
          </AppTooltip>
          <AppTooltip content={t("verification.retest")}>
            <AppIconButton label={t("verification.retest")} title="" onClick={() => void act(() => queueRetest([x.slug]))}>
              <RotateCcw className="h-4 w-4" />
            </AppIconButton>
          </AppTooltip>
        </div>
      ),
    },
  ];
  const cell = (key: string, label: string, width: string, value: (x: Running) => string): TableColumn<Running> => ({
    key,
    label: t(`verification.${label}`),
    maxWidth: width,
    render: (x) => (
      <AppTooltip content={value(x)}>
        <span className="block truncate">{value(x)}</span>
      </AppTooltip>
    ),
  });
  const runningColumns: TableColumn<Running>[] = [
    cell("ai", "aiName", "8rem", (x) => x.ai),
    cell("agent", "agent", "9rem", (x) => x.agent),
    cell("category", "category", "10rem", (x) => x.tool?.category ?? "-"),
    cell("subcategory", "subcategory", "10rem", (x) => x.tool?.subcategory ?? "-"),
    cell("name", "tool", "16rem", (x) => x.name),
    cell("activity", "activity", "16rem", (x) => x.activity),
    { key: "status", label: t("verification.status"), render: (x) => <Status value={x.status} /> },
    cell("progress", "progress", "5rem", (x) => x.progress),
    cell("updated", "lastUpdated", "8rem", (x) => when(x.at)),
    {
      key: "actions",
      label: t("verification.view"),
      isPinnedRight: true,
      truncate: false,
      render: (x) => {
        const tool = x.tool;
        if (!tool) return null;
        return (
          <div className="flex items-center gap-1">
            <AppTooltip content={t("verification.view")}>
              <AppIconButton
                label={t("verification.view")}
                title=""
                onClick={() => {
                  setOpen(tool);
                  setVariant(Object.keys(tool.variants)[0] ?? "");
                }}
              >
                <Eye className="h-4 w-4" />
              </AppIconButton>
            </AppTooltip>
            <AppTooltip content={t("verification.openTool")}>
              <AppIconButton
                label={t("verification.openTool")}
                title=""
                onClick={() => window.open(`/${tool.slug}`, "_blank", "noreferrer")}
              >
                <ExternalLink className="h-4 w-4" />
              </AppIconButton>
            </AppTooltip>
          </div>
        );
      },
    },
  ];
  const pick = (set: (v: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const shots = open?.variants[variant]?.shots ?? [];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="title-page">{t("verification.title")}</h1>
          <p className="text-xs text-muted-foreground">
            {t("verification.updated")} {data ? `${when(data.generated)} · ${data.commit}` : t("verification.loading")}
            {paused ? ` · ${t("verification.paused")}` : ""}
            {data?.queued ? ` · ${t("verification.queued")}: ${data.queued}` : ""}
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
            disabled={working || total === 0 || total === data?.all}
            onClick={() => void act(() => fetchStatus({ ...filters, slugsOnly: true }).then((d) => queueRetest(d.slugs ?? [])))}
          >
            {t("verification.queueShown")} ({total})
          </AppButton>
          <AppButton size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={() => void exportReport()}>
            {t("verification.export")}
          </AppButton>
        </div>
      </div>

      <AiCards />

      <p className="text-sm tabular-nums" data-testid="live-totals">
        <AppBadge soft data-testid="live-state">
          {live?.state ?? t("verification.stopped")}
        </AppBadge>{" "}
        {t("verification.workers")}: {active.size} · {t("verification.total")} {data?.all ?? 0} · {t("verification.pending")}{" "}
        {count("PENDING") + count("VISUAL REVIEW")} · {t("verification.testing")}{" "}
        {[...active.keys()].filter((slug) => !fixing.has(slug)).length} · {t("verification.fixing")} {fixing.size} ·{" "}
        {t("verification.retesting")} {count("RETESTING")} · {t("verification.failed")} {count("FAILED")} · {t("verification.verified")}{" "}
        {count("VERIFIED")} · {t("verification.approved")} {count("APPROVED")}
        {live ? ` · ${t("verification.checks")} ${live.totals.done}/${live.totals.checks}` : ""}
      </p>

      <div className="flex flex-wrap gap-2 md:flex-nowrap">
        <div className="min-w-56 flex-1">
          <AppSearchInput
            value={search}
            aria-label={t("verification.search")}
            placeholder={t("verification.search")}
            onChange={(e) => pick(setSearch)(e.target.value)}
          />
        </div>
        <AppSelect
          className="w-56"
          aria-label={t("verification.category")}
          value={category}
          onValueChange={pick(setCategory)}
          options={[
            { value: ALL, label: t("verification.allCategories") },
            ...(data?.categories ?? []).map((name) => ({ value: name, label: name })),
          ]}
        />
        <AppSelect
          className="w-48"
          aria-label={t("verification.status")}
          value={stage}
          onValueChange={pick(setStage)}
          options={[
            { value: WORKING, label: t("verification.workingNow") },
            { value: ALL, label: t("verification.allStatuses") },
            { value: COMPLETED, label: t("verification.completedWork") },
            ...STAGES.map((value) => ({ value, label: value })),
          ]}
        />
        <AppSelect
          className="w-48"
          aria-label={t("verification.assigned")}
          value={who}
          onValueChange={pick(setWho)}
          options={[
            { value: ALL, label: t("verification.allWorkers") },
            { value: "Claude", label: "Claude" },
            { value: "Codex", label: "Codex CLI" },
            { value: "Gemini", label: "Gemini / Antigravity" },
            { value: "browser", label: t("verification.browserWorkers") },
          ]}
        />
      </div>

      {working ? (
        <DataTableWithPagination<Running>
          data={data ? running : null}
          loading={!data}
          emptyMessage={t("verification.nothingRunning")}
          columns={runningColumns}
          viewable={false}
          getRowKey={(x) => x.key}
          totalElements={total}
          currentPage={current}
          totalPages={pages}
          pageSize={pageSize}
          pageSizeOptions={[10, 25, 50, 100]}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          onPageChange={setPage}
        />
      ) : (
        <DataTableWithPagination<VerifiedTool>
          data={data ? tools : null}
          loading={!data}
          emptyMessage={t("verification.noResults")}
          columns={columns}
          viewable={false}
          getRowKey={(x) => x.slug}
          totalElements={total}
          currentPage={current}
          totalPages={pages}
          pageSize={pageSize}
          pageSizeOptions={[10, 25, 50, 100]}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          onPageChange={setPage}
        />
      )}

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
                <AppButton
                  variant="outline"
                  size="sm"
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                  onClick={() => void act(() => queueRetest([open.slug]))}
                >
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
                  <AppSelect
                    className="w-56"
                    aria-label={t("verification.screen")}
                    value={variant}
                    onValueChange={setVariant}
                    options={Object.keys(open.variants).map((value) => ({ value, label: value }))}
                  />
                  <p className="break-words text-xs text-muted-foreground">
                    {open.variants[variant]?.status} {open.variants[variant]?.note}{" "}
                    {Object.entries(open.variants[variant]?.actions ?? {})
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(", ")}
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
