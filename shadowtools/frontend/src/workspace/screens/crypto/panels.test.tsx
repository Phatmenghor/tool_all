import { createHash } from "node:crypto";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import catalog from "@/tools/docs/crypto/catalog.json";
import { ASYM_TOOLS } from "@/tools/client/crypto/tools/asymmetric";
import { HASH_TOOLS } from "@/tools/client/crypto/tools/hash";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { inferShape } from "../../lib/infer";
import { exampleOptions } from "../../lib/example-values";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import fileSamples from "./file-samples.json";
import "./index";

const rendered = vi.hoisted(() => ({ form: vi.fn(), file: vi.fn() }));
vi.mock("@/context/i18n-provider", () => ({ useOptionalI18n: () => ({ t: (key: string) => key, locale: "kh" }) }));
vi.mock("@/components/tools/file-dropzone", () => ({ FileDropzone: () => null }));
vi.mock("../../layouts/file-batch", () => ({
  MAX_LOCAL_FILE_MB: 200,
  FileBatchLayout: (props: LayoutProps) => {
    rendered.file(props.shape);
    return props.screen?.panels?.input?.(props);
  },
}));
vi.mock("../../layouts/form-result", () => ({
  FormResultLayout: (props: LayoutProps) => {
    rendered.form(props.shape);
    return <button onClick={() => props.applyExample(0)}>Apply example</button>;
  },
}));

function propsFor(slug: string): LayoutProps {
  const entry = catalog.find((item) => item.slug === slug)!;
  const detail = {
    tool: { slug, categorySlug: "crypto-tools", name: entry.name },
    definition: {
      files: entry.files ?? null,
      options: entry.options.map((field) => ({
        ...field,
        label: field.name,
        options:
          "options" in field
            ? field.options?.map((choice: { value: string }) => ({ value: choice.value, label: choice.value }))
            : undefined,
      })),
    },
  } as unknown as LayoutProps["detail"];
  const toolScreen = getToolScreen(slug)!;
  return {
    detail,
    shape: inferShape(detail, { hideTextInput: true }, toolScreen),
    session: {
      setText: vi.fn(),
      setFiles: vi.fn(),
      setValues: vi.fn(),
      values: { outputEncoding: "base64url", password: "old value" },
      files: [],
    },
    runner: { running: false },
    screen: toolScreen,
    examples: [],
    applyExample: vi.fn(),
  } as unknown as LayoutProps;
}

