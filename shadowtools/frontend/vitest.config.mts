import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { hideJavaOnWindows } from "./vitest.no-java.mts";

hideJavaOnWindows();

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    // Many jsdom files run at once; generous limits keep heavy tests from timing out under load
    testTimeout: 30000,
    hookTimeout: 30000,
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/__tests__/setup.ts"],
  },
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
});
