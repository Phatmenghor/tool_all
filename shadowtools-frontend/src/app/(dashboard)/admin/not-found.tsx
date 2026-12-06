import { ErrorState } from "@/components/site/error-state";

export default function AdminNotFound() {
  return <ErrorState variant="notFound" area="admin" compact />;
}
