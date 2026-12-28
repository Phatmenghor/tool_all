import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const slug = "password-entropy-crack-time-calculator";

kat("security-privacy-tools", slug, "Hand-computed 26^6 keyspace, half-space times and code-point length", async () => {
  const six = await run("security-privacy-tools", slug, { password: "abcdef" });
  // 6*log2(26) = 28.20; 26^6 = 308915776; half of it = 154457888 guesses
  expect(six).toMatchObject({ length: 6, characterPool: 26, entropyBits: 28.2, strength: "weak" });
  const times = six.crackTimes.map((row: Record<string, string>) => row["average time to guess"]);
  // 154457888/1000 s = 1.79 days, /10000 s = 4.29 hours, /1e10 s < 1 s
  expect(times[1]).toBe("1.8 days");
  expect(times[2]).toBe("4.3 hours");
  expect(times[3]).toBe("less than a second");
  // two letters and one emoji are three characters, not four UTF-16 units
  expect(await run("security-privacy-tools", slug, { password: "ab\u{1F600}" })).toMatchObject({ length: 3, characterPool: 27 });
});
