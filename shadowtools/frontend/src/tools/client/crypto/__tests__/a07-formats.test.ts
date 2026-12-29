import { File as NodeFile } from "node:buffer";
import jsQR from "jsqr";
import { expect } from "vitest";
import { kat, run } from "../../dev/__tests__/w4-harness";

const category = "crypto-tools";

kat(category, "encrypted-file-format-inspector", "ZIP local-header flag and hand-calculated entropy", async () => {
  // Local file header with bit zero of the general-purpose flag set.
  const fixture = Buffer.from("504b03041400010000000000000000000000000000000000000000000000", "hex");
  const file = new NodeFile([fixture], "fixture.zip") as unknown as File;
  const result = await run(category, "encrypted-file-format-inspector", {}, "", [file]);
  // The 30-byte fixture has six different nonzero bytes plus 24 zero bytes.
  const entropy = -0.8 * Math.log2(0.8) - 6 * (1 / 30) * Math.log2(1 / 30);
  expect(result).toMatchObject({
    detected: ["ZIP archive with encrypted entries (check ZipCrypto vs AES)"],
    bytes: 30,
    firstBytesHex: "504b0304140001000000000000000000",
    shannonEntropyBitsPerByte: Number(entropy.toFixed(3)),
  });
});

kat(category, "otp-authentication-qr-code-generator", "Hand-built OTP URI decoded from the SVG by jsQR", async () => {
  const options = {
    type: "hotp",
    label: "test account",
    issuer: "Example & Co",
    secret: "GEZDGNBVGY3TQOJQ",
    algorithm: "sha1",
    digits: 6,
    counter: 7,
  };
  const output = await run(category, "otp-authentication-qr-code-generator", options);
  const expected =
    "otpauth://hotp/Example%20%26%20Co:test%20account?secret=GEZDGNBVGY3TQOJQ&issuer=Example%20%26%20Co&algorithm=SHA1&digits=6&counter=7";
  expect(output.uri).toBe(expected);
  const pageLanguage = document.documentElement.lang;
  try {
    document.documentElement.lang = "en";
    const english = await run(category, "otp-authentication-qr-code-generator", options);
    expect(english.note).toContain("never share or screenshot");

    document.documentElement.lang = "km";
    const khmer = await run(category, "otp-authentication-qr-code-generator", options);
    expect(khmer.note).toContain("កុំចែករំលែក");
    expect(khmer.uri).toBe(expected);
    expect(khmer.qrSvg).toBe(output.qrSvg);
  } finally {
    document.documentElement.lang = pageLanguage;
  }

  const svg = new DOMParser().parseFromString(output.qrSvg, "image/svg+xml");
  const [, , width, height] = svg.documentElement.getAttribute("viewBox")!.split(" ").map(Number);
  const path = svg.querySelector("path")!.getAttribute("d")!;
  // Rasterize the SVG's closed square subpaths over its white background.
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [, sx, sy, step] of path.matchAll(/M(\d+),(\d+)l(\d+),0 0,\d+ -\d+,0 0,-\d+z/g)) {
    const x = Number(sx),
      y = Number(sy),
      size = Number(step);
    for (let row = y; row < y + size; row++) {
      for (let column = x; column < x + size; column++) {
        const offset = 4 * (row * width + column);
        pixels.fill(0, offset, offset + 3);
      }
    }
  }
  expect(jsQR(pixels, width, height)?.data).toBe(expected);
});

for (const [slug, labels] of [
  ["hash-performance-benchmark", ["SHA-256", "SHA-512"]],
  ["encryption-performance-benchmark", ["AES-256-GCM", "AES-256-CBC", "AES-256-CTR", "ChaCha20-Poly1305", "XChaCha20-Poly1305"]],
] as const) {
  kat(category, slug, "Hand-computed MiB per second with a deterministic clock", async () => {
    const { vi } = await import("vitest");
    let time = 0;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => (time += 125));
    try {
      const result = await run(category, slug, { megabytes: 1, algorithms: "sha256,sha512" });
      expect(result.megabytes).toBe(1);
      expect(result.results).toEqual(Object.fromEntries(labels.map((label) => [label, { ms: 125, mbPerSec: 8 }])));
    } finally {
      clock.mockRestore();
    }
  });
}
