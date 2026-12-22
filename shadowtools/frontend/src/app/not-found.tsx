/** Not found state for the root routes. */
import { ErrorState } from "@/components/site/error-state";

export default function NotFound() {
  return <ErrorState variant="notFound" />;
}
