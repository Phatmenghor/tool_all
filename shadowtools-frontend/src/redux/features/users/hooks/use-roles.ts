/* Hook to fetch system roles dynamically from GET /api/v1/admin/roles for tables and select inputs. */
"use client";

import { useEffect, useMemo, useState } from "react";
import { axiosClientWithAuth } from "@/utils/axios";
import { USER_ROLE_OPTIONS } from "@/constants/app-resource/status/filter-status";

export interface RoleOptionModel {
  code: string;
  name: string;
  authority: string;
  description: string;
}

export function useRoles() {
  const [roles, setRoles] = useState<RoleOptionModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    axiosClientWithAuth
      .get<{ data: RoleOptionModel[] }>("/api/v1/admin/roles")
      .then((res) => {
        if (active && Array.isArray(res.data?.data)) {
          setRoles(res.data.data);
        }
      })
      .catch(() => {
        // Fallback silently to default enum options if endpoint is temporarily unavailable
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const roleOptions = useMemo(() => {
    if (roles.length === 0) return USER_ROLE_OPTIONS;
    return roles.map((r) => ({ value: r.code, label: r.name }));
  }, [roles]);

  const roleFilterOptions = useMemo(
    () => [{ value: "ALL", label: "All roles" }, ...roleOptions],
    [roleOptions]
  );

  return { roles, roleOptions, roleFilterOptions, isLoading };
}
