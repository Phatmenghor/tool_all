/** Not found state for the root routes. */
import { ErrorState } from "@/components/site/error-state";

export default function SiteNotFound() {
  return <ErrorState variant="notFound" compact />;
}
