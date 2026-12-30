/* Dynamic roles for dropdowns and the roles screen: list + create / update / delete through the roles service. */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import * as rolesService from "../services/roles.service";
import type { RoleModel, RolePayload } from "../store/models/type/roles-type";
import { useOptionalI18n } from "@/context/i18n-provider";
import { removeRow, replaceRow, upsertRow } from "@/lib/list-patch";

export type { RoleModel, RolePayload } from "../store/models/type/roles-type";

const roleId = (r: RoleModel) => r.id;

/** Loads roles once and exposes mutations that patch the loaded list. */
export function useRoles() {
  const { t } = useOptionalI18n();
  const [roles, setRoles] = useState<RoleModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setRoles(await rolesService.fetchRoles());
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => setIsLoading(false));
  }, [refresh]);

  const createRole = async (payload: RolePayload) => {
    const row = await rolesService.createRole(payload);
    setRoles((all) => upsertRow(all, row, roleId));
  };

  const updateRole = async (id: string, payload: RolePayload) => {
    const row = await rolesService.updateRole(id, payload);
    setRoles((all) => replaceRow(all, row, roleId));
  };

  const deleteRole = async (id: string) => {
    await rolesService.deleteRole(id);
    setRoles((all) => removeRow(all, id, roleId));
  };

  const roleOptions = useMemo(() => roles.map((r) => ({ value: r.code, label: r.name })), [roles]);
  const roleFilterOptions = useMemo(() => [{ value: "ALL", label: t("admin.users.allRoles") }, ...roleOptions], [roleOptions, t]);

  return { roles, roleOptions, roleFilterOptions, isLoading, refresh, createRole, updateRole, deleteRole };
}
