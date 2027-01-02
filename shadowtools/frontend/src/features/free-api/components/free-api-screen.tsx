"use client";

/* Free API page shell: the E-commerce or Movie endpoint list with one API key, plus the key and usage screens. */
import {
  AlertTriangle,
  ChevronRight,
  History,
  KeyRound,
  LayoutDashboard,
  Plus,
  Trash2,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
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
  /** Under sm a link with an icon shows only that icon; the label stays as its name. */
  const link = (path: string, label: string, active: boolean, Icon?: LucideIcon) => (
    <AppLink
      key={path}
      variant="nav"
      href={path}
      aria-current={active ? "page" : undefined}
      className={cn(
        "shrink-0 border border-border bg-card px-3 py-1 coarse:min-h-[var(--touch-target)]",
        Icon && "size-[var(--control-sm)] justify-center px-0 coarse:min-w-[var(--touch-target)] sm:size-auto sm:px-3",
        active && "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
      )}
      title={Icon ? label : undefined}
    >
      {Icon ? (
        <>
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{label}</span>
        </>
      ) : (
        label
      )}
    </AppLink>
  );
  const owner = apiKey ? t("freeApi.playground.personal") : t("freeApi.playground.guest");
  const OwnerIcon = apiKey ? UserRound : Users;

  return (
    <section className="min-w-0 space-y-3 py-3" onClickCapture={embedded ? keepInPlace : undefined}>
      <nav className="flex min-w-0 flex-wrap items-center gap-2" aria-label={t("freeApi.nav.label")}>
        {link("/free-api", t("freeApi.admin.keys.ecommerce"), !account && product === "ecommerce")}
        {link("/free-movie-api", t("freeApi.admin.keys.movie"), !account && product === "movie")}
        <span className="ml-auto flex gap-2">
          {link("/free-api/my-keys", t("freeApi.nav.myKeys"), tab === "my-keys", KeyRound)}
          {link("/free-api/dashboard", t("freeApi.nav.dashboard"), tab === "dashboard", LayoutDashboard)}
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
          <AppCard className="flex min-w-0 flex-wrap items-center gap-2 rounded-2xl p-2">
            <AppLink
              variant="nav"
              href="/free-api/my-keys"
              title={t("freeApi.keys.create")}
              className="size-[var(--control-sm)] shrink-0 justify-center gap-2 border border-primary bg-primary px-0 py-1 text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground coarse:min-h-[var(--touch-target)] coarse:min-w-[var(--touch-target)] sm:size-auto sm:px-3"
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{t("freeApi.keys.create")}</span>
            </AppLink>
            <AppInput
              type="password"
              autoComplete="off"
              className="h-[var(--control-sm)] min-w-0 flex-1 basis-40 rounded-[var(--r-control-sm)] sm:basis-56"
              value={apiKey}
              placeholder={t("freeApi.playground.apiKeyPlaceholder")}
              aria-label={t("freeApi.playground.apiKeyLabel")}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <AppBadge soft className="shrink-0 gap-1 p-2 sm:px-2.5 sm:py-0.5" title={owner}>
              <OwnerIcon className="size-4 sm:hidden" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{owner}</span>
            </AppBadge>
          </AppCard>
          <EndpointList key={product} product={product} openId={openId} onOpen={setOpenId} apiKey={apiKey} onApiKey={setApiKey}>
            {history.length > 0 && (
              <AppCard className={panel}>
                <details open className="group">
                  <summary className="flex min-h-[var(--control-sm)] cursor-pointer list-none items-center gap-2 rounded-lg text-sm font-semibold coarse:min-h-[var(--touch-target)] [&::-webkit-details-marker]:hidden">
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
                    <AppButton variant="outline" size="sm" title={t("freeApi.history.clear")} onClick={() => dispatch(clearHistory())}>
                      <Trash2 className="size-4 sm:hidden" aria-hidden="true" />
                      <span className="sr-only sm:not-sr-only">{t("freeApi.history.clear")}</span>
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
