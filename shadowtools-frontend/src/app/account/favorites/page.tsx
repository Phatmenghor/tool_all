"use client";

import { AppButton, AppGridSkeleton, AppLink, EmptyState, ToolCard } from "@/components/custom";
import { ROUTES } from "@/constants";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { selectAccount } from "@/redux/features/account/store/selectors/account-selectors";
import { removeFavoriteToolService } from "@/redux/features/account/store/thunks/account-thunks";

export default function SavedToolsPage() {
  const dispatch = useAppDispatch();
  const { favorites, favoritesLoaded } = useAppSelector(selectAccount);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Saved tools</h1>
      {!favoritesLoaded ? (
        <AppGridSkeleton count={3} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" />
      ) : favorites.length === 0 ? (
        <EmptyState
          title="You have not saved any tools yet."
          description="Open any tool and choose Save tool to pin it here."
          action={
            <AppButton asChild variant="outline" size="sm">
              <AppLink href={ROUTES.PUBLIC.TOOLS}>Browse tools</AppLink>
            </AppButton>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {favorites.map((t) => (
            <div key={t.id} className="space-y-2">
              <ToolCard tool={t} />
              <AppButton
                variant="ghost"
                size="sm"
                onClick={() => dispatch(removeFavoriteToolService(t.id))}
                aria-label={`Remove ${t.name} from saved tools`}
              >
                Remove
              </AppButton>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
