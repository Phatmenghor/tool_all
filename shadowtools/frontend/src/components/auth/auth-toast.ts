/* The one success message of signing in, registering and signing out: short, and never stacked twice. */
import type { ToastOptions } from "react-toastify";

export const authToast = (event: "signed-in" | "created" | "signed-out"): ToastOptions => ({
  toastId: `auth-${event}`,
  autoClose: 3000,
});
