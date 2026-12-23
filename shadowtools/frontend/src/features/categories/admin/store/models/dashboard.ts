/* Admin dashboard figures. */
export interface AdminDashboard {
  users: number;
  usersLast30d: number;
  toolsByStatus: Record<string, number>;
  signupsDaily30d: { date: string; count: number }[];
  feedbackDaily30d: { date: string; count: number }[];
  feedback: { total: number; unread: number; pending: number; avgRating: number | null };
}
