/** Not found state for the admin routes. */
import { ErrorState } from "@/components/site/error-state";

export default function AdminNotFound() {
  return <ErrorState variant="notFound" area="admin" compact />;
}
