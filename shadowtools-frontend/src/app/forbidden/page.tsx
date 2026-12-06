import { ErrorState } from "@/components/site/error-state";

export const metadata = {
  title: "Access Denied",
  robots: { index: false, follow: false },
};

export default function ForbiddenPage() {
  return <ErrorState variant="forbidden" />;
}
