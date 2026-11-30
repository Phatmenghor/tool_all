"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ToolCard } from "@/components/site/tool-card";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { selectAccount } from "@/redux/features/account/store/selectors/account-selectors";
import { removeFavoriteToolService } from "@/redux/features/account/store/thunks/account-thunks";

export default function SavedToolsPage() {
  const dispatch = useAppDispatch();
  const { favorites, favoritesLoaded } = useAppSelector(selectAccount);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Saved tools</h1>
      {!favoritesLoaded ? <p className="text-sm text-muted-foreground">Loading…</p> : favorites.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">You have not saved any tools. Open a tool and choose <strong>Save tool</strong>. <Link href={ROUTES.PUBLIC.TOOLS} className="text-primary underline">Browse tools</Link></p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {favorites.map((t) => (
            <div key={t.id} className="space-y-2">
              <ToolCard tool={t} />
              <Button variant="ghost" size="sm" onClick={() => dispatch(removeFavoriteToolService(t.id))} aria-label={`Remove ${t.name} from saved tools`}>Remove</Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
