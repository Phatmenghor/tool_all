/* Full animated loading skeleton for individual /tools/[category]/[tool] workspace pages. */
import { ToolWorkspaceSkeleton } from "@/components/custom";
import { ScrollToTop } from "@/components/site/scroll-to-top";

export default function ToolDetailLoading() {
  return (
    <>
      <ScrollToTop />
      <ToolWorkspaceSkeleton />
    </>
  );
}
