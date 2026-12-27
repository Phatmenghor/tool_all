/* Checked above the loading skeleton: once streaming starts the status is already 200, so an unknown tool would be a "soft 404". */
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import { serverGet } from "@/lib/api-server";

export default async function ToolLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/.test(slug)) notFound();
  await serverGet(API_ENDPOINTS.PUBLIC.TOOL_DETAIL(slug)); // calls notFound() on a 404
  return children;
}
