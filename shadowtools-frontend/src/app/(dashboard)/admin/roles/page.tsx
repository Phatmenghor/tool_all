/* Dynamic admin Roles overview page backed by GET /api/v1/admin/roles. */
"use client";

import { useMemo, useState } from "react";
import { CardHeaderSection } from "@/components/layout/card-header-section";
import { DataTableWithPagination, TableColumn } from "@/components/shared/common/data-table";
import { AppBadge } from "@/components/custom";
import { ROUTES } from "@/constants/app-routes/routes";
import { getUserRoleColor } from "@/utils/styles/enum-style";
import { RoleOptionModel, useRoles } from "@/redux/features/users/hooks/use-roles";

export default function AdminRolesPage() {
  const { roles, isLoading } = useRoles();
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [roles, search]);

  const columns: TableColumn<RoleOptionModel>[] = useMemo(
    () => [
      {
        key: "index",
        label: "#",
        width: "60px",
        render: (_, idx) => <span className="font-medium text-muted-foreground">{idx + 1}</span>,
      },
      {
        key: "code",
        label: "Role",
        render: (r) => (
          <AppBadge variant="outline" className={getUserRoleColor(r.code)}>
            {r.name}
          </AppBadge>
        ),
      },
      {
        key: "authority",
        label: "Authority",
        render: (r) => <code className="rounded bg-muted px-2 py-0.5 text-xs">{r.authority}</code>,
      },
      {
        key: "description",
        label: "Permissions summary",
        truncate: false,
        render: (r) => <span className="text-sm text-muted-foreground">{r.description}</span>,
      },
    ],
    []
  );

  return (
    <div className="flex flex-1 flex-col gap-4 px-2">
      <CardHeaderSection
        breadcrumbs={[{ label: "Dashboard", href: ROUTES.DASHBOARD.INDEX }, { label: "Roles", href: "" }]}
        title="Roles"
        searchValue={search}
        searchPlaceholder="Search roles..."
        onSearchChange={(e) => setSearch(e.target.value)}
      />

      <DataTableWithPagination
        tableTitle="System roles"
        totalElements={filtered.length}
        data={filtered}
        columns={columns}
        loading={isLoading}
        emptyMessage="No roles found"
        getRowKey={(r) => r.code}
        currentPage={1}
        totalPages={1}
        onPageChange={() => undefined}
        showPagination={false}
      />
    </div>
  );
}
