/* Bundles Crypto TypeScript entrypoints with @/ aliases into an ephemeral CJS module for Node scripts and quick checks. */
import { createRequire } from "node:module";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const frontendRoot = fileURLToPath(new URL("..", import.meta.url));
const srcDir = join(frontendRoot, "src");
const cacheDir = join(frontendRoot, "node_modules", ".cache", "crypto-scripts");
const require = createRequire(join(frontendRoot, "package.json"));

/** entries: { name: "@/tools/client/crypto/index.ts" } -> returns { name: module }. */
export async function loadCryptoTsBundle(entries) {
  const { rolldown } = await import(pathToFileURL(require.resolve("rolldown")).href);
  mkdirSync(cacheDir, { recursive: true });
  const stamp = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const entry = join(cacheDir, `entry-${stamp}.ts`);
  const out = join(cacheDir, `bundle-${stamp}.cjs`);
  writeFileSync(
    entry,
    Object.entries(entries)
      .map(([name, rel]) => `export * as ${name} from ${JSON.stringify(rel)};`)
      .join("\n") + "\n",
  );
  try {
    const bundle = await rolldown({
      input: entry,
      platform: "node",
      resolve: { alias: { "@": srcDir } },
      external: (id) => !id.startsWith(".") && !isAbsolute(id) && !id.startsWith("@/"),
    });
    await bundle.write({ file: out, format: "cjs", codeSplitting: false });
    await bundle.close();
    return require(out);
  } finally {
    rmSync(entry, { force: true });
    rmSync(out, { force: true });
  }
}
