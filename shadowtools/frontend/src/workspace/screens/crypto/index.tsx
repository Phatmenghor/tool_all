"use client";

import { AppAlert, AppButton } from "@/components/custom";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm, type OptionValues } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { FileBatchLayout, MAX_LOCAL_FILE_MB } from "../../layouts/file-batch";
import { FormResultLayout } from "../../layouts/form-result";
import type { LayoutProps } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import fileSamples from "./file-samples.json";

type SampleFile = { name: string; base64: string; type?: string };
type FileSample = { file?: SampleFile; additionalFiles?: SampleFile[]; options?: OptionValues };
const samples: Record<string, FileSample> = fileSamples;
const compatibilityOnly = new Set([
  "md2-hash-generator",
  "md4-hash-generator",
  "md5-hash-generator",
  "sha-1-hash-generator",
  "ripemd-160-hash-generator",
  "whirlpool-hash-generator",
  "tiger-hash-generator",
  "hmac-md5-generator",
  "hmac-sha1-generator",
  "file-md5-calculator",
  "file-sha-1-calculator",
  "aes-cbc-encryption-decryption",
  "aes-ctr-encryption-decryption",
  "aes-ecb-encryption-decryption",
  "des-encryption-decryption",
  "triple-des-encryption-decryption",
  "blowfish-encryption-decryption",
  "twofish-encryption-decryption",
  "camellia-encryption-decryption",
  "serpent-encryption-decryption",
  "sm4-encryption-decryption",
  "rc4-encryption-decryption",
  "rsa-pkcs1-v15-encryption-decryption",
  "elgamal-encryption-decryption",
  "dsa-signature-generator",
  "dsa-signature-validator",
  "jks-keystore-viewer",
  "jks-keystore-generator",
  "jks-to-pkcs12-converter",
  "pkcs12-to-jks-converter",
]);

function FileInput({ detail, shape, session, runner }: LayoutProps) {
  const { t } = useOptionalI18n();
  const rules = shape.files!;
  const sample = samples[detail.tool.slug];
  function loadSample() {
    if (!sample.file) return;
    session.setValues({ ...session.values, ...sample.options });
    session.setFiles(
      [sample.file, ...(sample.additionalFiles ?? [])].map(
        ({ name, base64, type }) => new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name, { type }),
      ),
    );
  }
  return (
    <>
      {sample?.file && (
        <AppButton onClick={loadSample} disabled={runner.running} data-testid="workspace-try-example">
          {t("studio.trySample")}
        </AppButton>
      )}
      <FileDropzone
        label={rules.label}
        accept={rules.accept}
        max={rules.max}
        files={session.files}
        onChange={session.setFiles}
        disabled={runner.running}
        maxFileMb={MAX_LOCAL_FILE_MB}
      />
      <OptionsForm
        fields={shape.inlineFields}
        values={session.values}
        onChange={session.setValues}
        disabled={runner.running}
        hideFieldExamples
      />
    </>
  );
}

function CompatibilityLayout(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const Layout = props.shape.files ? FileBatchLayout : FormResultLayout;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <AppAlert look="soft">{t("cryptoTools.legacy")}</AppAlert>
      <div className="min-h-0 flex-1">
        <Layout {...props} />
      </div>
    </div>
  );
}

for (const slug of CLIENT_CATEGORY_SLUGS["crypto-tools"]) {
  const fileTool = Object.hasOwn(samples, slug);
  registerToolScreen(slug, {
    layout: fileTool ? "file-batch" : "form-result",
    live: false,
    ...(fileTool ? { panels: { input: (props) => <FileInput {...props} /> } } : {}),
    ...(compatibilityOnly.has(slug) ? { Layout: (props) => <CompatibilityLayout {...props} /> } : {}),
  });
}
