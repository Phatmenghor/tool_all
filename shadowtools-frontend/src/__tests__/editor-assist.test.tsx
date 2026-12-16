import { StrictMode } from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { encode as encodePng } from "fast-png";
import { ToolAssist } from "@/components/tools/tool-assist";

function makePngFile(name: string, w = 8, h = 8): File {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 120;
    data[i + 1] = 160;
    data[i + 2] = 200;
    data[i + 3] = 255;
  }
  const bytes = encodePng({ width: w, height: h, data, channels: 4, depth: 8 });
  return new File([bytes.slice().buffer], name, { type: "image/png" });
}

describe("EditorAssist under StrictMode", () => {
  const revoked: string[] = [];
  let seq = 0;
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    revoked.length = 0;
    seq = 0;
    URL.createObjectURL = vi.fn(() => `blob:live-${++seq}`);
    URL.revokeObjectURL = vi.fn((u: string) => {
      revoked.push(u);
    });
  });

  afterEach(() => {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  });

  it("keeps an active non-revoked preview src under React StrictMode", () => {
    const f1 = makePngFile("one.png");
    render(
      <StrictMode>
        <ToolAssist
          slug="image-editor"
          files={[f1]}
          values={{ rotate: "0", flip: "none", filter: "sepia" }}
          onChange={vi.fn()}
        />
      </StrictMode>,
    );

    const img = screen.getByAltText("Preview") as HTMLImageElement;
    const src = img.getAttribute("src");
    expect(src).toMatch(/^blob:live-\d+$/);
    expect(revoked).not.toContain(src);
  });

  it("supports multi-file switching, Compare original toggle, and Reset edits", () => {
    const f1 = makePngFile("first.png");
    const f2 = makePngFile("second.png");
    const onChange = vi.fn();

    render(
      <ToolAssist
        slug="image-editor"
        files={[f1, f2]}
        values={{ rotate: "90", brightness: 25, exposure: 10, filter: "vivid" }}
        onChange={onChange}
      />,
    );

    expect(screen.getByTestId("editor-file-switcher")).toBeInTheDocument();
    expect(screen.getByTestId("editor-file-pill-0")).toHaveTextContent("first.png");
    expect(screen.getByTestId("editor-file-pill-1")).toHaveTextContent("second.png");

    fireEvent.click(screen.getByTestId("editor-file-pill-1"));
    fireEvent.click(screen.getByTestId("editor-compare-toggle"));
    expect(screen.getByTestId("editor-compare-toggle")).toHaveTextContent("Showing original");

    fireEvent.click(screen.getByTestId("editor-reset-btn"));
    expect(onChange).toHaveBeenCalledWith({
      rotate: "0",
      flip: "none",
      filter: "none",
      format: "keep",
      border_color: "#ffffff",
    });
  });
});
