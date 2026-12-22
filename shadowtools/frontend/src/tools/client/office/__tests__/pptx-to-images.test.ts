/* PowerPoint to Images: input checks that run before any slide is drawn (drawing itself needs a real browser). */
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { ClientToolError } from "../../shared/report";
import { PPTX_HANDLERS } from "../pptx";

const run = PPTX_HANDLERS["powerpoint-to-images"];

async function zipFile(name: string, members: Record<string, string>): Promise<File> {
  const zip = new JSZip();
  for (const [n, body] of Object.entries(members)) zip.file(n, body);
  return new File([await zip.generateAsync({ type: "blob" })], name);
}

async function codeOf(p: unknown): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ClientToolError) return e.code;
    throw e;
  }
  return "no error";
}

describe("powerpoint-to-images (client side)", () => {
  it("needs exactly one file", async () => {
    expect(await codeOf(run({}, []))).toBe("WRONG_FILE_COUNT");
    const f = new File(["x"], "a.pptx");
    expect(await codeOf(run({}, [f, f]))).toBe("WRONG_FILE_COUNT");
  });

  it("accepts only .pptx", async () => {
    expect(await codeOf(run({}, [new File(["x"], "slides.pdf")]))).toBe("UNSUPPORTED_TYPE");
  });

  it("rejects an empty file", async () => {
    expect(await codeOf(run({}, [new File([], "a.pptx")]))).toBe("EMPTY_FILE");
  });

  it("rejects a file that is not a zip", async () => {
    expect(await codeOf(run({}, [new File(["not a presentation"], "a.pptx")]))).toBe("INVALID_OFFICE");
  });

  it("rejects macro-enabled content", async () => {
    const f = await zipFile("a.pptx", { "[Content_Types].xml": "<x/>", "ppt/presentation.xml": "<x/>", "ppt/vbaProject.bin": "x" });
    expect(await codeOf(run({}, [f]))).toBe("MACROS_NOT_ALLOWED");
  });

  it("rejects options outside their range", async () => {
    const f = await zipFile("a.pptx", { "[Content_Types].xml": "<x/>", "ppt/presentation.xml": "<x/>" });
    expect(await codeOf(run({ dpi: 10 }, [f]))).toBe("INVALID_NUMBER");
    expect(await codeOf(run({ dpi: 999 }, [f]))).toBe("INVALID_NUMBER");
    expect(await codeOf(run({ firstSlide: 0 }, [f]))).toBe("INVALID_NUMBER");
    expect(await codeOf(run({ format: "gif" }, [f]))).toBe("VALIDATION_ERROR");
  });
});
