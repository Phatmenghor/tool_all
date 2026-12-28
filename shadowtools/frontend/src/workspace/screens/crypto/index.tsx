"use client";

import { AppAlert, AppButton } from "@/components/custom";
import { FileDropzone } from "@/components/tools/file-dropzone";
import { OptionsForm, type OptionValues } from "@/components/tools/options-form";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { OptionField } from "@/features/categories";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { FileBatchLayout, MAX_LOCAL_FILE_MB } from "../../layouts/file-batch";
import { FormResultLayout } from "../../layouts/form-result";
import { exampleOptions } from "../../lib/example-values";
import { mergeDefaults } from "../../lib/options";
import type { LayoutProps } from "../../lib/types";
import { registerToolScreen } from "../../registry";
import fileSamples from "./file-samples.json";

type SampleFile = { name: string; base64: string; type?: string };
type FileSample = { file: SampleFile; additionalFiles?: SampleFile[]; options?: OptionValues };
const samples: Record<string, FileSample[]> = fileSamples;
const primaryLabels: Record<string, readonly [string, string]> = {
  operation: ["Operation", "ប្រតិបត្តិការ"],
  mode: ["Mode", "របៀបដំណើរការ"],
  algorithm: ["Algorithm", "ក្បួនដោះស្រាយ"],
  algorithms: ["Algorithms", "ក្បួនដោះស្រាយ"],
  inputEncoding: ["Input encoding", "ទម្រង់កូដទិន្នន័យបញ្ចូល"],
  keyEncoding: ["Key encoding", "ទម្រង់កូដសោ"],
  outputEncoding: ["Output encoding", "ទម្រង់កូដលទ្ធផល"],
  ciphertextEncoding: ["Ciphertext encoding", "ទម្រង់កូដទិន្នន័យដែលបានអ៊ិនគ្រីប"],
  signatureEncoding: ["Signature encoding", "ទម្រង់កូដហត្ថលេខា"],
  expected: ["Expected value", "តម្លៃដែលរំពឹងទុក"],
  manifest: ["Checksum manifest", "បញ្ជីតម្លៃផ្ទៀងផ្ទាត់ឯកសារ"],
};
const fieldLabels: Record<string, readonly [string, string]> = {
  certificates: ["Certificates (PEM)", "វិញ្ញាបនបត្រ (PEM)"],
  groupBits: ["Group size (bits)", "ទំហំក្រុម (ប៊ីត)"],
  jksPassword: ["JKS password", "ពាក្យសម្ងាត់ JKS"],
  p12Password: ["PKCS#12 password", "ពាក្យសម្ងាត់ PKCS#12"],
  peerPublicKey: ["Peer public key", "សោសាធារណៈរបស់ភាគីម្ខាងទៀត"],
  peerPublicValue: ["Peer public value", "តម្លៃសាធារណៈរបស់ភាគីម្ខាងទៀត"],
  privateKey: ["Private key", "សោឯកជន"],
  privateValue: ["Private value", "តម្លៃឯកជន"],
  publicKeys: ["Public keys", "សោសាធារណៈ"],
};
const encodedInputLabels: Record<string, readonly [string, string]> = {
  "jks-to-pkcs12-converter": ["JKS keystore (Base64 or hex)", "ឃ្លាំងសោ JKS (Base64 ឬ hex)"],
  "pkcs12-to-pem-converter": ["PKCS#12 keystore (Base64 or hex)", "ឃ្លាំងសោ PKCS#12 (Base64 ឬ hex)"],
};
const exactFileCounts: Record<string, number> = {
  "file-checksum-validator": 1,
  "file-integrity-checker": 1,
  "file-hash-comparison": 2,
};
const fileExampleLabels = [
  { en: "Basic example", kh: "ឧទាហរណ៍មូលដ្ឋាន" },
  { en: "Advanced example", kh: "ឧទាហរណ៍កម្រិតខ្ពស់" },
] as const;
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

