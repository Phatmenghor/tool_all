"use client";

import type { OptionField } from "@/features/categories";
import { EditorOutputLayout } from "../../layouts/editor-output";
import type { LayoutProps } from "../../lib/types";

const FIELD_LABELS: Record<string, [string, string]> = {
  other: ["SQL to compare", "SQL សម្រាប់ប្រៀបធៀប"],
  sampleDatabase: ["Sample database", "មូលដ្ឋានទិន្នន័យគំរូ"],
  exerciseId: ["Exercise", "លំហាត់"],
  finalAction: ["Transaction outcome", "លទ្ធផល transaction"],
  ignoreRowOrder: ["Ignore row order", "មិនគិតលំដាប់ជួរដេក"],
  sourceDialect: ["Source dialect", "ប្រភេទ SQL ដើម"],
  targetDialect: ["Target dialect", "ប្រភេទ SQL គោលដៅ"],
};

const CHOICE_LABELS: Record<string, [string, string]> = {
  shop: ["Shop", "ហាង"],
  hr: ["Human resources", "ធនធានមនុស្ស"],
  empty: ["Empty database", "មូលដ្ឋានទិន្នន័យទទេ"],
  "shop-top-customers": ["Paid spend per customer", "ចំណាយដែលបានបង់តាមអតិថិជន"],
  "shop-no-orders": ["Customers without orders", "អតិថិជនដែលគ្មានការបញ្ជាទិញ"],
  "hr-dept-avg": ["Average salary by department", "ប្រាក់ខែមធ្យមតាមផ្នែក"],
};

const INPUT_LABELS: Record<string, [string, string]> = {
  "dbml-to-sql": ["DBML schema", "គ្រោងការណ៍ DBML"],
  "prisma-schema-to-sql": ["Prisma schema", "គ្រោងការណ៍ Prisma"],
  "sql-query-result-viewer": ["Query results", "លទ្ធផលសំណួរ"],
  "sql-query-result-comparison": ["Baseline results", "លទ្ធផលសំណួរដើម"],
};

function labelField(field: OptionField, slug: string): OptionField {
  let labels = FIELD_LABELS[field.name];
  if (field.name === "source") labels = INPUT_LABELS[slug];
  if (field.name === "other" && slug === "sql-query-result-comparison") {
    labels = ["Candidate results", "លទ្ធផលសំណួរថ្មី"];
  }
  if (!labels) return field;
  return {
    ...field,
    label: labels[0],
    labelKh: labels[1],
    options: field.options?.map((choice) => {
      const localized = CHOICE_LABELS[choice.value];
      return localized ? { ...choice, label: localized[0], labelKh: localized[1] } : choice;
    }),
  };
}

export function SqlEditorLayout(props: LayoutProps) {
  const { shape, detail } = props;
  const slug = detail.tool.slug;
  return (
    <EditorOutputLayout
      {...props}
      shape={{
        ...shape,
        inputs: shape.inputs.map((input) => (input.kind === "field" ? { ...input, field: labelField(input.field, slug) } : input)),
        inlineFields: shape.inlineFields.map((field) => labelField(field, slug)),
      }}
    />
  );
}
