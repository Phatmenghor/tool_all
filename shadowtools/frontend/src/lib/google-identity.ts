/** Loader + minimal typings for Google Identity Services (https://accounts.google.com/gsi/client). */
import { runtimeT } from "@/i18n/runtime";

export interface GoogleCredentialResponse {
  credential: string;
  select_by?: string;
}

interface GoogleIdApi {
  initialize: (config: {
    client_id: string;
    callback: (r: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, string | number | boolean>) => void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdApi } };
  }
}

const GSI_SRC = "https://accounts.google.com/gsi/client";
let loading: Promise<void> | null = null;

/** Loads the Google script once; resolves immediately when it is already there. */
export function loadGoogleIdentity(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GSI_SRC;
    s.async = true;
    s.defer = true;
    const timeout = window.setTimeout(() => finish(false), 15000);
    function finish(ready: boolean) {
      window.clearTimeout(timeout);
      s.onload = s.onerror = null;
      if (ready) return resolve();
      s.remove();
      loading = null;
      reject(new Error(runtimeT("errors.googleLoad")));
    }
    s.onload = () => finish(Boolean(window.google?.accounts?.id));
    s.onerror = () => finish(false);
    document.head.appendChild(s);
  });
  return loading;
}
