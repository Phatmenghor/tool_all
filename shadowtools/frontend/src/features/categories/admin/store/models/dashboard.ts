/* Admin dashboard figures and system health. */
export interface AdminDashboard {
  users: number;
  usersLast30d: number;
  toolsByStatus: Record<string, number>;
  signupsDaily30d: { date: string; count: number }[];
  feedbackDaily30d: { date: string; count: number }[];
  feedback: { unread: number; pending: number };
}

export interface SystemCapacity {
  usedBytes: number;
  totalBytes: number;
}

export interface SystemHealth {
  checkedAt: string;
  uptimeSeconds: number;
  services: { key: "backend" | "database" | "cache" | "freeApi" | "storage"; status: "UP" | "DOWN"; latencyMs: number }[];
  memory: SystemCapacity;
  disk: SystemCapacity | null;
}
