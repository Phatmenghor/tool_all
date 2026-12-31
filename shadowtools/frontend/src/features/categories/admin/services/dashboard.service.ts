/* Admin dashboard API. */
import { axiosClientWithAuth } from "@/utils/axios";
import type { AdminDashboard } from "../store/models/dashboard";

const API = "/api/v1/admin/dashboard";

/** Dashboard figures (users, tools by status, feedback, daily series). */
export async function fetchAdminDashboard(): Promise<AdminDashboard> {
  return (await axiosClientWithAuth.get(API)).data.data;
}
