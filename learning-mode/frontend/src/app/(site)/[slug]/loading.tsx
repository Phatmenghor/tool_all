/* Full animated loading skeleton for top-level /[slug] tool pages. */
import { ToolWorkspaceSkeleton } from "@/components/custom";
import { ScrollToTop } from "@/components/site/scroll-to-top";

export default function SlugToolLoading() {
  return (
    <>
      <ScrollToTop />
      <ToolWorkspaceSkeleton />
    </>
  );
}
