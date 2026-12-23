"use client";

/* Scientific calculator input: the expression box (typing works as usual) plus a keypad that inserts at the cursor. */
import { Delete } from "lucide-react";
import { useRef } from "react";
import { AppInput, AppSelect } from "@/components/custom";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { LayoutProps } from "../../lib/types";
import { useMsg } from "./messages";

interface Key {
  label: string;
  insert: string;
  kind?: "fn" | "op" | "num";
  aria?: string;
}

const KEYS: Key[][] = [
  [
    { label: "sin", insert: "sin(", kind: "fn" },
    { label: "cos", insert: "cos(", kind: "fn" },
    { label: "tan", insert: "tan(", kind: "fn" },
    { label: "ln", insert: "ln(", kind: "fn" },
    { label: "log", insert: "log10(", kind: "fn" },
  ],
  [
    { label: "√", insert: "sqrt(", kind: "fn", aria: "sqrt" },
    { label: "x²", insert: "^2", kind: "fn", aria: "square" },
    { label: "xʸ", insert: "^", kind: "fn", aria: "power" },
    { label: "n!", insert: "fact(", kind: "fn", aria: "factorial" },
    { label: "|x|", insert: "abs(", kind: "fn", aria: "abs" },
  ],
  [
    { label: "(", insert: "(", kind: "op" },
    { label: ")", insert: ")", kind: "op" },
    { label: "π", insert: "pi", kind: "fn", aria: "pi" },
    { label: "e", insert: "e", kind: "fn" },
    { label: "%", insert: "%", kind: "op" },
  ],
  [
    { label: "7", insert: "7" },
    { label: "8", insert: "8" },
    { label: "9", insert: "9" },
    { label: "÷", insert: "/", kind: "op", aria: "divide" },
    { label: "×", insert: "*", kind: "op", aria: "multiply" },
  ],
  [
    { label: "4", insert: "4" },
    { label: "5", insert: "5" },
    { label: "6", insert: "6" },
    { label: "−", insert: "-", kind: "op", aria: "minus" },
    { label: "+", insert: "+", kind: "op", aria: "plus" },
  ],
  [
    { label: "1", insert: "1" },
    { label: "2", insert: "2" },
    { label: "3", insert: "3" },
    { label: ".", insert: "." },
    { label: "0", insert: "0" },
  ],
];

export function ScientificInput(props: LayoutProps) {
  const { session, detail } = props;
  const { m, locale } = useMsg();
  const kh = locale === "kh";
  const ref = useRef<HTMLInputElement>(null);
  const fields = detail.definition.options ?? [];
  const expr = fields.find((f) => f.name === "expression");
  const angle = fields.find((f) => f.name === "angle");
  const value = String(session.values.expression ?? "");

  const edit = (next: string, caret: number) => {
    // An empty box would fall back to the tool's sample calculation, so keep a blank instead.
    session.setValue("expression", next.trim() === "" ? " " : next);
    requestAnimationFrame(() => {
      const el = ref.current;
      if (el) {
        el.focus();
        el.setSelectionRange(caret, caret);
      }
    });
  };
  const insert = (text: string) => {
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    edit(value.slice(0, start) + text + value.slice(end), start + text.length);
  };
  const backspace = () => {
    const el = ref.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    if (start !== end) return edit(value.slice(0, start) + value.slice(end), start);
    if (start === 0) return;
    edit(value.slice(0, start - 1) + value.slice(start), start - 1);
  };

  return (
    <div className="space-y-3" data-testid="scientific-input">
      <div className="space-y-1.5">
        <Label htmlFor="sci-expression" className="block text-xs font-medium text-foreground/80">
          {(kh && expr?.labelKh?.trim()) || expr?.label} <span className="text-destructive">*</span>
        </Label>
        <AppInput
          id="sci-expression"
          ref={ref}
          value={value}
          onChange={(e) => session.setValue("expression", e.target.value.trim() === "" ? " " : e.target.value)}
          placeholder={expr?.placeholder ?? "(12 + 8) * 3 / 4"}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          inputMode="text"
          className="h-14 font-mono text-xl"
          data-testid="sci-expression"
        />
        <p className="text-xs text-muted-foreground">{m("u.sciHint")}</p>
      </div>
      {angle && (
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="sci-angle" className="block text-xs font-medium text-foreground/80">
            {(kh && angle.labelKh?.trim()) || angle.label}
          </Label>
          <AppSelect
            id="sci-angle"
            value={String(session.values.angle ?? angle.default ?? "deg")}
            onValueChange={(v) => session.setValue("angle", v)}
            options={(angle.options ?? []).map((o) => ({ value: o.value, label: (kh && o.labelKh?.trim()) || o.label }))}
            className="w-full max-w-none"
          />
        </div>
      )}
      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={m("u.keypad")} data-testid="keypad">
        {KEYS.flat().map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => insert(k.insert)}
            aria-label={k.aria ? `${k.label} (${k.aria})` : undefined}
            data-testid={`key-${k.aria ?? k.label}`}
            className={cn(
              "h-11 rounded-lg border text-base font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/50 motion-reduce:transition-none",
              k.kind === "fn"
                ? "border-primary/25 bg-primary/10 text-primary hover:bg-primary/20"
                : k.kind === "op"
                  ? "border-border bg-muted/50 hover:bg-muted"
                  : "border-border bg-card hover:bg-muted",
            )}
          >
            {k.label}
          </button>
        ))}
        <button
          type="button"
          onClick={backspace}
          aria-label={m("u.backspace")}
          data-testid="key-backspace"
          className="col-span-2 flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-muted/50 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary/50"
        >
          <Delete className="h-4 w-4" aria-hidden="true" />
          {m("u.backspace")}
        </button>
        <button
          type="button"
          onClick={() => edit("", 0)}
          data-testid="key-clear"
          className="col-span-3 h-11 rounded-lg border border-destructive/30 bg-destructive/10 text-sm font-medium text-destructive outline-none hover:bg-destructive/20 focus-visible:ring-2 focus-visible:ring-destructive/40"
        >
          {m("u.clearAll")}
        </button>
      </div>
    </div>
  );
}
