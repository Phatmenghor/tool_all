/* The one success message of signing in, registering and signing out: short, and never stacked twice. */
import type { ExternalToast } from "sonner";

export const authToast = (event: "signed-in" | "created" | "signed-out"): ExternalToast => ({
  id: `auth-${event}`,
  duration: 3000,
});
