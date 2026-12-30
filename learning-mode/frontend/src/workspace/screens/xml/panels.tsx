"use client";

/* Workspace layouts, example loaders, Excel workbook picker, ephemeral test-key helper and dynamic result pane for XML Tools. */
import { Check, Copy, Download, KeyRound } from "lucide-react";
import { type ComponentProps, useCallback, useMemo, useState } from "react";
import { AppButton } from "@/components/custom";
import { copyText } from "@/components/shared/common/copy-text";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { saveBlobAs } from "@/lib/download";
import { XLSX_LIMIT } from "@/tools/client/xml/core/xlsx";
import { XML_PROFILE_DOCS } from "@/tools/docs/xml/profiles";
import { advancedXmlSample, xmlSamples, type XmlSample } from "@/tools/docs/xml/samples";
import { EditorOutputLayout } from "../../layouts/editor-output";
import { FileBatchLayout } from "../../layouts/file-batch";
import { FormResultLayout } from "../../layouts/form-result";
import { mergeDefaults } from "../../lib/options";
import type { CodeLanguage, LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";
import { enrichXmlShape } from "./labels";
import { XmlInfoNotice, XmlProfileButton } from "./profile-notice";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const EXCEL_SAMPLE_ROWS = [
  ["sku", "qty"],
  ["A01", "2"],
  ["B02", "3"],
];

function getXmlFixtures(slug: string): XmlSample[] {
  const basic = xmlSamples[slug];
  if (!basic) return [];
  try {
    return [basic, advancedXmlSample(slug, basic)];
  } catch {
    return [basic];
  }
}

function exampleLabels(kh: boolean): [string, string] {
  return kh ? ["ឧទាហរណ៍មូលដ្ឋាន", "ឧទាហរណ៍កម្រិតខ្ពស់"] : ["Basic example", "Advanced example"];
}

function toPem(label: string, buffer: ArrayBuffer): string {
  let binary = "";
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
  const body = btoa(binary).replace(/.{1,64}/g, "$&\n").trimEnd();
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----`;
}

async function generateEphemeralP256(): Promise<{ privateKey: string; publicKey: string } | null> {
  if (typeof crypto === "undefined" || !crypto.subtle) return null;
  try {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const [privateKey, publicKey] = await Promise.all([
      crypto.subtle.exportKey("pkcs8", pair.privateKey).then((buf) => toPem("PRIVATE KEY", buf)),
      crypto.subtle.exportKey("spki", pair.publicKey).then((buf) => toPem("PUBLIC KEY", buf)),
    ]);
    return { privateKey, publicKey };
  } catch {
    return null;
  }
}

async function buildSampleWorkbook(): Promise<File> {
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Orders").addRows(EXCEL_SAMPLE_ROWS);
  const bytes = new Uint8Array(await book.xlsx.writeBuffer());
  return new File([bytes], "sample-orders.xlsx", { type: XLSX_MIME });
}

function applyXmlFixture(props: LayoutProps, fixture: XmlSample, extraOptions?: Record<string, unknown>): void {
  const slug = props.detail.tool.slug;
  const mainField = slug.endsWith("-reference") ? "search" : "source";
  props.session.setText("");
  props.session.setValues(
    mergeDefaults(props.detail.definition.options, {
      ...props.detail.presetOptions,
      [mainField]: fixture.source,
      ...fixture.options,
      ...extraOptions,
    }),
  );
}

/** Top strip above XML editors: upfront info notice, Basic/Advanced examples, profile popover and optional ephemeral test-key helper. */
function XmlEditorNotice(props: LayoutProps) {
  const { detail, runner, session } = props;
  const slug = detail.tool.slug;
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const fixtures = useMemo(() => getXmlFixtures(slug), [slug]);
  const labels = exampleLabels(kh);
  const isSigner = slug === "xml-digital-signature-generator";
  const [generatingKey, setGeneratingKey] = useState(false);
  const [testPublicKey, setTestPublicKey] = useState<string | null>(null);
  const [copiedPublic, setCopiedPublic] = useState(false);
  const [keyUnavailable, setKeyUnavailable] = useState(false);

  const handleGenerateKey = useCallback(async () => {
    setGeneratingKey(true);
    setKeyUnavailable(false);
    try {
      const generated = await generateEphemeralP256();
      if (!generated) {
        setKeyUnavailable(true);
        return;
      }
      session.setValues({
        ...session.values,
        privateKey: generated.privateKey,
        signatureAlgorithm: "ecdsa",
      });
      setTestPublicKey(generated.publicKey);
    } finally {
      setGeneratingKey(false);
    }
  }, [session]);

  const handleFixtureClick = useCallback(
    async (index: number) => {
      const fixture = fixtures[index];
      if (!fixture || runner.running) return;
      if (isSigner && !String(session.values.privateKey ?? "").trim()) {
        setGeneratingKey(true);
        setKeyUnavailable(false);
        try {
          const generated = await generateEphemeralP256();
          if (generated) {
            applyXmlFixture(props, fixture, { privateKey: generated.privateKey, signatureAlgorithm: "ecdsa" });
            setTestPublicKey(generated.publicKey);
            return;
          }
          setKeyUnavailable(true);
          applyXmlFixture(props, fixture, { signatureAlgorithm: "ecdsa" });
          return;
        } finally {
          setGeneratingKey(false);
        }
      }
      applyXmlFixture(
        props,
        fixture,
        isSigner && session.values.privateKey
          ? { privateKey: session.values.privateKey, signatureAlgorithm: session.values.signatureAlgorithm ?? "ecdsa" }
          : undefined,
      );
    },
    [fixtures, isSigner, props, runner.running, session.values.privateKey, session.values.signatureAlgorithm],
  );

  const copyPublicKey = useCallback(async () => {
    if (!testPublicKey) return;
    if (!(await copyText(testPublicKey))) return;
    setCopiedPublic(true);
    window.setTimeout(() => setCopiedPublic(false), 1500);
  }, [testPublicKey]);

  const hasBar = fixtures.length > 0 || isSigner || Boolean(XML_PROFILE_DOCS[slug]);

  return (
    <>
      <XmlInfoNotice slug={slug} />
      {hasBar && (
        <div className="min-w-0 shrink-0 space-y-2 border-b border-border/60 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2" data-testid="examples-row">
            {fixtures.length > 0 && <span className="text-xs text-muted-foreground">{t("studio.examples")}</span>}
            {fixtures.map((_fixture, index) => (
              <AppButton
                key={index}
                type="button"
                variant="outline"
                size="sm"
                className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words text-xs font-medium"
                disabled={runner.running || generatingKey}
                onClick={() => void handleFixtureClick(index)}
              >
                {labels[index] ?? labels[0]}
              </AppButton>
            ))}
            <XmlProfileButton slug={slug} />
            {isSigner && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
                className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words text-xs font-medium"
                disabled={runner.running || generatingKey}
                onClick={() => void handleGenerateKey()}
                data-testid="xml-generate-test-key"
              >
                {kh ? "បង្កើតសោតេស្ត (P-256)" : "Generate test key (P-256)"}
              </AppButton>
            )}
          </div>
          {isSigner && testPublicKey && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs">
              <span className="min-w-0 break-words text-muted-foreground">
                {kh
                  ? "បានបំពេញសោតេស្ត P-256។ ចម្លងសោសាធារណៈសម្រាប់ផ្ទៀងផ្ទាត់៖"
                  : "Test P-256 key loaded. Copy the matching public key to verify:"}
              </span>
              <AppButton
                type="button"
                size="sm"
                variant="ghost"
                leftIcon={copiedPublic ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                onClick={() => void copyPublicKey()}
                data-testid="xml-copy-test-public-key"
              >
                {copiedPublic ? t("workspace.copied") : kh ? "ចម្លងសោសាធារណៈ" : "Copy public key"}
              </AppButton>
            </div>
          )}
          {isSigner && keyUnavailable && (
            <p className="text-xs text-muted-foreground">
              {kh
                ? "WebCrypto មិនអាចប្រើបានក្នុងបរិបទនេះទេ។ សូមបិទភ្ជាប់សោ PKCS#8 PEM ដោយដៃ។"
                : "WebCrypto key generation is unavailable here. Paste a PKCS#8 PEM key manually."}
            </p>
          )}
        </div>
      )}
    </>
  );
}

/** Editor layout for XML tools: enriches field labels/help, exposes both Basic & Advanced examples and keeps notices inline. */
export function XmlEditorLayout(props: LayoutProps) {
  const slug = props.detail.tool.slug;
  const hasFixtures = getXmlFixtures(slug).length > 0;
  return (
    <EditorOutputLayout
      {...props}
      shape={enrichXmlShape(props.shape, slug)}
      onSample={hasFixtures ? null : props.onSample}
      screen={{
        ...props.screen,
        panels: { ...props.screen?.panels, inputNotice: (layoutProps) => <XmlEditorNotice {...layoutProps} /> },
      }}
    />
  );
}

/** Form layout for XML reference tools: enriches search field copy and supplies both localized Basic & Advanced examples. */
export function XmlFormLayout(props: LayoutProps) {
  const { locale } = useOptionalI18n();
  const slug = props.detail.tool.slug;
  const fixtures = useMemo(() => getXmlFixtures(slug), [slug]);
  const labels = useMemo(() => exampleLabels(locale === "kh"), [locale]);
  const examples = useMemo(
    () =>
      fixtures.length > 0
        ? fixtures.map((fixture, index) => ({
            label: labels[index] ?? labels[0],
            text: "",
            options: { search: fixture.source, ...fixture.options },
          }))
        : props.examples,
    [fixtures, labels, props.examples],
  );

  const applyExample = useCallback(
    (index: number) => {
      if (props.runner.running) return;
      const fixture = fixtures[index];
      if (fixture) applyXmlFixture(props, fixture);
      else props.applyExample(index);
    },
    [fixtures, props],
  );

  return (
    <FormResultLayout
      {...props}
      shape={enrichXmlShape(props.shape, slug)}
      examples={examples}
      applyExample={applyExample}
      onSample={examples.length > 0 ? () => applyExample(0) : props.onSample}
    />
  );
}

/** File input panel for Excel to XML with one-click Basic/Advanced sample workbooks and a 2 MiB limit matching the engine. */
function ExcelXmlInputPanel({ detail, shape, session, runner, previewMode }: LayoutProps) {
  const { t, locale } = useOptionalI18n();
  const kh = locale === "kh";
  const [loadingSample, setLoadingSample] = useState(false);
  const rules = shape.files!;
  const { tool } = detail;
  const labels = exampleLabels(kh);

  const loadSample = async (root: string, row: string) => {
    if (runner.running || loadingSample) return;
    setLoadingSample(true);
    try {
      const file = await buildSampleWorkbook();
      session.setFiles([file]);
      session.setValues({ ...session.values, root, row });
    } finally {
      setLoadingSample(false);
    }
  };

  const downloadSample = async () => {
    if (runner.running || loadingSample) return;
    setLoadingSample(true);
    try {
      const file = await buildSampleWorkbook();
      saveBlobAs(file, file.name);
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4 [container-type:inline-size]">
      <div className="flex flex-wrap items-center gap-2" data-testid="examples-row">
        <span className="text-xs text-muted-foreground">{t("studio.examples")}</span>
        <AppButton
          type="button"
          size="sm"
          variant="outline"
          disabled={runner.running || loadingSample}
          onClick={() => void loadSample("rows", "row")}
          className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words text-xs font-medium"
          data-testid="workspace-try-example"
        >
          {labels[0]}
        </AppButton>
        <AppButton
          type="button"
          size="sm"
          variant="outline"
          disabled={runner.running || loadingSample}
          onClick={() => void loadSample("order-records", "order")}
          className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words text-xs font-medium"
        >
          {labels[1]}
        </AppButton>
        <AppButton
          type="button"
          size="sm"
          variant="ghost"
          leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
          disabled={runner.running || loadingSample}
          onClick={() => void downloadSample()}
          className="h-auto min-h-[var(--control-sm)] max-w-full whitespace-normal break-words text-xs font-medium"
        >
          {kh ? "ទាញយកគំរូ (.xlsx)" : "Download sample (.xlsx)"}
        </AppButton>
      </div>
      <FileDropzone
        label={rules.label || t("workspace.selectLocalFile", { accept: rules.accept.join(", ") })}
        accept={rules.accept}
        max={rules.max}
        files={session.files}
        onChange={session.setFiles}
        disabled={runner.running}
        maxFileMb={XLSX_LIMIT / 1024 ** 2}
        testPicker={previewMode ? { categorySlug: tool.categorySlug, toolSlug: tool.slug, toolName: tool.name } : undefined}
      />
      {shape.inlineFields.length > 0 && (
        <OptionsForm
          fields={shape.inlineFields}
          values={session.values}
          onChange={session.setValues}
          disabled={runner.running}
          hideFieldExamples
        />
      )}
    </div>
  );
}

/** File layout for Excel to XML: supplies sample workbooks, enforces the 2 MiB picker limit and renders XML inline in ResultPane. */
export function XmlFileLayout(props: LayoutProps) {
  const slug = props.detail.tool.slug;
  return (
    <FileBatchLayout
      {...props}
      shape={enrichXmlShape(props.shape, slug)}
      screen={{
        ...props.screen,
        panels: {
          ...props.screen?.panels,
          input: (inputProps) => <ExcelXmlInputPanel {...inputProps} />,
          output: (outputProps) => <XmlResultPane {...outputProps} />,
        },
      }}
    />
  );
}

const RESULT_MIME_LANGUAGE = new Map<string, CodeLanguage>([
  ["application/json", "json"],
  ["text/csv", "csv"],
  ["application/sql", "sql"],
  ["text/yaml", "yaml"],
  ["application/yaml", "yaml"],
  ["application/xml", "html"],
  ["text/xml", "html"],
  ["text/html", "html"],
  ["application/toml", "code"],
  ["application/xml-dtd", "code"],
]);

const RESULT_EXT_LANGUAGE = new Map<string, CodeLanguage>([
  ["json", "json"],
  ["csv", "csv"],
  ["sql", "sql"],
  ["yaml", "yaml"],
  ["yml", "yaml"],
  ["xml", "html"],
  ["html", "html"],
  ["xsd", "html"],
  ["xsl", "html"],
  ["xslt", "html"],
  ["wsdl", "html"],
  ["svg", "html"],
  ["ts", "typescript"],
  ["java", "code"],
  ["py", "code"],
  ["cs", "code"],
  ["kt", "code"],
  ["go", "code"],
  ["php", "code"],
  ["toml", "code"],
  ["dtd", "code"],
  ["xpath", "text"],
]);

/** Derives syntax highlighting for XML results from the emitted file MIME type and extension. */
export function resolveXmlOutputLanguage(
  file: { name?: string; mime?: string } | undefined,
  fallback: CodeLanguage,
): CodeLanguage {
  const mime = file?.mime?.split(";")[0]?.trim().toLowerCase() ?? "";
  const byMime = RESULT_MIME_LANGUAGE.get(mime);
  if (byMime) return byMime;
  const rawName = file?.name?.trim().toLowerCase() ?? "";
  const baseName = rawName.split("/").pop() ?? rawName;
  const ext = baseName.includes(".") ? (baseName.split(".").pop() ?? "") : "";
  return RESULT_EXT_LANGUAGE.get(ext) ?? fallback;
}

/** Shared result pane wrapper for XML tools: aligns syntax highlighting with emitted JSON reports and converted files. */
export function XmlResultPane(props: ComponentProps<typeof ResultPane>) {
  const outputLanguage = resolveXmlOutputLanguage(props.runner.output?.file, props.shape.outputLanguage);
  return <ResultPane {...props} shape={{ ...props.shape, outputLanguage }} />;
}
