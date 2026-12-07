#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const registryPath = path.join(root, "src/tools/registry.ts");
const src = fs.readFileSync(registryPath, "utf8");

const blockMatch = src.match(/export const CLIENT_TOOL_REGISTRY[^=]*=\s*\{([\s\S]*?)\};/);
if (!blockMatch) {
  console.error("Could not parse CLIENT_TOOL_REGISTRY in src/tools/registry.ts");
  process.exit(1);
}

const codes = [];
for (const m of blockMatch[1].matchAll(/"([a-z0-9-]+)"\s*:/g)) {
  codes.push(m[1]);
}

const pdfCatalogPath = path.join(root, "src/tools/pdf/catalog.ts");
if (fs.existsSync(pdfCatalogPath)) {
  const catSrc = fs.readFileSync(pdfCatalogPath, "utf8");
  const catMatch = catSrc.match(/export const MIGRATED_PDF_TOOLS[^=]*=\s*\{([\s\S]*?)\n\};/);
  if (catMatch) {
    for (const m of catMatch[1].matchAll(/^\s+"([a-z0-9-]+)":\s*\{/gm)) {
      codes.push(m[1]);
    }
  }
}

// category-level migrations (calculators, …): every quoted slug inside CLIENT_CATEGORY_SLUGS
const categorySlugsPath = path.join(root, "src/tools/client/slugs.ts");
if (fs.existsSync(categorySlugsPath)) {
  const slugSrc = fs.readFileSync(categorySlugsPath, "utf8");
  const slugMatch = slugSrc.match(/export const CLIENT_CATEGORY_SLUGS\s*=\s*\{([\s\S]*?)\n\}/);
  if (!slugMatch) {
    console.error("Could not parse CLIENT_CATEGORY_SLUGS in src/tools/client/slugs.ts");
    process.exit(1);
  }
  for (const m of slugMatch[1].matchAll(/^\s+"([a-z0-9-]+)",?\s*$/gm)) {
    codes.push(m[1]);
  }
}

const unique = [...new Set(codes)].sort();
const json = JSON.stringify(unique, null, 2) + "\n";

const frontendManifest = path.join(root, "src/tools/client-manifest.json");
fs.writeFileSync(frontendManifest, json, "utf8");

const backendManifest = path.resolve(root, "../shadowtools-backend/src/main/resources/catalog/client-manifest.json");
if (fs.existsSync(path.dirname(backendManifest))) {
  fs.writeFileSync(backendManifest, json, "utf8");
}

const workerCandidates = [
  path.join(root, "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs"),
  path.join(root, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"),
];
const workerSrc = workerCandidates.find((p) => fs.existsSync(p));
if (workerSrc) {
  const publicDir = path.join(root, "public");
  fs.mkdirSync(publicDir, { recursive: true });
  fs.copyFileSync(workerSrc, path.join(publicDir, "pdf.worker.min.mjs"));
}

console.log(`Generated client-manifest.json with ${unique.length} engine(s): ${unique.join(", ")}`);
