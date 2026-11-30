"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/app-routes/routes";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { selectAccount } from "@/redux/features/account/store/selectors/account-selectors";
import { fetchHistoryService, fetchUsageService } from "@/redux/features/account/store/thunks/account-thunks";
import { useAuthState } from "@/redux/features/auth/store/state/auth-state";
import { dateTimeFormat } from "@/utils/date/date-time-format";

export default function AccountOverviewPage() {
  const dispatch = useAppDispatch();
  const { currentUser } = useAuthState();
  const { usage, history } = useAppSelector(selectAccount);

  useEffect(() => {
    dispatch(fetchUsageService());
    dispatch(fetchHistoryService({ pageNo: 1, pageSize: 5 }));
  }, [dispatch]);

  const pct = usage ? Math.min(100, Math.round((usage.usedToday / usage.jobsPerDay) * 100)) : 0;
  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Hello, {currentUser?.displayName}</h1>
        <p className="text-sm text-muted-foreground">{currentUser?.email}</p>
      </header>

      <section aria-label="Today's usage" className="space-y-3 rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Today&apos;s usage</h2>
          <Badge>{usage?.plan ?? currentUser?.plan} plan</Badge>
        </div>
        {usage ? (
          <>
            <Progress value={pct} aria-label="Daily allowance used" />
            <p className="text-sm text-muted-foreground">{usage.usedToday} of {usage.jobsPerDay} files used · {usage.remaining} left · up to {usage.maxFileMb} MB and {usage.maxPages} pages per file</p>
            {usage.plan === "FREE" && <Button asChild size="sm" variant="outline"><Link href={ROUTES.ACCOUNT.SUBSCRIPTION}>See upgrade options</Link></Button>}
          </>
        ) : <p className="text-sm text-muted-foreground">Loading…</p>}
      </section>

      <section aria-label="Recent activity" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Recent activity</h2>
          <Link href={ROUTES.ACCOUNT.HISTORY} className="text-sm text-primary hover:underline">View all</Link>
        </div>
        {history && history.content.length > 0 ? (
          <ul className="divide-y rounded-xl border bg-card">
            {history.content.map((j) => (
              <li key={j.id} className="flex items-center justify-between gap-4 p-3 text-sm">
                <span className="font-medium">{j.tool}</span>
                <span className="text-muted-foreground">{dateTimeFormat(j.createdAt)}</span>
                <Badge variant={j.status === "FAILED" ? "destructive" : "secondary"}>{j.status}</Badge>
              </li>
            ))}
          </ul>
        ) : <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing processed yet. <Link href={ROUTES.PUBLIC.TOOLS} className="text-primary underline">Pick a tool</Link>.</p>}
      </section>
    </div>
  );
}