describe("Crypto workspace", () => {
  it("names both keystore passwords and identifies the input encodings", () => {
    const props = propsFor("jks-to-pkcs12-converter");
    const Layout = props.screen!.Layout!;
    render(<Layout {...props} />);

    expect(rendered.form.mock.lastCall?.[0].formFields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "input", label: "JKS keystore (Base64 or hex)", labelKh: "ឃ្លាំងសោ JKS (Base64 ឬ hex)" }),
        expect.objectContaining({ name: "jksPassword", label: "JKS password", labelKh: "ពាក្យសម្ងាត់ JKS" }),
        expect.objectContaining({ name: "p12Password", label: "PKCS#12 password", labelKh: "ពាក្យសម្ងាត់ PKCS#12" }),
      ]),
    );
  });

  it("registers the crypto catalog with file examples only for file tools", () => {
    for (const slug of CLIENT_CATEGORY_SLUGS["crypto-tools"]) {
      const props = propsFor(slug);
      expect(props.screen?.Layout, slug).toBeDefined();
      expect(props.shape.layout, slug).toBe(props.shape.files ? "file-batch" : "form-result");
      expect(props.shape.live, slug).toBe(false);
      if (props.shape.files) {
        const variants = fileSamples[slug as keyof typeof fileSamples];
        expect(variants, slug).toHaveLength(2);
        expect(variants[0], slug).not.toEqual(variants[1]);
        const { accept, min, max } = props.shape.files;
        for (const variant of variants) {
          const files = [variant.file, ...("additionalFiles" in variant ? (variant.additionalFiles ?? []) : [])];
          expect(files.length, slug).toBeGreaterThanOrEqual(min);
          expect(files.length, slug).toBeLessThanOrEqual(max);
          for (const file of files) {
            expect(
              accept.some(
                (type) => type === "*/*" || file.type === type || (type.endsWith("/*") && file.type.startsWith(type.slice(0, -1))),
              ),
              file.name,
            ).toBe(true);
          }
        }
      }
    }
  });

  it("runs edited hash input after a form example and keeps encoding controls in view", async () => {
    const props = propsFor("sha-256-hash-generator");
    const example = { label: "Basic", text: "sample" };
    props.examples = [example];
    let text = "";
    let options: Record<string, unknown> = {};
    props.applyExample = () => {
      text = example.text;
      options = exampleOptions(props.detail.definition.options ?? [], undefined, example);
    };
    props.session.setText = (value) => {
      text = value;
    };
    const Layout = props.screen!.Layout!;
    render(<Layout {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Apply example" }));

    options.input = "abc";
    const result = await HASH_TOOLS["sha-256-hash-generator"].run({ text, options });
    expect(result).toMatchObject({ digest: createHash("sha256").update("abc").digest("hex") });
    const shape = rendered.form.mock.lastCall?.[0] as LayoutProps["shape"];
    expect(shape.formFields.map((field) => field.name)).toContain("inputEncoding");
  });

  it("loads both localized file examples, replacing earlier settings and files", async () => {
    const props = propsFor("file-sha-256-calculator");
    const Layout = props.screen!.Layout!;
    const { rerender } = render(<Layout {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "ឧទាហរណ៍កម្រិតខ្ពស់" }));
    expect(props.session.setValues).toHaveBeenLastCalledWith({ outputEncoding: "HEX" });
    fireEvent.click(screen.getByRole("button", { name: "ឧទាហរណ៍មូលដ្ឋាន" }));
    expect(props.session.setValues).toHaveBeenLastCalledWith({ outputEncoding: "hex" });
    const [[advanced], [basic]] = vi.mocked(props.session.setFiles).mock.calls;
    expect(advanced).not.toBe(basic);
    expect(basic.map((file) => file.name)).toEqual(["example.txt"]);
    const result = await HASH_TOOLS["file-sha-256-calculator"].run({ text: "", options: {}, files: basic });
    expect(result).toMatchObject({
      files: [{ name: "example.txt", digest: createHash("sha256").update("Hello, crypto!\n").digest("hex") }],
    });
    rerender(<Layout {...props} runner={{ ...props.runner, running: true }} />);
    expect(screen.getByRole("button", { name: "ឧទាហរណ៍មូលដ្ឋាន" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "ឧទាហរណ៍កម្រិតខ្ពស់" })).toBeDisabled();
  });

  it("keeps the manifest visible and limits file selection to what each validator uses", () => {
    for (const [slug, max] of [
      ["file-hash-comparison", 2],
      ["file-checksum-validator", 1],
      ["file-integrity-checker", 1],
    ] as const) {
      const props = propsFor(slug);
      const Layout = props.screen!.Layout!;
      const view = render(<Layout {...props} />);
      expect(rendered.file.mock.lastCall?.[0].files.max).toBe(max);
      view.unmount();
    }
    const props = propsFor("checksum-manifest-validator");
    const Layout = props.screen!.Layout!;
    render(<Layout {...props} />);
    const shape = rendered.file.mock.lastCall?.[0] as LayoutProps["shape"];
    expect(shape.inlineFields.map((field) => field.name)).toEqual(["algorithm", "manifest"]);
    expect(shape.optionFields).toEqual([]);
  });

  it.each([
    ["file-checksum-validator", HASH_TOOLS, { valid: true, computed: createHash("sha256").update("A second file.\n").digest("hex") }],
    ["file-integrity-checker", HASH_TOOLS, { intact: true }],
    ["file-hash-comparison", HASH_TOOLS, { identical: false, fileB: "second.txt" }],
    ["checksum-manifest-validator", HASH_TOOLS, { allOk: true, results: { "second.txt": "OK" } }],
    ["file-signature-validator", ASYM_TOOLS, { valid: true }],
  ] as const)("checks the advanced %s fixture against its expected result", async (slug, tools, expected) => {
    const props = propsFor(slug);
    const Layout = props.screen!.Layout!;
    render(<Layout {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "ឧទាហរណ៍កម្រិតខ្ពស់" }));
    const [files] = vi.mocked(props.session.setFiles).mock.lastCall!;
    const [options] = vi.mocked(props.session.setValues).mock.lastCall!;
    expect(await tools[slug].run({ text: "", options, files })).toMatchObject(expected);
  });
});
