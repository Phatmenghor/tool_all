/* Admin dashboard API. */
import { axiosClientWithAuth } from "@/utils/axios";
import type { AdminDashboard, SystemHealth } from "../store/models/dashboard";

const API = "/api/v1/admin/dashboard";

/** Dashboard figures (users, tools by status, feedback, daily series). */
export async function fetchAdminDashboard(): Promise<AdminDashboard> {
  return (await axiosClientWithAuth.get(API)).data.data;
}

/** Measured state of the backend and the services it depends on. */
export async function fetchSystemHealth(): Promise<SystemHealth> {
  return (await axiosClientWithAuth.get(`${API}/health`)).data.data;
}
