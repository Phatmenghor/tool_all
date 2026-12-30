// utils/toast.ts
import { toast, ToastOptions } from "react-toastify";

const defaultOptions: ToastOptions = {
  position: "top-right",
  autoClose: 4000,
  hideProgressBar: false,
  closeOnClick: true,
  pauseOnHover: true,
  draggable: true,
  // Popover surface in both themes; the type icon and progress bar keep the status colour.
  className: "!rounded-[var(--r-toast)] !border !border-border !bg-popover !text-popover-foreground !shadow-lg",
};

export const showToast = {
  success: (message: string, options?: ToastOptions) => {
    toast.success(message, { ...defaultOptions, ...options });
  },

  error: (message: string) => {
    toast.error(message, defaultOptions);
  },

  warning: (message: string) => {
    toast.warning(message, defaultOptions);
  },

  info: (message: string) => {
    toast.info(message, defaultOptions);
  },
};
