/** API route handler for api/admin/test files. */
import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { getT } from "@/i18n/server";
import { isTestFilesEnabled, listTestFilesForTool, mimeForFilename, resolveSafeTestFilePath } from "@/lib/admin-test-files";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isTestFilesEnabled()) {
    return NextResponse.json({ available: false }, { status: 404 });
  }

  const { t } = await getT();
  const sp = req.nextUrl.searchParams;
  const folder = sp.get("folder");
  const file = sp.get("file");

  if (folder !== null || file !== null) {
    if (!folder || !file) {
      return NextResponse.json({ message: t("files.notFound") }, { status: 404 });
    }
    const safePath = resolveSafeTestFilePath(folder, file);
    if (!safePath) {
      return NextResponse.json({ message: t("files.notFound") }, { status: 404 });
    }
    const bytes = fs.readFileSync(safePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": mimeForFilename(file),
        "Cache-Control": "no-store",
      },
    });
  }

  const category = sp.get("category") ?? "";
  const slug = sp.get("slug") ?? "";
  const acceptRaw = sp.get("accept") ?? "";
  const accept = acceptRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const data = listTestFilesForTool({ category, slug, accept });
  return NextResponse.json(data, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
