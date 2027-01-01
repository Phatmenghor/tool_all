"use client";

/* Free API page shell: the E-commerce or Movie endpoint list with one API key, plus the key and usage screens. */
import { AlertTriangle, ChevronRight, History, KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AppAlert, AppBadge, AppButton, AppCard, AppInput, AppLink } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import contract from "../free-api-contract.json";
import { clearHistory } from "../store/slice/free-api-slice";
import { isFreeApiOnline } from "../services/free-api.service";
import AdminPanel from "./admin-panel";
import DashboardPanel from "./dashboard-panel";
import EndpointList from "./endpoint-list";
import KeysPanel from "./keys-panel";
import { panel, Product, PRODUCT_OPERATION, productOf } from "./ui";

interface Props {
  tab: string;
  /** Not used: the language comes from the i18n provider. */
  kh?: boolean;
  /** Shown inside another page (the admin preview): the tabs change in place instead of going to /free-api. */
  embedded?: boolean;
  /** The operation an embedded screen opens on. */
  initialOp?: string;
  /** The page's guide, related tools and so on: under the preview, beside the endpoint list. */
  children?: ReactNode;
}

/** Which list an address shows: its own name, or that of the operation it asks for. */
const productFor = (tab: string, op?: string | null): Product => {
  if (tab === "movie") return tab;
  return productOf(contract.find((x) => x.id === op)?.path ?? "") ?? "ecommerce";
};

/** The Free API screen for the given route tab. */
export default function FreeApiScreen({ tab: routeTab, embedded = false, initialOp, children }: Props) {
  const { t } = useOptionalI18n();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const history = useAppSelector((s) => s.freeApi.history);
  const [localTab, setLocalTab] = useState(routeTab);
  const tab = embedded ? localTab : routeTab;
  const [product, setProduct] = useState<Product>(() => productFor(routeTab, initialOp));
  const [openId, setOpenId] = useState(initialOp || PRODUCT_OPERATION[productFor(routeTab, initialOp)]);
  const [live, setLive] = useState<boolean | null>(null);
  const [apiKey, setApiKey] = useState("");

  /** Shows the list (and endpoint) an address asks for. */
  function show(nextTab: string, op: string | null) {
    const next = productFor(nextTab, op);
    setProduct(next);
    setOpenId(op || PRODUCT_OPERATION[next]);
  }

  useEffect(() => {
    const sync = () => {
      const op = new URLSearchParams(location.search).get("op");
      if (op) show(routeTab, op);
    };
    isFreeApiOnline().then(setLive);
    if (embedded) return;
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [embedded, routeTab]);

  /** Embedded: a plain click on a /free-api link stays on this page; a modified click still opens the public one. */
  function keepInPlace(e: React.MouseEvent) {
    const href = (e.target as HTMLElement).closest("a")?.getAttribute("href");
    if (!href || !/^\/free-(movie-)?api(\/|\?|$)/.test(href) || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    const url = new URL(href, window.location.origin);
    const next = url.pathname === "/free-movie-api" ? "movie" : (url.pathname.split("/")[2] ?? "");
    setLocalTab(next);
    if (next !== "my-keys" && next !== "dashboard") show(next, url.searchParams.get("op"));
  }

  if (tab === "admin") return <AdminPanel />;
  const account = tab === "my-keys" || tab === "dashboard";
  const link = (path: string, label: string, active: boolean) => (
    <AppLink
      key={path}
      variant="nav"
      href={path}
      aria-current={active ? "page" : undefined}
      className={cn(
        "shrink-0 border border-border bg-card",
        active && "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
      )}
    >
      {label}
    </AppLink>
  );

  return (
    <section className="min-w-0 space-y-4 py-4 sm:py-5" onClickCapture={embedded ? keepInPlace : undefined}>
      <nav className="flex min-w-0 flex-wrap items-center gap-2" aria-label={t("freeApi.nav.label")}>
        {link("/free-api", t("freeApi.admin.keys.ecommerce"), !account && product === "ecommerce")}
        {link("/free-movie-api", t("freeApi.admin.keys.movie"), !account && product === "movie")}
        <span className="flex gap-2 sm:ml-auto">
          {link("/free-api/my-keys", t("freeApi.nav.myKeys"), tab === "my-keys")}
          {link("/free-api/dashboard", t("freeApi.nav.dashboard"), tab === "dashboard")}
        </span>
      </nav>
      {live === false && (
        <AppAlert className="flex items-center gap-2.5 border-warning/40 bg-warning-50 px-4 py-3 text-sm text-warning [&>svg]:static [&>svg]:translate-y-0 [&>svg]:text-warning">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words font-medium">{t("freeApi.unavailable")}</span>
        </AppAlert>
      )}
      {!account && (
        <>
          <AppCard className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
            <AppLink
              variant="nav"
              href="/free-api/my-keys"
              className="shrink-0 gap-2 border border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
            >
              <KeyRound className="size-4" aria-hidden="true" />
              {t("freeApi.keys.create")}
            </AppLink>
            <AppInput
              type="password"
              autoComplete="off"
              className="min-w-0 flex-1 basis-56"
              value={apiKey}
              placeholder={t("freeApi.playground.apiKeyPlaceholder")}
              aria-label={t("freeApi.playground.apiKeyLabel")}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <AppBadge soft>{apiKey ? t("freeApi.playground.personal") : t("freeApi.playground.guest")}</AppBadge>
          </AppCard>
          <EndpointList key={product} product={product} openId={openId} onOpen={setOpenId} apiKey={apiKey} onApiKey={setApiKey}>
            {history.length > 0 && (
              <AppCard className={panel}>
                <details open className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                    <History className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span className="flex-1">{t("freeApi.history.title")}</span>
                    <AppBadge soft className="tabular-nums">
                      {history.length}
                    </AppBadge>
                    <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
                  </summary>
                  <div className="mt-3 max-h-60 space-y-1.5 overflow-auto">
                    {history.map((h) => (
                      <p key={h.id} className="break-all rounded-xl bg-muted/30 px-3 py-2 font-mono text-xs tabular-nums">
                        {h.method} {h.url} · {h.status} · {h.millis} ms
                      </p>
                    ))}
                    <AppButton variant="outline" size="sm" onClick={() => dispatch(clearHistory())}>
                      {t("freeApi.history.clear")}
                    </AppButton>
                  </div>
                </details>
              </AppCard>
            )}
            {children}
          </EndpointList>
        </>
      )}
      {tab === "my-keys" && (
        <KeysPanel
          onUseKey={(secret) => {
            setApiKey(secret);
            if (embedded) setLocalTab(product);
            else router.push(product === "movie" ? "/free-movie-api" : "/free-api");
          }}
        />
      )}
      {tab === "dashboard" && <DashboardPanel apiKey={apiKey} />}
      {account && children}
    </section>
  );
}
