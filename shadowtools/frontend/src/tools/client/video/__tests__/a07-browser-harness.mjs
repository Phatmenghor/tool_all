import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const mediaBrowserEnabled = process.env.TOOLS_MEDIA_BROWSER_TESTS === "1";

/** Invoke the registered engine in a secure browser context and return the downloaded bytes. */
export async function openMediaBrowser(category) {
  const { chromium } = createRequire(import.meta.url)(process.env.TOOLS_PLAYWRIGHT_CORE || "playwright-core");
  const { createServer } = await import("vite");
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");
  const server = await createServer({
    root, configFile: false, logLevel: "error", appType: "custom",
    resolve: { alias: { "@": path.join(root, "src") } },
    // pre-bundle up front: a dependency found on first use reloads the page in the middle of a test
    optimizeDeps: { include: ["mediabunny", "@mediabunny/mp3-encoder", "@mediabunny/flac-encoder", "gifenc", "fflate"] },
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  let browser;
  const close = async () => {
    try { await browser?.close(); } finally { await server.close(); }
  };
  try {
    server.middlewares.use("/fixture.html", (_req, res) => {
      res.setHeader("Content-Type", "text/html");
      res.end('<!doctype html><html lang="en"><title>Engine fixture</title></html>');
    });
    await server.listen();
    browser = await chromium.launch({ executablePath: process.env.TOOLS_CHROME || undefined });
    const page = await browser.newPage();
    await page.goto(new URL("fixture.html", server.resolvedUrls.local[0]).href);
    return {
      close,
      async run(slug, options, files) {
        const inputs = files.map(({ name, type, bytes }) => ({ name, type, base64: Buffer.from(bytes).toString("base64") }));
        const output = await page.evaluate(async ({ category, slug, options, inputs }) => {
          const engine = await new Function("p", "return import(p)")(`/src/tools/client/${category}/index.ts`); // hidden from the test transform
          const files = inputs.map(({ name, type, base64 }) => new File(
            [Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))], name, { type },
          ));
          const result = await engine[`${category.toUpperCase()}_ENGINES`][slug]({ files, options, text: "" });
          if (!(result.blob instanceof Blob)) throw new Error(`${slug} returned no file`);
          return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(result.blob);
          });
        }, { category, slug, options, inputs });
        return Buffer.from(output, "base64");
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
