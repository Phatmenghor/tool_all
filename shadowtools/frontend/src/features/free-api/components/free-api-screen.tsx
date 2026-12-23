"use client";

/**
 * Free API - the page shell: top navigation, overview, docs, playground, keys, dashboard and admin.
 * The tab comes from the route (/free-api/[tab]); the selected endpoint from ?op=.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
import { DEFAULT_OPERATION, Translate, button, panel, primary } from "./ui";

interface Props {
  tab: string;
  kh: boolean;
}

export default function FreeApiScreen({ tab, kh }: Props) {
  const t: Translate = (en, km) => (kh ? km : en);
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
    ["", t("Overview", "ទិដ្ឋភាពទូទៅ")],
    ["docs", t("Documentation", "ឯកសារ")],
    ["playground", t("Playground", "សាកល្បង")],
    ["my-keys", t("My API Keys", "សោ API របស់ខ្ញុំ")],
    ["dashboard", t("Dashboard", "ផ្ទាំងព័ត៌មាន")],
  ];

  function select(id: string) {
    window.history.pushState(null, "", `?op=${id}`);
    setSelected(id);
  }

  if (tab === "admin") return <AdminPanel t={t} />;
  return (
    <section className="space-y-5 py-5">
      <nav className="flex gap-2 overflow-x-auto whitespace-nowrap" aria-label="Free API">
        {nav.map(([path, label]) => (
          <Link
            className={tab === path ? primary : button}
            key={path}
            href={`/free-api${path ? `/${path}` : ""}${["docs", "playground"].includes(path) ? `?op=${op.id}` : ""}`}
          >
            {label}
          </Link>
        ))}
        <Link className={button} href="/login">
          {t("Sign in", "ចូល")}
        </Link>
      </nav>
      {live === false && (
        <p role="alert">{t("API unavailable. Showing the saved contract.", "API មិនអាចប្រើបាន។ កំពុងបង្ហាញឯកសារដែលបានរក្សាទុក។")}</p>
      )}
      {!tab && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {[
              ["E-commerce", DEFAULT_OPERATION, "Products · Categories · Orders"],
              ["Movie", "get_api_v1_movie_movies", "Movies · Actors · Genres"],
            ].map(([title, id, subtitle]) => (
              <Link className={panel} href={`/free-api/docs?op=${id}`} key={id}>
                <strong className="text-xl">{title}</strong>
                <p>{subtitle}</p>
              </Link>
            ))}
          </div>
          <p>
            {t(
              "Guest reads use shared samples. Keep your key on your server. Personal changes expire after 7 days by default.",
              "ភ្ញៀវអាចអានទិន្នន័យគំរូ។ រក្សាសោនៅម៉ាស៊ីនមេ។ ទិន្នន័យផ្ទាល់ខ្លួនផុតកំណត់ក្រោយ ៧ ថ្ងៃ។",
            )}
          </p>
          <Link className={primary} href="/free-api/playground">
            {t("Try API", "សាកល្បង API")}
          </Link>
          <pre className={`${panel} overflow-auto`}>curl {freeApiOrigin}/api/v1/ecommerce/products</pre>
          <Tutorials t={t} />
        </div>
      )}
      {tab === "my-keys" && (
        <KeysPanel
          t={t}
          onUseKey={(secret) => {
            setApiKey(secret);
            router.push(`/free-api/playground?op=${op.id}`);
          }}
        />
      )}
      {tab === "dashboard" && <DashboardPanel t={t} apiKey={apiKey} />}
      {(tab === "docs" || tab === "playground") && (
        <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <EndpointSidebar selected={op} search={search} onSearch={setSearch} onSelect={select} t={t} />
          <div className="min-w-0 space-y-4">
            <PlaygroundPanel key={op.id} op={op} docs={tab === "docs"} apiKey={apiKey} onApiKey={setApiKey} t={t} />
            {history.length > 0 && (
              <details>
                <summary>{t("History", "ប្រវត្តិ")}</summary>
                <button className={button} onClick={() => dispatch(clearHistory())}>
                  {t("Clear", "សម្អាត")}
                </button>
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
