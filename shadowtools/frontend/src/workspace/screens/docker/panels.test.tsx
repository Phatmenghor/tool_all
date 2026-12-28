/* Tests for the Docker workspace screens, example switcher, inline options and dynamic output language detection. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DOCKER_TOOLS } from "@/tools/client/docker";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import "./index";
import { DockerEditorLayout, DockerResultPane, resolveDockerOutputLanguage } from "./panels";

vi.mock("../../layouts/editor-output", () => ({
  EditorOutputLayout: (props: LayoutProps) => (
    <>
      {props.onSample && <button onClick={props.onSample}>Sample</button>}
      {props.screen?.panels?.inputNotice?.(props)}
    </>
  ),
}));

vi.mock("../../panels/result-pane", () => ({
  ResultPane: ({ shape }: LayoutProps) => <output>{shape.outputLanguage}</output>,
}));

function detailFor(slug: string) {
  const options = DOCKER_TOOLS[slug].options.map(({ options: choices, ...field }) => ({
    ...field,
    label: field.name,
    options: choices?.map(({ value, label }) => ({ value, label: label ?? value })),
  }));
  return { tool: { slug }, definition: { options, files: null } } as unknown as LayoutProps["detail"];
}

function shapeFor(slug: string) {
  return inferShape(detailFor(slug), { hideTextInput: true }, getToolScreen(slug));
}

describe("Docker workspace", () => {
  it("registers every Docker tool with reachable fields, manual Run and valid screen overrides", () => {
    for (const [slug, tool] of Object.entries(DOCKER_TOOLS)) {
      const reg = getToolScreen(slug);
      expect(reg, slug).toBeDefined();
      const optionNames = new Set(tool.options.map((field) => field.name));
      for (const name of reg?.inlineOptions ?? []) {
        expect(optionNames.has(name), `${slug} inlineOption ${name}`).toBe(true);
      }
      for (const name of Object.keys(reg?.fieldLanguages ?? {})) {
        expect(optionNames.has(name), `${slug} fieldLanguage ${name}`).toBe(true);
      }
      const shape = shapeFor(slug);
      expect(shape.layout, slug).toBe(tool.input ? "editor-output" : "form-result");
      expect(shape.live || shape.regenerate, slug).toBe(false);
      const fields =
        shape.layout === "editor-output"
          ? [...shape.inputs.flatMap((input) => (input.kind === "field" ? [input.field] : [])), ...shape.inlineFields]
          : shape.formFields;
      expect([...fields, ...shape.optionFields].map((field) => field.name).sort(), slug).toEqual(
        tool.options.map((field) => field.name).sort(),
      );
    }
  });

  it("shows primary editor controls inline instead of hiding them in the Options popover", () => {
    expect(shapeFor("dockerfile-editor").inlineFields.map((f) => f.name)).toEqual(["operation", "value", "stage"]);
    expect(shapeFor("docker-compose-editor").inlineFields.map((f) => f.name)).toEqual(["operation", "service", "value"]);
    expect(shapeFor("docker-compose-service-extractor").inlineFields.map((f) => f.name)).toEqual(["services", "withDependencies"]);
    expect(shapeFor("docker-logs-filter").inlineFields.map((f) => f.name)).toEqual(["level", "contains", "excludes"]);
    expect(shapeFor("docker-logs-search-tool").inlineFields.map((f) => f.name)).toEqual(["query", "context"]);
    expect(shapeFor("trivy-report-analyzer").inlineFields.map((f) => f.name)).toEqual(["minSeverity", "onlyFixable"]);
    expect(shapeFor("docker-compose-deployment-script-generator").inlineFields.map((f) => f.name)).toEqual(["dir", "file", "shell"]);
  });

  it("assigns accurate input languages without forcing JSON on mixed-format analyzers", () => {
    expect(shapeFor("docker-daemon-json-editor").inputLanguage).toBe("json");
    expect(getToolScreen("docker-daemon-json-editor")?.fieldLanguages).toEqual({ set: "text", unset: "text" });
    expect(shapeFor("docker-compose-json-to-yaml").inputLanguage).toBe("json");
    expect(shapeFor("docker-compose-yaml-to-json").inputLanguage).toBe("yaml");
    expect(shapeFor("docker-compose-yaml-to-json").outputLanguage).toBe("json");
    expect(shapeFor("docker-compose-environment-variable-validator").inputLanguage).toBe("yaml");
    expect(getToolScreen("docker-compose-environment-variable-validator")?.fieldLanguages).toEqual({ env: "text" });
    expect(shapeFor("docker-container-status-analyzer").inputLanguage).toBe("text");
    expect(shapeFor("docker-swarm-node-inspect-analyzer").inputLanguage).toBe("text");
    expect(shapeFor("docker-reference").outputLanguage).toBe("markdown");
    expect(shapeFor("docker-error-analyzer").outputLanguage).toBe("markdown");
  });

  it("offers both localized examples above editors and keeps the single-sample fallback", () => {
    const applyExample = vi.fn();
    const props = {
      examples: [
        { label: "ឧទាហរណ៍មូលដ្ឋាន", text: "first" },
        { label: "ឧទាហរណ៍កម្រិតខ្ពស់", text: "second" },
      ],
      runner: { running: false },
      applyExample,
      onSample: vi.fn(),
    } as unknown as LayoutProps;

    const { rerender } = render(<DockerEditorLayout {...props} />);
    fireEvent.click(screen.getByRole("button", { name: props.examples[0].label }));
    fireEvent.click(screen.getByRole("button", { name: props.examples[1].label }));
    expect(applyExample.mock.calls).toEqual([[0], [1]]);
    expect(screen.queryByRole("button", { name: "Sample" })).toBeNull();

    rerender(<DockerEditorLayout {...props} examples={props.examples.slice(0, 1)} />);
    fireEvent.click(screen.getByRole("button", { name: "Sample" }));
    expect(props.onSample).toHaveBeenCalledOnce();
  });

  it("resolves result syntax highlighting from output MIME type and filename", () => {
    expect(resolveDockerOutputLanguage({ name: "Dockerfile", mime: "text/plain" }, "text")).toBe("code");
    expect(resolveDockerOutputLanguage({ name: "healthcheck.Dockerfile", mime: "text/plain" }, "text")).toBe("code");
    expect(resolveDockerOutputLanguage({ name: "compose.yaml", mime: "text/plain" }, "text")).toBe("yaml");
    expect(resolveDockerOutputLanguage({ name: "reference.md", mime: "text/markdown" }, "text")).toBe("markdown");
    expect(resolveDockerOutputLanguage({ name: "manifest.json", mime: "application/json" }, "text")).toBe("json");
    expect(resolveDockerOutputLanguage({ name: "deploy.ps1", mime: "text/plain" }, "text")).toBe("code");
    expect(resolveDockerOutputLanguage({ name: "container.service", mime: "text/plain" }, "text")).toBe("code");
    expect(resolveDockerOutputLanguage({ name: "notes.txt", mime: "text/plain" }, "yaml")).toBe("yaml");

    const props = {
      shape: shapeFor("docker-compose-yaml-to-json"),
      runner: { output: { file: { name: "compose.json", mime: "application/json" } } },
    } as unknown as LayoutProps;
    const { rerender } = render(<DockerResultPane {...props} />);
    expect(screen.getByRole("status")).toHaveTextContent("json");

    rerender(
      <DockerResultPane
        {...props}
        runner={{ ...props.runner, output: { file: { name: "analysis.md", mime: "text/markdown", content: "# OK" } } }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("markdown");
  });
});
