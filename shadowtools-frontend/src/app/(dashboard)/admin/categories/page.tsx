"use client";

import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { CategoryIcon } from "@/components/site/category-icon";
import { showToast } from "@/components/shared/common/show-toast";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { fetchAdminCategoriesService, updateAdminCategoryService } from "@/redux/features/admin/store/thunks/admin-thunks";

export default function AdminCategoriesPage() {
  const dispatch = useAppDispatch();
  const categories = useAppSelector((s) => s.admin.categories);
  useEffect(() => { dispatch(fetchAdminCategoriesService()); }, [dispatch]);

  const setStatus = async (id: string, name: string, status: string) => {
    try {
      await dispatch(updateAdminCategoryService({ id, update: { status } })).unwrap();
      showToast.success(`${name} is now ${status}`);
    } catch (e) {
      showToast.error((e as string) || "Update failed");
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Categories", href: "" }]} title="Categories" />
      <p className="px-1 text-xs text-muted-foreground">ACTIVE = visitors can use its working tools and search engines can index it. PLANNED = listed as coming soon, not indexed. DISABLED = hidden everywhere.</p>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead><tr className="text-left"><th>Order</th><th>Category</th><th>Tools (live / planned)</th><th>Status</th></tr></thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id}>
                <td>{c.code.replace("cat_", "")}</td>
                <td><span className="flex items-center gap-2 font-medium"><CategoryIcon name={c.icon} className="h-4 w-4 text-primary" />{c.name}</span><span className="text-xs text-muted-foreground">/{c.slug}</span></td>
                <td><Badge variant="secondary">{c.implementedTools} / {c.plannedTools}</Badge></td>
                <td>
                  <Select value={c.status} onValueChange={(v) => setStatus(c.id, c.name, v)}>
                    <SelectTrigger className="h-8 w-32 text-xs" aria-label={`Status of ${c.name}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{["PLANNED", "ACTIVE", "DISABLED"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
