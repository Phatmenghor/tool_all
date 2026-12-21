import { describe, expect, it, vi } from "vitest";
import { usersTableColumns } from "@/components/tables/users-table";
import { toolsTableColumns } from "@/components/tables/tools-table";
import { categoriesTableColumns } from "@/components/tables/categories-table";
import { rolesTableColumns } from "@/components/tables/roles-table";
import { settingsTableColumns } from "@/components/tables/settings-table";
import { auditTableColumns } from "@/components/tables/audit-table";

const h = { onEdit: vi.fn(), onDelete: vi.fn() };
const TIME = new Set(["createdAt", "lastLoginAt", "updatedAt"]);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tables: Record<string, { cols: any[]; sortable: string[] }> = {
  users: { cols: usersTableColumns({ data: null, handlers: { handleEdit: vi.fn(), handleDelete: vi.fn(), handleResetPassword: vi.fn() } }), sortable: ["createdAt", "lastLoginAt"] },
  tools: { cols: toolsTableColumns(h), sortable: ["createdAt"] },
  categories: { cols: categoriesTableColumns(h), sortable: ["createdAt"] },
  roles: { cols: rolesTableColumns(h), sortable: ["createdAt"] },
  settings: { cols: settingsTableColumns(h), sortable: ["createdAt"] },
  audit: { cols: auditTableColumns(null), sortable: ["createdAt"] },
};

describe.each(Object.entries(tables))("%s table", (_name, { cols, sortable }) => {
  it("has a createdAt column", () => {
    expect(cols.some((c) => c.key === "createdAt")).toBe(true);
  });
  it("only time columns are sortable", () => {
    const keys = cols.filter((c) => c.sortable).map((c) => c.sortField ?? c.key);
    expect(keys.sort()).toEqual([...sortable].sort());
    for (const k of keys) expect(TIME.has(k)).toBe(true);
  });
});
