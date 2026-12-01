"use client";

/* Subscription plan & billing history page using custom UI wrappers. */
import { useEffect, useState } from "react";
import { AppBadge, AppButton, PageHeader } from "@/components/custom";
import { showToast } from "@/components/shared/common/show-toast";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { selectAccount } from "@/redux/features/account/store/selectors/account-selectors";
import { checkoutService, fetchBillingService, fetchSubscriptionService } from "@/redux/features/account/store/thunks/account-thunks";
import { dateTimeFormat } from "@/utils/date/date-time-format";

type Billing = { id: string; amountCents: number; currency: string; status: string; provider: string; description?: string; createdAt: string };

export default function SubscriptionPage() {
  const dispatch = useAppDispatch();
  const { subscription } = useAppSelector(selectAccount);
  const [billing, setBilling] = useState<Billing[] | null>(null);

  useEffect(() => {
    dispatch(fetchSubscriptionService());
    dispatch(fetchBillingService({ pageNo: 1 })).unwrap().then((r) => setBilling(r.content as Billing[])).catch(() => setBilling([]));
  }, [dispatch]);

  const upgrade = async (plan: string) => {
    try {
      await dispatch(checkoutService({ plan })).unwrap();
    } catch (e) {
      showToast.info((e as string) || "Online payments are not enabled yet.");
    }
  };

  const p = subscription?.plan;
  return (
    <div className="space-y-8">
      <PageHeader title="Subscription" />
      {p && (
        <section className="space-y-3 rounded-xl border bg-card p-5" aria-label="Current plan">
          <div className="flex items-center gap-3"><h2 className="text-lg font-semibold">{p.name} plan</h2><AppBadge>{subscription?.subscription?.status ?? "ACTIVE"}</AppBadge></div>
          <ul className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
            <li>Up to {p.maxFileMb} MB per file</li><li>Up to {p.maxPages} pages</li><li>{p.jobsPerDay} files per day</li>
            <li>{p.premiumTools ? "Premium tools included" : "Premium tools not included"}</li>
          </ul>
          {subscription?.subscription?.periodEnd && <p className="text-sm">Renews / ends: {dateTimeFormat(subscription.subscription.periodEnd)} ({subscription.subscription.provider === "MANUAL" ? "granted by our team" : subscription.subscription.provider})</p>}
          {p.code === "FREE" && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Online payments are not enabled yet. You can request an upgrade and our team will enable it for you.</p>
              <div className="flex gap-2"><AppButton size="sm" onClick={() => upgrade("PRO")}>Upgrade to Pro</AppButton><AppButton size="sm" variant="outline" onClick={() => upgrade("BUSINESS")}>Business</AppButton></div>
            </div>
          )}
        </section>
      )}
      <section aria-label="Billing history" className="space-y-3">
        <h2 className="font-semibold">Billing history</h2>
        {billing === null ? <p className="text-sm text-muted-foreground">Loading…</p> : billing.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No charges yet.</p>
        ) : (
          <table className="w-full text-sm"><thead><tr className="text-left"><th>Date</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>{billing.map((b) => <tr key={b.id}><td>{dateTimeFormat(b.createdAt)}</td><td>{b.description ?? "—"}</td><td>{(b.amountCents / 100).toFixed(2)} {b.currency}</td><td>{b.status}</td></tr>)}</tbody></table>
        )}
      </section>
    </div>
  );
}