function FileInput({ detail, shape, session, runner, previewMode }: LayoutProps) {
  const { locale } = useOptionalI18n();
  const rules = shape.files!;
  const fixtures = samples[detail.tool.slug];
  function loadSample(sample: FileSample) {
    const files = [sample.file, ...(sample.additionalFiles ?? [])].map(
      ({ name, base64, type }) => new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name, { type }),
    );
    session.setValues(mergeDefaults(detail.definition.options, { ...detail.presetOptions, ...sample.options }));
    session.setFiles(files);
  }
  return (
    <>
      <div className="flex flex-wrap gap-2" data-testid="examples-row">
        {fileExampleLabels.map((label, index) => {
          const fixture = fixtures?.[index];
          if (!fixture) return null;
          return (
            <AppButton
              key={label.en}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => loadSample(fixture)}
              disabled={runner.running}
              data-testid={index === 0 ? "workspace-try-example" : undefined}
            >
              {locale === "kh" ? label.kh : label.en}
            </AppButton>
          );
        })}
      </div>
      <FileDropzone
        label={rules.label}
        accept={rules.accept}
        max={rules.max}
        files={session.files}
        onChange={session.setFiles}
        disabled={runner.running}
        maxFileMb={MAX_LOCAL_FILE_MB}
        testPicker={
          previewMode ? { categorySlug: detail.tool.categorySlug, toolSlug: detail.tool.slug, toolName: detail.tool.name } : undefined
        }
      />
      {shape.inlineFields.length > 0 && (
        <div className="[container-type:inline-size]">
          <OptionsForm
            fields={shape.inlineFields}
            values={session.values}
            onChange={session.setValues}
            disabled={runner.running}
            hideFieldExamples
          />
        </div>
      )}
    </>
  );
}

function CryptoLayout(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const { detail, shape, session, examples, applyExample } = props;
  const fields = detail.definition.options ?? [];
  const visible = new Set((shape.files ? shape.inlineFields : shape.formFields).map((field) => field.name));
  for (const field of fields) {
    if (field.required || Object.hasOwn(primaryLabels, field.name) || (shape.files && field.type === "textarea")) visible.add(field.name);
  }
  const labelField = (field: OptionField) => {
    const inputLabel = field.name === "input" ? encodedInputLabels[detail.tool.slug] : undefined;
    const labels = inputLabel ?? primaryLabels[field.name] ?? fieldLabels[field.name];
    return labels ? { ...field, label: labels[0], labelKh: labels[1] } : field;
  };
  const visibleFields = fields.filter((field) => visible.has(field.name)).map(labelField);
  const max = exactFileCounts[detail.tool.slug];
  const nextShape = {
    ...shape,
    ...(shape.files ? { inlineFields: visibleFields } : { formFields: visibleFields }),
    files: shape.files && max ? { ...shape.files, max: Math.min(shape.files.max, max) } : shape.files,
    optionFields: shape.optionFields.filter((field) => !visible.has(field.name)).map(labelField),
  };
  const content = shape.files ? (
    <FileBatchLayout {...props} shape={nextShape} />
  ) : (
    <FormResultLayout
      {...props}
      shape={nextShape}
      onSample={props.runner.running ? null : props.onSample}
      applyExample={(index) => {
        const example = examples[index];
        if (!example || props.runner.running) return;
        applyExample(index);
        // The host also stores example text separately. Crypto engines prefer it over the editable form value.
        const values = exampleOptions(fields, detail.presetOptions, example);
        if (example.text && visibleFields.some((field) => values[field.name] === example.text)) {
          session.setText("");
        }
      }}
    />
  );
  if (!compatibilityOnly.has(detail.tool.slug)) return content;
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <AppAlert look="soft">{t("cryptoTools.legacy")}</AppAlert>
      <div className="min-h-0 min-w-0 flex-1">{content}</div>
    </div>
  );
}

for (const slug of CLIENT_CATEGORY_SLUGS["crypto-tools"]) {
  const fileTool = Object.hasOwn(samples, slug);
  registerToolScreen(slug, {
    layout: fileTool ? "file-batch" : "form-result",
    live: false,
    ...(fileTool ? { panels: { input: (props) => <FileInput {...props} /> } } : {}),
    Layout: CryptoLayout,
  });
}
