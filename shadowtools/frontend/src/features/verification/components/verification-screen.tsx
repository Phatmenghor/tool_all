"use client";
/* Admin view of tool verification: totals, per-category progress, every tool, and one tool's real screenshots. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Download, Eye, Layers, Pause, Play, RefreshCw, RotateCcw, XCircle } from "lucide-react";
import { AppBadge } from "@/components/custom/app-badge";
import { AppButton } from "@/components/custom/app-button";
import { AppDialog, AppDialogContent, AppDialogHeader, AppDialogTitle } from "@/components/custom/app-dialog";
import { AppNativeSelect } from "@/components/custom/app-native-select";
import { AppSearchInput } from "@/components/custom/app-search-input";
import { StatCard } from "@/components/custom/app-stat-card";
import { CustomPagination } from "@/components/shared/common/custom-pagination";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import {
  fetchReport,
  fetchScreenshot,
  fetchStatus,
  queueRetest,
  setPaused,
  STAGES,
  type VerificationStatus,
  type VerifiedTool,
} from "../verification";

const PAGE_SIZE = 25;
const TONE: Record<string, string> = {
  PASS: "bg-green-500/15 text-green-800 dark:text-green-300",
  VERIFIED: "bg-green-500/15 text-green-800 dark:text-green-300",
  FAIL: "bg-destructive/15 text-destructive",
  FAILED: "bg-destructive/15 text-destructive",
};
const Status = ({ value }: { value: string }) => (
  <AppBadge soft className={TONE[value]}>
    {value}
  </AppBadge>
);

function Shot({ path }: { path: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let made: string | undefined;
    let live = true;
    fetchScreenshot(path)
      .then((blob) => {
        if (live) setUrl((made = URL.createObjectURL(blob)));
      })
      .catch(() => {});
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [path]);
  // eslint-disable-next-line @next/next/no-img-element -- an authenticated blob, not a public asset
  return url ? <img src={url} alt={path.split("/").slice(-2).join(" ")} className="w-full rounded-lg border" /> : null;
}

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
    const timer = setInterval(load, 60_000);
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
    return tools.filter(
      (x) =>
        (!category || x.category === category) &&
        (!stage || x.stage === stage) &&
        (!q || x.name.toLowerCase().includes(q) || x.slug.includes(q)),
    );
  }, [tools, search, category, stage]);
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
            {data.paused ? ` · ${t("verification.paused")}` : ""}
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
            leftIcon={data.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            onClick={() => void act(() => setPaused(!data.paused))}
          >
            {t(data.paused ? "verification.resume" : "verification.pause")}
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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Layers} label={t("verification.total")} value={String(tools.length)} hint={`${categories.length} ${t("verification.categories")}`} />
        <StatCard icon={CheckCircle2} label={t("verification.verified")} value={String(count("VERIFIED"))} hint={`${tools.length ? ((100 * count("VERIFIED")) / tools.length).toFixed(1) : 0}%`} />
        <StatCard icon={XCircle} label={t("verification.failed")} value={String(count("FAILED"))} />
        <StatCard icon={Eye} label={t("verification.awaitingReview")} value={String(count("VISUAL REVIEW"))} />
        <StatCard icon={Clock} label={t("verification.pending")} value={String(count("PENDING"))} />
        <StatCard icon={RefreshCw} label={t("verification.testing")} value={String(count("TESTING") + count("RETESTING"))} />
        <StatCard icon={Play} label={t("verification.browserTested")} value={String(tools.filter((x) => x.automated !== "PENDING").length)} />
        <StatCard icon={CheckCircle2} label={t("verification.browserPassed")} value={String(tools.filter((x) => x.automated === "PASS").length)} />
      </div>

      <div className="max-h-72 overflow-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted text-left text-xs">
            <tr>
              {["category", "total", "browserTested", "verified", "failed"].map((key) => (
                <th key={key} className="px-3 py-2 font-medium">
                  {t(`verification.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {categories.map(([name, c]) => (
              <tr key={name} className="border-t">
                <td className="px-3 py-1.5">{name}</td>
                <td className="px-3 py-1.5 tabular-nums">{c.total}</td>
                <td className="px-3 py-1.5 tabular-nums">{c.tested}</td>
                <td className="px-3 py-1.5 tabular-nums">{c.verified}</td>
                <td className="px-3 py-1.5 tabular-nums">{c.failed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-muted text-left text-xs">
            <tr>
              {["tool", "category", "status", "browser", "visualReview", "progress"].map((key) => (
                <th key={key} className="px-3 py-2 font-medium">
                  {t(`verification.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((tool) => (
              <tr key={tool.slug} className="border-t">
                <td className="px-3 py-1.5">
                  <AppButton
                    bare
                    className="text-left text-primary hover:underline"
                    onClick={() => {
                      setOpen(tool);
                      setVariant(Object.keys(tool.variants)[0] ?? "");
                    }}
                  >
                    {tool.name}
                  </AppButton>
                </td>
                <td className="px-3 py-1.5 text-muted-foreground">{tool.category}</td>
                <td className="px-3 py-1.5">
                  <Status value={tool.stage} />
                </td>
                <td className="px-3 py-1.5">
                  <Status value={tool.automated} />
                </td>
                <td className="px-3 py-1.5">
                  <Status value={tool.visual} />
                </td>
                <td className="px-3 py-1.5 tabular-nums">{tool.percent}%</td>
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
