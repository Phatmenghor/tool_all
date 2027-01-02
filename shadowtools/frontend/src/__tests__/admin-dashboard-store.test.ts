import { describe, expect, it } from "vitest";
import admin from "@/features/categories/admin/store/slice/admin-slice";
import { fetchAdminDashboardService, fetchSystemHealthService } from "@/features/categories/admin/store/thunks/admin-thunks";
import feedback from "@/features/feedback/store/slice/feedback-slice";
import { fetchFeedbackStatsService } from "@/features/feedback/store/thunks/feedback-thunks";
import { shortDate } from "@/components/admin/charts";

describe("dashboard data: a late answer never replaces a newer one", () => {
  it("for the figures and the health check", () => {
    let s = admin(undefined, fetchAdminDashboardService.pending("old", undefined));
    s = admin(s, fetchAdminDashboardService.pending("new", undefined));
    s = admin(s, fetchAdminDashboardService.fulfilled({ users: 2 } as never, "new", undefined));
    s = admin(s, fetchAdminDashboardService.fulfilled({ users: 1 } as never, "old", undefined));
    expect(s.dashboard).toMatchObject({ users: 2 });

    s = admin(s, fetchSystemHealthService.pending("old", undefined));
    s = admin(s, fetchSystemHealthService.pending("new", undefined));
    s = admin(s, fetchSystemHealthService.fulfilled({ uptimeSeconds: 9 } as never, "new", undefined));
    s = admin(s, fetchSystemHealthService.rejected(null, "old", undefined, "late"));
    expect(s.health).toMatchObject({ uptimeSeconds: 9 });
    expect(s.healthError).toBeNull();
  });

  it("for the feedback summary", () => {
    let s = feedback(undefined, fetchFeedbackStatsService.pending("old", undefined));
    s = feedback(s, fetchFeedbackStatsService.pending("new", undefined));
    s = feedback(s, fetchFeedbackStatsService.fulfilled({ unread: 5 } as never, "new", undefined));
    s = feedback(s, fetchFeedbackStatsService.fulfilled({ unread: 1 } as never, "old", undefined));
    expect(s.unread).toBe(5);
  });
});

describe("chart dates", () => {
  it("follow the language of the page", () => {
    expect(shortDate("2026-12-03", "en")).toBe("Dec 3");
    expect(shortDate("2026-12-03", "kh")).not.toBe("Dec 3");
  });
});
