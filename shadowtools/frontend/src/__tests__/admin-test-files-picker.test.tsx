import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { I18nProvider } from "@/context/i18n-provider";
import {
  getTestImagesRoot,
  listTestFilesForTool,
  resolveSafeTestFilePath,
} from "@/lib/admin-test-files";
import accountReducer from "@/features/auth/account/store/slice/account-slice";
import type { ToolDetail } from "@/features/catalogs";

// These tests cover the previous (legacy) client workspace page, which stays available as a fallback; the new workspace has its own tests under src/workspace/__tests__.
vi.mock("@/workspace", () => ({ usesWorkspace: () => false, ToolWorkspaceHost: () => null }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

function makeDetail(
  slug: string,
  accept: string[],
  min = 1,
  max = 20,
  catalogSlug = "image-tools",
  strategy: "CLIENT_SIDE" | "SERVER_WORKER" = "CLIENT_SIDE",
): ToolDetail {
  return {
    tool: {
      id: slug,
      code: slug,
      name: slug === "image-editor" ? "Image Editor & Filters" : slug,
      slug,
      catalogSlug,
      catalogName: catalogSlug,
      status: "READY",
      usable: true,
      strategy,
      engineCode: slug,
    },
    definition: {
      files: { label: "Images", accept, min, max },
      options: [],
      output: "zip",
    },
    canonicalUrl: `http://localhost:4000/${slug}`,
    version: "1.0.0",
    related: [],
  };
}

function renderWorkspace(detail: ToolDetail, previewMode: boolean) {
  const store = configureStore({
    reducer: { account: accountReducer },
    preloadedState: {
      account: {
        limits: { maxFileMb: 50, maxPages: 100, batchEnabled: true, authenticated: true },
        favorites: [],
        favoritesLoaded: false,
        history: null,
        isHistoryLoading: false,
      },
    },
  });
  return render(
    <Provider store={store}>
      <I18nProvider initialLocale="en">
        <ToolWorkspace detail={detail} previewMode={previewMode} />
      </I18nProvider>
    </Provider>,
  );
}

describe("admin-test-files server helper", () => {
  const rootDir = getTestImagesRoot(process.cwd());

  it("matches only image-editor.jpg for image-editor", () => {
    const res = listTestFilesForTool({
      catalog: "image-tools",
      slug: "image-editor",
      accept: [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".gif"],
      rootDir,
    });
    expect(res.available).toBe(true);
    expect(res.matched.map((f) => f.name)).toEqual(["image-editor.jpg"]);
    expect(res.compatible.some((f) => f.name === "image-editor.jpg")).toBe(false);
    expect(res.negative.length).toBeGreaterThan(0);
  });

  it("matches compress-image* fixtures strictly for compress-image without mixing other tools", () => {
    const res = listTestFilesForTool({
      catalog: "image-tools",
      slug: "compress-image",
      accept: [".jpg", ".jpeg", ".png", ".webp"],
      rootDir,
    });
    expect(res.matched.map((f) => f.name)).toEqual(["compress-image-2.png", "compress-image-3.webp", "compress-image.jpg"]);
  });

  it("matches all 6 collage images in numeric order for image-collage-maker", () => {
    const res = listTestFilesForTool({
      catalog: "image-tools",
      slug: "image-collage-maker",
      accept: [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".gif"],
      rootDir,
    });
    expect(res.matched.map((f) => f.name)).toEqual([
      "image-collage-maker-1.jpg",
      "image-collage-maker-2.jpg",
      "image-collage-maker-3.jpg",
      "image-collage-maker-4.jpg",
      "image-collage-maker-5.jpg",
      "image-collage-maker-6.jpg",
    ]);
  });

  it("filters compatible files strictly by accepted extensions for jpg-to-png", () => {
    const res = listTestFilesForTool({
      catalog: "image-tools",
      slug: "jpg-to-png",
      accept: [".jpg", ".jpeg"],
      rootDir,
    });
    expect(res.matched.map((f) => f.name)).toEqual(["jpg-to-png.jpg"]);
    expect(res.compatible.length).toBeGreaterThan(0);
    for (const f of res.compatible) {
      expect(f.name.toLowerCase()).toMatch(/\.(jpg|jpeg)$/);
    }
  });

  it("resolves safe paths and rejects traversal or unknown folders", () => {
    expect(resolveSafeTestFilePath("image-tools", "../package.json", rootDir)).toBeNull();
    expect(resolveSafeTestFilePath("image-tools", "image-tools/image-editor.jpg", rootDir)).toBeNull();
    expect(resolveSafeTestFilePath("unknown-folder", "image-editor.jpg", rootDir)).toBeNull();
    const valid = resolveSafeTestFilePath("image-tools", "image-editor.jpg", rootDir);
    expect(valid).toBe(path.resolve(rootDir, "image-tools", "image-editor.jpg"));
  });
});

describe("AdminTestFilesModal integration via FileDropzone", () => {
  beforeEach(() => {
    if (!URL.createObjectURL) URL.createObjectURL = vi.fn(() => "blob:mock");
    if (!URL.revokeObjectURL) URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("opens AdminTestFilesModal on previewMode click for image-editor and loads image-editor.jpg on click", async () => {
    const mockList = {
      available: true,
      folder: "image-tools",
      matched: [
        {
          folder: "image-tools",
          name: "image-editor.jpg",
          size: 55811,
          mime: "image/jpeg",
          previewable: true,
          url: "/api/admin/test-files?folder=image-tools&file=image-editor.jpg",
        },
      ],
      compatible: [
        {
          folder: "image-tools",
          name: "resize-image.jpg",
          size: 1024,
          mime: "image/jpeg",
          previewable: true,
          url: "/api/admin/test-files?folder=image-tools&file=resize-image.jpg",
        },
      ],
      negative: [],
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("slug=image-editor")) {
        return new Response(JSON.stringify(mockList), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { status: 200, headers: { "Content-Type": "image/jpeg" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWorkspace(makeDetail("image-editor", [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".gif"], 1, 20), true);

    const dropBtn = screen.getByRole("button", { name: /Images: choose files or drop here/i });
    fireEvent.click(dropBtn);

    const modal = await screen.findByTestId("admin-test-files-modal");
    expect(modal).toBeInTheDocument();
    expect(await screen.findByTestId("test-file-card-image-editor.jpg")).toBeInTheDocument();
    expect(screen.queryByTestId("test-file-card-resize-image.jpg")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("use-test-file-image-editor.jpg"));
    await waitFor(() => expect(screen.queryByTestId("admin-test-files-modal")).not.toBeInTheDocument());
    expect(await screen.findByTestId("file-queue")).toHaveTextContent("image-editor.jpg");
  });

  it("shows all 6 collage files for image-collage-maker in the modal and loads them with Load all (6)", async () => {
    const matched = [1, 2, 3, 4, 5, 6].map((n) => ({
      folder: "image-tools",
      name: `image-collage-maker-${n}.jpg`,
      size: 100000 + n,
      mime: "image/jpeg",
      previewable: true,
      url: `/api/admin/test-files?folder=image-tools&file=image-collage-maker-${n}.jpg`,
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("slug=image-collage-maker")) {
          return new Response(JSON.stringify({ available: true, folder: "image-tools", matched, compatible: [], negative: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { status: 200, headers: { "Content-Type": "image/jpeg" } });
      }),
    );

    renderWorkspace(makeDetail("image-collage-maker", [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff", ".gif"], 2, 30), true);
    fireEvent.click(screen.getByRole("button", { name: /Images: choose files or drop here/i }));

    const loadAllBtn = await screen.findByTestId("test-load-all");
    expect(loadAllBtn).toHaveTextContent("Load all (6)");
    fireEvent.click(loadAllBtn);

    const queue = await screen.findByTestId("file-queue");
    expect(queue).toHaveTextContent("6 files ready");
    expect(queue).toHaveTextContent("image-collage-maker-1.jpg");
    expect(queue).toHaveTextContent("image-collage-maker-6.jpg");
  });

  it("opens AdminTestFilesModal for non-image catalogs (audio-tools) and Browse from computer falls back to native OS picker", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("catalog=audio-tools")) {
          return new Response(
            JSON.stringify({
              available: true,
              folder: "audio-tools",
              matched: [
                {
                  folder: "audio-tools",
                  name: "audio-format-converter.wav",
                  size: 128044,
                  mime: "audio/wav",
                  previewable: false,
                  url: "/api/admin/test-files?folder=audio-tools&file=audio-format-converter.wav",
                },
              ],
              compatible: [],
              negative: [],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "Content-Type": "audio/wav" } });
      }),
    );
    const inputClickSpy = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});

    renderWorkspace(makeDetail("audio-format-converter", [".mp3", ".wav"], 1, 1, "audio-tools", "SERVER_WORKER"), true);
    fireEvent.click(screen.getByRole("button", { name: /Images: choose a file or drop here/i }));

    expect(await screen.findByTestId("admin-test-files-modal")).toBeInTheDocument();
    expect(await screen.findByTestId("test-file-card-audio-format-converter.wav")).toBeInTheDocument();

    fireEvent.click(await screen.findByTestId("test-browse-pc"));
    expect(inputClickSpy).toHaveBeenCalledTimes(1);
  });

  it("opens native OS file picker directly on public pages (previewMode=false) without opening testing/images modal", () => {
    const inputClickSpy = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    renderWorkspace(makeDetail("image-editor", [".jpg", ".jpeg"], 1, 20), false);

    fireEvent.click(screen.getByRole("button", { name: /Images: choose files or drop here/i }));
    expect(inputClickSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("admin-test-files-modal")).not.toBeInTheDocument();
  });
});

describe("default test files exist for every catalog", () => {
  const rootDir = getTestImagesRoot(process.cwd());
  const cases: Array<[string, string[]]> = [
    ["pdf-tools", [".pdf"]],
    ["image-tools", [".jpg", ".png"]],
    ["video-tools", [".mp4"]],
    ["audio-tools", [".mp3", ".wav"]],
    ["text-tools", [".txt"]],
    ["document-office-tools", [".docx", ".xlsx", ".pptx"]],
    ["file-archive-tools", [".zip"]],
    ["data-csv-tools", [".csv"]],
    ["qr-barcode-tools", [".png"]],
    ["developer-tools", [".json"]],
    ["security-privacy-tools", [".txt"]],
    ["color-tools", [".png", ".jpg"]],
  ];
  it.each(cases)("%s offers at least one default file", (catalog, accept) => {
    const res = listTestFilesForTool({ catalog, slug: "x", accept, rootDir });
    expect(res.available).toBe(true);
    expect(res.matched.length + res.compatible.length).toBeGreaterThan(0);
  });
  it("matches merge-pdf-1.pdf and merge-pdf-2.pdf from testing/images/pdf-tools", () => {
    const res = listTestFilesForTool({ catalog: "pdf-tools", slug: "merge-pdf", accept: [".pdf"], rootDir });
    expect(res.available).toBe(true);
    expect(res.matched.map((f) => f.name)).toEqual(["merge-pdf-1.pdf", "merge-pdf-2.pdf"]);
  });

  it("serves shared sample folders safely", () => {
    expect(resolveSafeTestFilePath("sample-root", "sample.csv", rootDir)).toBeTruthy();
    expect(resolveSafeTestFilePath("sample-data", "../sample.pdf", rootDir)).toBeNull();
  });
});
