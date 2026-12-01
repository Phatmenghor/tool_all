"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { showToast } from "@/components/shared/common/show-toast";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { fetchAdminPlansService, grantPlanService, updateAdminPlanService } from "@/redux/features/admin/store/thunks/admin-thunks";
import { Plan } from "@/types/catalog";

function PlanRow({ plan }: { plan: Plan }) {
  const dispatch = useAppDispatch();
  const [v, setV] = useState({ priceCents: plan.priceCents, maxFileMb: plan.maxFileMb, maxPages: plan.maxPages, jobsPerDay: plan.jobsPerDay, adsEnabled: plan.adsEnabled, premiumTools: plan.premiumTools });
  const num = (k: "priceCents" | "maxFileMb" | "maxPages" | "jobsPerDay") => (
    <Input type="number" min={k === "priceCents" ? 0 : 1} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} className="h-8 w-24" aria-label={`${plan.name} ${k}`} />
  );
  const save = async () => {
    try { await dispatch(updateAdminPlanService({ code: plan.code, update: v })).unwrap(); showToast.success(`${plan.name} plan saved`); }
    catch (e) { showToast.error((e as string) || "Could not save plan"); }
  };
  return (
    <tr>
      <td className="font-medium">{plan.name}</td><td>{num("priceCents")}</td><td>{num("maxFileMb")}</td><td>{num("maxPages")}</td><td>{num("jobsPerDay")}</td>
      <td><Checkbox checked={v.adsEnabled} onCheckedChange={(c) => setV({ ...v, adsEnabled: c === true })} aria-label={`${plan.name} shows ads`} /></td>
      <td><Checkbox checked={v.premiumTools} onCheckedChange={(c) => setV({ ...v, premiumTools: c === true })} aria-label={`${plan.name} premium tools`} /></td>
      <td><Button size="sm" onClick={save}>Save</Button></td>
    </tr>
  );
}

export default function AdminPlansPage() {
  const dispatch = useAppDispatch();
  const plans = useAppSelector((s) => s.admin.plans);
  const [grant, setGrant] = useState({ userId: "", plan: "PRO", months: 1 });
  useEffect(() => { dispatch(fetchAdminPlansService()); }, [dispatch]);

  const submitGrant = async () => {
    try { await dispatch(grantPlanService(grant)).unwrap(); showToast.success("Plan granted"); setGrant({ ...grant, userId: "" }); }
    catch (e) { showToast.error((e as string) || "Could not grant plan"); }
  };

  return (
    <div className="flex flex-1 flex-col gap-6 px-2">
      <CardHeaderSection breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Plans & billing", href: "" }]} title="Plans & billing" />
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead><tr className="text-left"><th>Plan</th><th>Price (cents)</th><th>Max MB</th><th>Max pages</th><th>Files/day</th><th>Ads</th><th>Premium</th><th /></tr></thead>
          <tbody>{plans.map((p) => <PlanRow key={`${p.code}-${p.maxFileMb}-${p.jobsPerDay}`} plan={p} />)}</tbody>
        </table>
      </div>
      <section className="max-w-xl space-y-3 rounded-xl border bg-card p-5" aria-label="Grant a plan">
        <h2 className="font-semibold">Grant a plan manually</h2>
        <p className="text-xs text-muted-foreground">No payment provider is connected yet, so paid access is granted here (provider MANUAL). It is recorded in the audit log.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input placeholder="Enter user ID (UUID)" value={grant.userId} onChange={(e) => setGrant({ ...grant, userId: e.target.value })} aria-label="User id" className="sm:col-span-3" />
          <select value={grant.plan} onChange={(e) => setGrant({ ...grant, plan: e.target.value })} className="h-9 rounded-md border bg-background px-2 text-sm" aria-label="Plan">
            {["FREE", "PRO", "BUSINESS"].map((p) => <option key={p}>{p}</option>)}
          </select>
          <Input type="number" min={1} max={36} placeholder="Enter months" value={grant.months} onChange={(e) => setGrant({ ...grant, months: Number(e.target.value) })} aria-label="Months" />
          <Button onClick={submitGrant} disabled={!grant.userId}>Grant</Button>
        </div>
      </section>
    </div>
  );
}
