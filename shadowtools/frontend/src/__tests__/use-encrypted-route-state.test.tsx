import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { encodeRouteState } from "@/lib/route-state";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/admin/users",
  useSearchParams: () => new URLSearchParams(search),
}));

import { useEncryptedRouteState } from "@/hooks/use-encrypted-route-state";

const defaults = { search: "", pageNo: 1, pageSize: 15, role: "ALL" };

beforeEach(() => {
  replace.mockReset();
  search = "";
  window.history.replaceState(null, "", "/admin/users");
});

describe("useEncryptedRouteState", () => {
  it("returns null initial state on a clean URL and writes nothing for the default view", () => {
    const { result } = renderHook(() => useEncryptedRouteState(defaults));
    expect(result.current.initial).toBeNull();
    result.current.write(defaults);
    expect(replace).not.toHaveBeenCalled();
  });

  it("restores the stored state synchronously on first render", () => {
    search = "q=" + encodeRouteState({ ...defaults, search: "ann", pageNo: 3, pageSize: 50 }, defaults);
    const { result } = renderHook(() => useEncryptedRouteState(defaults));
    expect(result.current.initial).toEqual({ search: "ann", pageNo: 3, pageSize: 50, role: "ALL" });
  });

  it("falls back to the default view for a tampered ?q=", () => {
    search = "q=" + encodeRouteState({ pageNo: 2 }, defaults).slice(0, -3) + "zzz";
    const { result } = renderHook(() => useEncryptedRouteState(defaults));
    expect(result.current.initial).toBeNull();
  });

  it("writes a changed view as ?q=<token> via router.replace without scrolling, and the default view back to a clean path", () => {
    const { result } = renderHook(() => useEncryptedRouteState(defaults));
    result.current.write({ ...defaults, pageNo: 2, role: "ADMIN" });
    expect(replace).toHaveBeenCalledTimes(1);
    const [url, opts] = replace.mock.calls[0];
    expect(url).toMatch(/^\/admin\/users\?q=[A-Za-z0-9_-]+$/);
    expect(url).not.toContain("ADMIN");
    expect(opts).toEqual({ scroll: false });
    result.current.write({ ...defaults, pageNo: 2, role: "ADMIN" }); // same view: no second replace
    expect(replace).toHaveBeenCalledTimes(1);
    result.current.write(defaults);
    expect(replace).toHaveBeenLastCalledWith("/admin/users", { scroll: false });
  });

  it("reports Back / Forward changes of ?q= (modal re-opens, then closes) and ignores its own writes", () => {
    const onExternal = vi.fn();
    const { result, rerender } = renderHook(() => useEncryptedRouteState(defaults, onExternal));
    act(() => result.current.write({ ...defaults, uiAction: "edit", uiActionId: "7" } as never));
    rerender(); // our own write: no external callback
    expect(onExternal).not.toHaveBeenCalled();
    // browser Back to a URL with a different view
    search = "q=" + encodeRouteState({ ...defaults, pageNo: 4, uiAction: "view", uiActionId: "9" }, defaults);
    rerender();
    expect(onExternal).toHaveBeenCalledWith(expect.objectContaining({ pageNo: 4, uiAction: "view", uiActionId: "9" }));
    // Back to the clean URL: default view, modal closed
    search = "";
    rerender();
    expect(onExternal).toHaveBeenLastCalledWith(defaults);
  });

  it("drops legacy plain params on the first write", () => {
    window.history.replaceState(null, "", "/admin/users?category=pdf-tools&keep=1");
    const { result } = renderHook(() => useEncryptedRouteState(defaults, undefined, { legacyParams: ["category"] }));
    result.current.write({ ...defaults, pageNo: 2 });
    const url = replace.mock.calls[0][0] as string;
    expect(url).toContain("keep=1");
    expect(url).not.toContain("category");
  });
});
