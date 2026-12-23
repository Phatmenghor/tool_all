/* TipTap extensions that emit ONLY the `rt-*` classes the backend sanitizer allows (never inline colours / sizes). */
import { Mark, Node, mergeAttributes } from "@tiptap/core";

export const RT_GROUPS = {
  color: /^rt-text-/,
  size: /^rt-size-/,
  font: /^rt-font-/,
} as const;
export type RtGroup = keyof typeof RT_GROUPS;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    rtSpan: { setRtClass: (group: RtGroup, cls: string | null) => ReturnType };
    callout: { toggleCallout: (variant: "info" | "tip" | "warn") => ReturnType };
  }
}

/** <span class="rt-text-danger rt-size-lg rt-font-serif"> : one mark holding up to one class per group. */
export const RtSpan = Mark.create({
  name: "rtSpan",
  addAttributes() {
    return {
      class: { default: null, parseHTML: (el) => el.getAttribute("class"), renderHTML: (a) => (a.class ? { class: a.class } : {}) },
    };
  },
  parseHTML() {
    return [{ tag: "span[class]", getAttrs: (el) => (/\brt-(text|size|font)-/.test((el as HTMLElement).className) ? null : false) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },
  addCommands() {
    return {
      setRtClass:
        (group, cls) =>
        ({ editor, commands }) => {
          const current = ((editor.getAttributes("rtSpan").class as string | undefined) ?? "").split(/\s+/).filter(Boolean);
          const next = current.filter((c) => !RT_GROUPS[group].test(c));
          if (cls) next.push(cls);
          return next.length ? commands.setMark("rtSpan", { class: next.join(" ") }) : commands.unsetMark("rtSpan");
        },
    };
  },
});

/** <div class="rt-callout rt-callout-info|tip|warn"> wrapping block content. */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      variant: {
        default: "info",
        parseHTML: (el) => (/rt-callout-tip/.test(el.className) ? "tip" : /rt-callout-warn/.test(el.className) ? "warn" : "info"),
        renderHTML: (a) => ({ class: `rt-callout rt-callout-${a.variant}` }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div.rt-callout" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", HTMLAttributes, 0];
  },
  addCommands() {
    return {
      toggleCallout:
        (variant) =>
        ({ editor, commands }) => {
          if (editor.isActive("callout", { variant })) return commands.lift("callout");
          if (editor.isActive("callout")) return commands.updateAttributes("callout", { variant });
          return commands.wrapIn("callout", { variant });
        },
    };
  },
});
