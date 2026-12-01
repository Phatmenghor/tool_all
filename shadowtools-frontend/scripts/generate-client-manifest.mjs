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

const unique = [...new Set(codes)].sort();
const json = JSON.stringify(unique, null, 2) + "\n";

const frontendManifest = path.join(root, "src/tools/client-manifest.json");
fs.writeFileSync(frontendManifest, json, "utf8");

const backendManifest = path.resolve(root, "../shadowtools-backend/src/main/resources/catalog/client-manifest.json");
if (fs.existsSync(path.dirname(backendManifest))) {
  fs.writeFileSync(backendManifest, json, "utf8");
}

console.log(`Generated client-manifest.json with ${unique.length} engine(s): ${unique.join(", ")}`);
