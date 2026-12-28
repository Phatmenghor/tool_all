/* A03 known-answer helpers. A string expectation is one whole output line; {has}/{no} are substrings. */
import { expect } from "vitest";
import { DOCKER_ENGINES } from "..";
import { TextOut } from "../../shared/report";

export type Want = string | { has: string } | { no: string };
export type Row = [slug: string, options: Record<string, unknown>, input: string, want: Want[]];

export async function output(slug: string, options: Record<string, unknown>, text = ""): Promise<string> {
  const r = await DOCKER_ENGINES[slug]({ options, text });
  return r instanceof TextOut ? r.text : JSON.stringify(r);
}

export async function check([slug, options, input, want]: Row): Promise<void> {
  const got = await output(slug, options, input);
  const lines = got.split("\n").map((l) => l.trim());
  expect(want.length).toBeGreaterThan(0);
  const missing = want.filter((w) =>
    typeof w === "string" ? !lines.includes(w) : "has" in w ? !got.includes(w.has) : got.includes(w.no),
  );
  const code = lines.filter((l) => l && !l.startsWith("#") && !l.startsWith("echo")).join("\n");
  expect(missing, `OUTPUT:\n${code}`).toEqual([]);
}
