"use client";

/**
 * Free API - admin page for the platform-wide limits (retention, rate limits, modules).
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAppDispatch } from "@/redux/store";
import { FreeApiPolicy, fetchFreeApiPolicyService, saveFreeApiPolicyService } from "../store/thunks/free-api-thunks";
import { Translate, button, input, panel, primary } from "./ui";

export default function AdminPanel({ t }: { t: Translate }) {
  const dispatch = useAppDispatch();
  const [policy, setPolicy] = useState<FreeApiPolicy>({});
  const [message, setMessage] = useState("");

  useEffect(() => {
    dispatch(fetchFreeApiPolicyService())
      .unwrap()
      .then(setPolicy)
      .catch((e: string) => setMessage(String(e)));
  }, [dispatch]);

  async function save() {
    try {
      setPolicy(await dispatch(saveFreeApiPolicyService(policy)).unwrap());
      setMessage(t("Saved", "បានរក្សាទុក"));
    } catch (e) {
      setMessage(String(e));
    }
  }

  return (
    <section className={panel}>
      <h2 className="text-xl font-semibold">Free API Management</h2>
      <p role="status">{message}</p>
      <Link className={button} href="/admin/tools/free-api/edit">
        Listing visibility and ordering
      </Link>
      {Object.entries(policy).map(([k, v]) => (
        <label className="block" key={k}>
          {k.replaceAll("_", " ")}{" "}
          {typeof v === "boolean" ? (
            <input type="checkbox" checked={v} onChange={(e) => setPolicy({ ...policy, [k]: e.target.checked })} />
          ) : (
            <input
              type="number"
              className={input}
              value={v}
              min={1}
              onChange={(e) => setPolicy({ ...policy, [k]: Number(e.target.value) })}
            />
          )}
        </label>
      ))}
      {Object.keys(policy).length > 0 && (
        <button className={primary} onClick={save}>
          {t("Save", "រក្សាទុក")}
        </button>
      )}
    </section>
  );
}
