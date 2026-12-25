/* Option values to apply when a one-click example is chosen. */
import type { OptionField } from "@/features/categories";

interface ExampleLike {
  text: string;
  options?: Record<string, unknown>;
}

/** Tools that declare their main input as a form field named "input" read it from the form, so the example text goes there too. */
export function exampleOptions(
  fields: readonly Pick<OptionField, "name">[],
  preset: Record<string, unknown> | null | undefined,
  ex: ExampleLike,
): Record<string, unknown> {
  const fillInput = ex.text !== "" && ex.options?.input === undefined && fields.some((f) => f.name === "input");
  return { ...(preset ?? {}), ...(fillInput ? { input: ex.text } : {}), ...(ex.options ?? {}) };
}
