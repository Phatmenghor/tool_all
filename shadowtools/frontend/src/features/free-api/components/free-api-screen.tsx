"use client";

/* Free API page shell: navigation, overview, docs, playground, keys, dashboard and admin. The tab comes from the route, the endpoint from ?op=. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppButton, AppCard, AppLink } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import contract from "../free-api-contract.json";
import { clearHistory } from "../store/slice/free-api-slice";
import { freeApiOrigin, isFreeApiOnline } from "../services/free-api.service";
import AdminPanel from "./admin-panel";
import DashboardPanel from "./dashboard-panel";
import EndpointSidebar from "./endpoint-sidebar";
import KeysPanel from "./keys-panel";
import PlaygroundPanel from "./playground-panel";
import Tutorials from "./tutorials";
import { DEFAULT_OPERATION, panel } from "./ui";

interface Props {
  tab: string;
  /** Not used: the language comes from the i18n provider. */
  kh?: boolean;
}

/** The Free API screen for the given route tab. */
export default function FreeApiScreen({ tab }: Props) {
  const { t } = useOptionalI18n();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const history = useAppSelector((s) => s.freeApi.history);
  const [selected, setSelected] = useState(DEFAULT_OPERATION);
  const [live, setLive] = useState<boolean | null>(null);
  const [search, setSearch] = useState("");
  const [apiKey, setApiKey] = useState("");

  useEffect(() => {
    const sync = () => setSelected(new URLSearchParams(location.search).get("op") || DEFAULT_OPERATION);
    sync();
    window.addEventListener("popstate", sync);
    isFreeApiOnline().then(setLive);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const op = contract.find((x) => x.id === selected) || contract.find((x) => x.id === DEFAULT_OPERATION)!;
  const nav = [
    ["", t("freeApi.nav.overview")],
    ["docs", t("freeApi.nav.docs")],
    ["playground", t("freeApi.nav.playground")],
    ["my-keys", t("freeApi.nav.myKeys")],
    ["dashboard", t("freeApi.nav.dashboard")],
  ];

  function select(id: string) {
    window.history.pushState(null, "", `?op=${id}`);
    setSelected(id);
  }

  if (tab === "admin") return <AdminPanel />;
  return (
    <section className="space-y-5 py-5">
      <nav className="flex gap-2 overflow-x-auto whitespace-nowrap" aria-label={t("freeApi.nav.label")}>
        {nav.map(([path, label]) => (
          <AppLink
            variant="nav"
            className={cn("border", tab === path && "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
            aria-current={tab === path ? "page" : undefined}
            key={path}
            href={`/free-api${path ? `/${path}` : ""}${["docs", "playground"].includes(path) ? `?op=${op.id}` : ""}`}
          >
            {label}
          </AppLink>
        ))}
        <AppLink variant="nav" className="border" href="/login">
          {t("freeApi.nav.signIn")}
        </AppLink>
      </nav>
      {live === false && <p role="alert">{t("freeApi.unavailable")}</p>}
      {!tab && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {[
              [t("freeApi.overview.ecommerce"), DEFAULT_OPERATION, t("freeApi.overview.ecommerceSub")],
              [t("freeApi.overview.movie"), "get_api_v1_movie_movies", t("freeApi.overview.movieSub")],
            ].map(([title, id, subtitle]) => (
              <AppLink className="block" href={`/free-api/docs?op=${id}`} key={id}>
                <AppCard className={panel}>
                  <strong className="text-xl">{title}</strong>
                  <p>{subtitle}</p>
                </AppCard>
              </AppLink>
            ))}
          </div>
          <p>{t("freeApi.overview.note")}</p>
          <AppButton asChild>
            <Link href="/free-api/playground">{t("freeApi.overview.tryApi")}</Link>
          </AppButton>
          <AppCard className={cn(panel, "overflow-auto")}>
            <pre>curl {freeApiOrigin}/api/v1/ecommerce/products</pre>
          </AppCard>
          <Tutorials />
        </div>
      )}
      {tab === "my-keys" && (
        <KeysPanel
          onUseKey={(secret) => {
            setApiKey(secret);
            router.push(`/free-api/playground?op=${op.id}`);
          }}
        />
      )}
      {tab === "dashboard" && <DashboardPanel apiKey={apiKey} />}
      {(tab === "docs" || tab === "playground") && (
        <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <EndpointSidebar selected={op} search={search} onSearch={setSearch} onSelect={select} />
          <div className="min-w-0 space-y-4">
            <PlaygroundPanel key={op.id} op={op} docs={tab === "docs"} apiKey={apiKey} onApiKey={setApiKey} />
            {history.length > 0 && (
              <details>
                <summary>{t("freeApi.history.title")}</summary>
                <AppButton variant="outline" size="sm" onClick={() => dispatch(clearHistory())}>
                  {t("freeApi.history.clear")}
                </AppButton>
                {history.map((h) => (
                  <p key={h.id} className="text-xs">
                    {h.method} {h.url} · {h.status} · {h.millis} ms
                  </p>
                ))}
              </details>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
