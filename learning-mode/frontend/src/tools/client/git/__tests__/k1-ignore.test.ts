import { expect, it } from "vitest";
import { GIT_ENGINES } from "..";
import { TextOut } from "../../shared/report";
import { makeRepo } from "./a-helpers";

// Git evaluates the emitted rules. Paths represent artifacts these templates should ignore.
const templates: [string, Record<string, string>, string, string?][] = [
  ["gitignore-generator", { templates: "rust" }, "target/debug/k1"],
  ["gitignore-language-template-generator", { template: "go" }, "vendor/k1.go"],
  ["gitignore-framework-template-generator", { template: "nextjs" }, ".next/server/k1.js"],
  ["gitignore-ide-template-generator", { template: "vscode" }, ".vscode/k1-private.json", ".vscode/settings.json"],
  ["gitignore-operating-system-template-generator", { template: "linux" }, "document~"],
  ["gitignore-java-generator", {}, "pkg/K1.class", "gradle/wrapper/gradle-wrapper.jar"],
  ["gitignore-spring-boot-generator", {}, "target/application.jar"],
  ["gitignore-nextjs-generator", {}, ".next/server/main.js"],
  ["gitignore-react-generator", {}, "node_modules/react/index.js"],
  ["gitignore-nodejs-generator", {}, "npm-debug.log.1", ".env.example"],
  ["gitignore-python-generator", {}, "src/__pycache__/mod.cpython-314.pyc"],
  ["gitignore-docker-generator", {}, "docker-compose.override.yml", "compose.yaml"],
  ["gitignore-intellij-idea-generator", {}, ".idea/workspace.xml", ".idea/codeStyles/Project.xml"],
  ["gitignore-vs-code-generator", {}, ".vscode/local.json", ".vscode/tasks.json"],
  ["gitignore-macos-generator", {}, "folder/.DS_Store"],
  ["gitignore-windows-generator", {}, "folder/Thumbs.db"],
  ["gitignore-linux-generator", {}, "dir/.directory"],
];

it.each(templates)("%s", async (slug, options, ignored, retained = "src/keep-k1.txt") => {
  const extra = `personal-${slug}.tmp`;
  const output = await GIT_ENGINES[slug]({ options: { ...options, extra }, text: "" });
  if (!(output instanceof TextOut)) throw new Error("Expected .gitignore text");
  const repo = makeRepo();
  try {
    repo.write(".gitignore", output.text);
    const matched = repo.tryGit("check-ignore", "--", ignored, extra, retained);
    expect(matched.status).toBe(0);
    expect(matched.out.trim().split("\n")).toEqual([ignored, extra]);
  } finally {
    repo.cleanup();
  }
});
