"use client";

import { Heart } from "lucide-react";
import { usePathname } from "next/navigation";
import { useRouter } from "@/hooks/use-router";
import { AppButton } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { selectFavorites } from "@/redux/features/account/store/selectors/account-selectors";
import { addFavoriteToolService, fetchFavoriteIdsService, removeFavoriteToolService } from "@/redux/features/account/store/thunks/account-thunks";
import { getToken } from "@/utils/local-storage/token";

export function FavoriteToolButton({ toolId, compact = false }: { toolId: string; compact?: boolean }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();
  const saved = useAppSelector(selectFavorites).some((t) => t.id === toolId);

  const toggle = async () => {
    if (!getToken()) {
      router.push(`${ROUTES.AUTH.LOGIN}?next=${encodeURIComponent(pathname)}`);
      return;
    }
    try {
      if (saved) await dispatch(removeFavoriteToolService(toolId)).unwrap();
      else {
        await dispatch(addFavoriteToolService(toolId)).unwrap();
        await dispatch(fetchFavoriteIdsService());
      }
      showToast.success(saved ? "Removed from saved tools" : "Saved to your tools");
    } catch (e) {
      showToast.error((e as string) || "Could not update saved tools");
    }
  };

  return (
    <AppButton variant={saved ? "default" : "outline"} size="sm" onClick={toggle} aria-pressed={saved} aria-label={saved ? "Saved" : "Save tool"} className="shrink-0 gap-2">
      <Heart className={`h-4 w-4 ${saved ? "fill-current" : ""}`} aria-hidden="true" />
      <span className={compact ? "hidden sm:inline" : undefined}>{saved ? "Saved" : "Save tool"}</span>
    </AppButton>
  );
}
