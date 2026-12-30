import { showToast } from "@/components/shared/common/show-toast";
import { runtimeT } from "@/i18n/runtime";

/** One shared way to copy: falls back when the Clipboard API is blocked, and says so when nothing could be copied.
 * `announce` also confirms success, for buttons with no check mark of their own. */
export async function copyText(text: string, { announce = false } = {}): Promise<boolean> {
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch {
    /* blocked: try the fallback */
  }
  if (!ok) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
  }
  if (!ok) showToast.error(runtimeT("studio.copyFailed"));
  else if (announce) showToast.success(runtimeT("workspace.copied"));
  return ok;
}
