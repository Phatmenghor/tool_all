import { afterEach, describe, expect, it, vi } from "vitest";
import { baseName, mimeForFilename, saveBlobAs } from "@/lib/download";

describe("download helpers", () => {
  it("guesses mime types by extension", () => {
    expect(mimeForFilename("a.PNG")).toBe("image/png");
    expect(mimeForFilename("a.pdf")).toBe("application/pdf");
    expect(mimeForFilename("noext")).toBe("application/octet-stream");
  });

  it("takes the last path segment", () => {
    expect(baseName("a/b/c.txt")).toBe("c.txt");
    expect(baseName("c.txt")).toBe("c.txt");
  });
});

describe("saveBlobAs", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rejects an empty blob", () => {
    expect(() => saveBlobAs(new Blob([]), "a.txt")).toThrow(/nothing to download/);
  });

  it("clicks a hidden anchor with the file name and revokes the url later", () => {
    vi.useFakeTimers();
    const anchor = { click: vi.fn(), remove: vi.fn(), style: {} } as Record<string, unknown>;
    const append = vi.fn();
    vi.stubGlobal("document", { createElement: () => anchor, body: { appendChild: append } });
    vi.stubGlobal("window", { setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) });
    const revoke = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: revoke });

    saveBlobAs(new Blob(["x"]), "dir/report.csv");

    expect(anchor.download).toBe("report.csv");
    expect(anchor.href).toBe("blob:x");
    expect(anchor.click).toHaveBeenCalled();
    expect(anchor.remove).toHaveBeenCalled();
    expect(revoke).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith("blob:x");
    vi.useRealTimers();
  });
});
