"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { showToast } from "@/components/shared/common/show-toast";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { fetchAdminSettingsService, SiteSetting, updateAdminSettingService } from "@/redux/features/admin/store/thunks/admin-thunks";

function Row({ s }: { s: SiteSetting }) {
  const dispatch = useAppDispatch();
  const [value, setValue] = useState(s.value ?? "");
  const save = async () => {
    try { await dispatch(updateAdminSettingService({ key: s.key, value })).unwrap(); showToast.success(`${s.key} saved`); }
    catch (e) { showToast.error((e as string) || "Could not save"); }
  };
  return (
    <div className="grid gap-2 border-b py-3 sm:grid-cols-[220px_1fr_auto] sm:items-center">
      <div><p className="text-sm font-medium">{s.key}</p><p className="text-xs text-muted-foreground">{s.description}</p></div>
      <Input placeholder={`Enter ${s.key}`} value={value} onChange={(e) => setValue(e.target.value)} aria-label={s.key} maxLength={2000} />
      <Button size="sm" onClick={save} disabled={value === (s.value ?? "")}>Save</Button>
    </div>
  );
}

export default function AdminSettingsPage() {
  const dispatch = useAppDispatch();
  const settings = useAppSelector((s) => s.admin.settings);
  useEffect(() => { dispatch(fetchAdminSettingsService()); }, [dispatch]);
  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Ads & settings", href: "" }]} title="Advertisements & site settings" />
      <p className="px-1 text-xs text-muted-foreground">Ad slots only render for visitors on plans that include ads, and only when <code>ads.enabled</code> is &quot;true&quot; and a slot id is set. No ad network script is bundled: connect your network&apos;s code before enabling.</p>
      <div className="rounded-xl border bg-card p-4">{settings.map((s) => <Row key={`${s.key}-${s.value}`} s={s} />)}</div>
    </div>
  );
}
