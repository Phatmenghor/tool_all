/* Option values to apply when a one-click example is chosen. */

interface ExampleLike {
  text: string;
  options?: Record<string, unknown>;
}

/** Tools that declare their main input as a form field named "input" or "source" read it from the form, so the example text
 * goes there too. */
export function exampleOptions(
  fields: readonly { name: string; type?: string }[],
  preset: Record<string, unknown> | null | undefined,
  ex: ExampleLike,
): Record<string, unknown> {
  const main = Object.fromEntries(
    ["input", "source"]
      .filter(
        (name) =>
          ex.text !== "" &&
          ex.options?.[name] === undefined &&
          fields.some((f) => f.name === name && (name === "input" || f.type === "textarea")),
      )
      .map((name) => [name, ex.text]),
  );
  return { ...(preset ?? {}), ...main, ...(ex.options ?? {}) };
}
