/* Short helpers over the app's one toast library (sonner). */
import { toast, type ExternalToast } from "sonner";

/** Errors stay longer than the default so they can be read. */
const ERROR_DURATION_MS = 6000;

export const showToast = {
  success: (message: string, options?: ExternalToast) => {
    toast.success(message, options);
  },

  error: (message: string) => {
    toast.error(message, { duration: ERROR_DURATION_MS });
  },

  warning: (message: string) => {
    toast.warning(message);
  },

  info: (message: string) => {
    toast.info(message);
  },
};
