"use client";

/* Free API page shell: navigation, overview, docs, playground, keys, dashboard and admin. The tab comes from the route, the endpoint from ?op=. */
import { AlertTriangle, ArrowRight, History } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppAlert, AppBadge, AppButton, AppCard, AppLink } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import contract from "../free-api-contract.json";
import { clearHistory } from "../store/slice/free-api-slice";
import { isFreeApiOnline } from "../services/free-api.service";
import AdminPanel from "./admin-panel";
import DashboardPanel from "./dashboard-panel";
import EndpointSidebar from "./endpoint-sidebar";
import KeysPanel from "./keys-panel";
import PlaygroundPanel from "./playground-panel";
import QuickStart from "./quick-start";
import Tutorials from "./tutorials";
import { DEFAULT_OPERATION, panel } from "./ui";

interface Props {
  tab: string;
  /** Not used: the language comes from the i18n provider. */
  kh?: boolean;
  /** Shown inside another page (the admin preview): the tabs change in place instead of going to /free-api. */
  embedded?: boolean;
  /** The operation an embedded screen opens on. */
  initialOp?: string;
}

/** The Free API screen for the given route tab. */
export default function FreeApiScreen({ tab: routeTab, embedded = false, initialOp }: Props) {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const history = useAppSelector((s) => s.freeApi.history);
  const [selected, setSelected] = useState(initialOp || DEFAULT_OPERATION);
  const [localTab, setLocalTab] = useState(routeTab);
  const tab = embedded ? localTab : routeTab;
  const [live, setLive] = useState<boolean | null>(null);
  const [search, setSearch] = useState("");
  const [apiKey, setApiKey] = useState("");

  useEffect(() => {
    const sync = () => setSelected(new URLSearchParams(location.search).get("op") || DEFAULT_OPERATION);
    isFreeApiOnline().then(setLive);
    if (embedded) return;
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [embedded]);

  const op = contract.find((x) => x.id === selected) || contract.find((x) => x.id === DEFAULT_OPERATION)!;
  const nav = [
    ["", t("freeApi.nav.overview")],
    ["docs", t("freeApi.nav.docs")],
    ["playground", t("freeApi.nav.playground")],
    ["my-keys", t("freeApi.nav.myKeys")],
    ["dashboard", t("freeApi.nav.dashboard")],
  ];

  function select(id: string) {
    if (!embedded) window.history.pushState(null, "", `?op=${id}`);
    setSelected(id);
  }

  /** Shows a /free-api address in place. */
  function open(url: URL) {
    setLocalTab(url.pathname.split("/")[2] ?? "");
    const id = url.searchParams.get("op");
    if (id) setSelected(id);
  }

  /** Embedded: a plain click on a /free-api link stays on this page; a modified click still opens the public one. */
  function keepInPlace(e: React.MouseEvent) {
    const href = (e.target as HTMLElement).closest("a")?.getAttribute("href");
    if (!href || !/^\/free-api(\/|\?|$)/.test(href) || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    open(new URL(href, window.location.origin));
  }

  if (tab === "admin") return <AdminPanel />;
  return (
    <section className="min-w-0 space-y-5 py-4 sm:py-5" onClickCapture={embedded ? keepInPlace : undefined}>
      <nav className="flex min-w-0 items-center gap-2 overflow-x-auto whitespace-nowrap pb-1" aria-label={t("freeApi.nav.label")}>
        {nav.map(([path, label]) => (
          <AppLink
            variant="nav"
            className={cn(
              "shrink-0 border border-border bg-card",
              tab === path && "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
            )}
            aria-current={tab === path ? "page" : undefined}
            key={path}
            href={`/free-api${path ? `/${path}` : ""}${["docs", "playground"].includes(path) ? `?op=${op.id}` : ""}`}
          >
            {label}
          </AppLink>
        ))}
        <AppLink variant="nav" className="shrink-0 border border-border bg-card sm:ml-auto" href="/login">
          {t("freeApi.nav.signIn")}
        </AppLink>
      </nav>
      {live === false && (
        <AppAlert className="flex items-center gap-2.5 border-warning/40 bg-warning-50 px-4 py-3 text-sm text-warning [&>svg]:static [&>svg]:translate-y-0 [&>svg]:text-warning">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words font-medium">{t("freeApi.unavailable")}</span>
        </AppAlert>
      )}
      {!tab && (
        <div className="min-w-0 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {[
              [t("freeApi.overview.ecommerce"), DEFAULT_OPERATION, t("freeApi.overview.ecommerceSub")],
              [t("freeApi.overview.movie"), "get_api_v1_movie_movies", t("freeApi.overview.movieSub")],
            ].map(([title, id, subtitle]) => (
              <AppLink
                className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-ring"
                href={`/free-api/docs?op=${id}`}
                key={id}
              >
                <AppCard className={cn(panel, "group-hover:border-strong h-full transition-colors group-hover:bg-muted/30")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <h2 className="title-section break-words text-foreground">{title}</h2>
                      <p className="text-sm text-muted-foreground">{subtitle}</p>
                    </div>
                    <ArrowRight
                      className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </div>
                </AppCard>
              </AppLink>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 text-sm text-muted-foreground">{t("freeApi.overview.note")}</p>
            <AppButton asChild className="shrink-0">
              <Link href="/free-api/playground">{t("freeApi.overview.tryApi")}</Link>
            </AppButton>
          </div>
          <QuickStart />
          <Tutorials />
        </div>
      )}
      {tab === "my-keys" && (
        <KeysPanel
          onUseKey={(secret) => {
            setApiKey(secret);
            if (embedded) setLocalTab("playground");
            else router.push(`/free-api/playground?op=${op.id}`);
          }}
        />
      )}
      {tab === "dashboard" && <DashboardPanel apiKey={apiKey} />}
      {(tab === "docs" || tab === "playground") && (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <EndpointSidebar selected={op} search={search} onSearch={setSearch} onSelect={select} />
          <div className="min-w-0 space-y-4">
            <PlaygroundPanel key={op.id} op={op} docs={tab === "docs"} apiKey={apiKey} onApiKey={setApiKey} />
            {history.length > 0 && (
              <AppCard className={panel}>
                <details open>
                  <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-medium text-foreground">
                    <span className="inline-flex items-center gap-2">
                      <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      {t("freeApi.history.title")}
                    </span>
                    <AppBadge soft className="tabular-nums">
                      {history.length}
                    </AppBadge>
                  </summary>
                  <div className="mt-3 space-y-2">
                    <div className="flex justify-end">
                      <AppButton variant="outline" size="sm" onClick={() => dispatch(clearHistory())}>
                        {t("freeApi.history.clear")}
                      </AppButton>
                    </div>
                    <div className="max-h-60 space-y-1.5 overflow-auto">
                      {history.map((h) => (
                        <p
                          key={h.id}
                          className="break-all rounded-xl border border-border/60 bg-muted/20 px-3 py-2 font-mono text-xs tabular-nums text-foreground"
                        >
                          {h.method} {h.url} · {h.status} · {h.millis} ms
                        </p>
                      ))}
                    </div>
                  </div>
                </details>
              </AppCard>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
