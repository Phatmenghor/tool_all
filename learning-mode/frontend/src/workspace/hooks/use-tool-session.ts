"use client";

/* The visitor's working state for one tool: text, options and files. Starts from defaults, then (in this order) a share link, a result sent from another tool, or the options remembered on this device. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OptionValues } from "@/components/tools/options-form";
import type { ToolDetail } from "@/features/categories";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { changedFields, mergeDefaults, rememberable } from "../lib/options";
import { canShareInputs, isSensitiveTool } from "../lib/sensitive";
import { SHARE_PARAM, decodeShare, encodeShare } from "../lib/share";
import { handoffTarget, takeHandoff } from "../lib/send-to";
import type { ToolSession, ToolShape } from "../lib/types";
import { useWorkspaceStorage } from "../state/hooks";
import { workspaceActions, type OptionPrimitive, type WorkspaceState } from "../state/workspace-slice";

type Root = { workspace: WorkspaceState };

export interface SessionExtras {
  /** Link for the current state; `inputsDropped` is true when inputs were too long to include. */
  buildShare: () => { url: string; inputsDropped: boolean } | null;
  /** The text inputs the tool has, by input id. */
  inputText: (id: string) => string;
  setInputText: (id: string, v: string) => void;
}

/** Holds the input, files and option values of one tool session. */
export function useToolSession(detail: ToolDetail, shape: ToolShape, previewMode: boolean): ToolSession & SessionExtras {
  const { tool, definition, presetOptions } = detail;
  const slug = tool.slug;
  const fields = useMemo(() => definition.options ?? [], [definition.options]);
  const dispatch = useAppDispatch();
  const { hydrated } = useWorkspaceStorage();
  const remember = useAppSelector((s) => (s as unknown as Root).workspace.remember);
  const saved = useAppSelector((s) => (s as unknown as Root).workspace.options[slug]);
  const sensitive = isSensitiveTool(slug, tool.categorySlug, tool.subcategorySlug);

  const [text, setText] = useState("");
  const [values, setValues] = useState<OptionValues>(() => mergeDefaults(fields, presetOptions));
  const [files, setFiles] = useState<File[]>([]);

  // A different tool must never inherit the previous tool's state.
  const appliedFor = useRef<string | null>(null);
  useEffect(() => {
    appliedFor.current = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional reset/sync when the inputs change (deriving it would change timing)
    setText("");
    setFiles([]);
    setValues(mergeDefaults(fields, presetOptions));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a different tool (slug) resets the session; field changes of the same tool must not
  }, [slug]);

  // Apply saved / shared / handed-over state once per tool, after the stored preferences have loaded.
  useEffect(() => {
    if (!hydrated || appliedFor.current === slug || previewMode) return;
    appliedFor.current = slug;
    const base = mergeDefaults(fields, presetOptions);
    const inputIds = shape.inputs.map((i) => i.id);
    let next: OptionValues = base;
    let nextText: string | null = null;
    const param = new URLSearchParams(window.location.search).get(SHARE_PARAM);
    const shared = param ? decodeShare(param, fields, inputIds) : null;
    if (shared && (Object.keys(shared.values).length || Object.keys(shared.inputs).length)) {
      next = { ...base, ...shared.values };
      for (const spec of shape.inputs) {
        const v = shared.inputs[spec.id];
        if (v === undefined) continue;
        if (spec.kind === "text") nextText = v;
        else next = { ...next, [spec.field.name]: v };
      }
    } else if (!sensitive && remember && saved) {
      for (const f of fields) {
        const v = saved[f.name];
        if (v !== undefined && f.type !== "textarea") next = { ...next, [f.name]: v };
      }
    }
    const handoff = takeHandoff(slug);
    if (handoff !== null) {
      const target = handoffTarget(shape.inputs);
      const spec = shape.inputs.find((i) => i.id === target);
      if (spec?.kind === "text") nextText = handoff;
      else if (spec?.kind === "field") next = { ...next, [spec.field.name]: handoff };
    }
    setValues(next);
    if (nextText !== null) setText(nextText);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- options are loaded once per tool after storage hydration; later edits must not be overwritten
  }, [hydrated, slug]);

  // Remember the options (never inputs or secrets).
  useEffect(() => {
    if (!hydrated || previewMode || sensitive || !remember || appliedFor.current !== slug) return;
    const timer = window.setTimeout(() => {
      dispatch(workspaceActions.saveOptions({ slug, values: rememberable(fields, values) as Record<string, OptionPrimitive> }));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [dispatch, fields, hydrated, previewMode, remember, sensitive, slug, values]);

  const setValue = useCallback(
    (name: string, v: string | number | boolean | undefined) => setValues((prev) => ({ ...prev, [name]: v })),
    [],
  );

  const resetOptions = useCallback(() => {
    // Inputs (textarea options) stay; only the settings go back to their defaults.
    const base = mergeDefaults(fields, presetOptions);
    setValues((prev) => {
      const next = { ...base };
      for (const f of fields) if (f.type === "textarea") next[f.name] = prev[f.name];
      return next;
    });
    dispatch(workspaceActions.clearOptions(slug));
  }, [dispatch, fields, presetOptions, slug]);

  const [resetCount, setResetCount] = useState(0);
  const resetAll = useCallback(() => {
    setResetCount((n) => n + 1);
    setText("");
    setFiles([]);
    setValues(mergeDefaults(fields, presetOptions));
  }, [fields, presetOptions]);

  const settingFields = shape.layout === "form-result" ? shape.optionFields : shape.optionFields;
  const changedCount = useMemo(() => changedFields(settingFields, values).length, [settingFields, values]);

  const inputText = useCallback(
    (id: string) => {
      if (id === "text") return text;
      const name = id.replace(/^field:/, "");
      return String(values[name] ?? "");
    },
    [text, values],
  );
  const setInputText = useCallback(
    (id: string, v: string) => {
      if (id === "text") setText(v);
      else setValue(id.replace(/^field:/, ""), v);
    },
    [setValue],
  );

  const buildShare = useCallback(() => {
    if (typeof window === "undefined") return null;
    const inputs: Record<string, string> = {};
    for (const spec of shape.inputs) inputs[spec.id] = inputText(spec.id);
    const { param, inputsDropped } = encodeShare(fields, values, inputs, {
      allowInputs: canShareInputs(slug, sensitive, Boolean(shape.files)),
    });
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    if (param) url.searchParams.set(SHARE_PARAM, param);
    return { url: url.toString(), inputsDropped };
  }, [fields, inputText, sensitive, shape.files, shape.inputs, slug, values]);

  return {
    text,
    setText,
    values,
    setValues,
    setValue,
    files,
    setFiles,
    resetAll,
    resetCount,
    resetOptions,
    changedCount,
    buildShare,
    inputText,
    setInputText,
  };
}
