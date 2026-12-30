/* Tests for JWT Tools workspace screens: 253 registrations, empty-select sentinel safety, bilingual labels/help, conditional visibility and dynamic highlighting. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OptionValues } from "@/components/tools/options-form";
import type { OptionField } from "@/features/categories";
import { JWT_TOOLS } from "@/tools/client/jwt";
import { helpOf, labelOf } from "@/tools/client/jwt/core/labels";
import { CLIENT_CATEGORY_SLUGS } from "@/tools/client/slugs";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import "./index";
import {
  EMPTY_SELECT_SENTINEL,
  adaptJwtValuesForUi,
  emptySentinelFieldsOf,
  enrichJwtField,
  enrichJwtShape,
  filterVisibleJwtFields,
  isJwtReferenceSlug,
  unadaptJwtValueFromUi,
  unadaptJwtValuesFromUi,
} from "./labels";
import { JwtFormLayout, JwtResultPane, resolveJwtOutputLanguage } from "./panels";

vi.mock("../../layouts/form-result", () => ({
  FormResultLayout: (props: LayoutProps) => (
    <div data-testid="mock-form-layout" data-option-fields={props.shape.optionFields.map((f) => f.name).join(",")}>
      {props.screen?.panels?.input?.(props)}
    </div>
  ),
}));

vi.mock("@/components/tools/options-form", () => ({
  OptionsForm: ({ fields, values, onChange }: { fields: OptionField[]; values: OptionValues; onChange: (next: OptionValues) => void }) => (
    <div data-testid="mock-options-form">
      {fields.map((f) => (
        <div
          key={f.name}
          data-field={f.name}
          data-label={f.label}
          data-label-kh={f.labelKh}
          data-help={f.help}
          data-help-kh={f.helpKh}
          data-value={String(values[f.name] ?? "")}
          data-options={(f.options ?? []).map((o) => o.value).join(",")}
        >
          {f.type === "select" && (
            <button
              type="button"
              data-testid={`pick-empty-${f.name}`}
              onClick={() => onChange({ ...values, [f.name]: EMPTY_SELECT_SENTINEL })}
            >
              Pick empty
            </button>
          )}
        </div>
      ))}
    </div>
  ),
}));

vi.mock("../../panels/result-pane", () => ({
  ResultPane: ({ shape }: LayoutProps) => <output>{shape.outputLanguage}</output>,
}));

const KHMER_RE = /[\u1780-\u17ff]/;

function detailFor(slug: string) {
  const options = JWT_TOOLS[slug].options.map(({ options: choices, label: rawLabel, help: rawHelp, ...field }) => {
    const lbl = labelOf({ name: field.name, label: rawLabel });
    const h = helpOf({ name: field.name, help: rawHelp });
    return {
      ...field,
      label: lbl[0],
      labelKh: lbl[1],
      ...(h ? { description: h[0], descriptionKh: h[1] } : {}),
      ...(choices
        ? {
            options: choices.map(({ value, label, labelKh }) => ({
              value,
              label: label ?? value,
              labelKh: labelKh ?? label ?? value,
            })),
          }
        : {}),
    };
  });
  return { tool: { slug, categorySlug: "jwt-tools" }, definition: { options, files: null } } as unknown as LayoutProps["detail"];
}

function shapeFor(slug: string) {
  return inferShape(detailFor(slug), { hideTextInput: true }, getToolScreen(slug));
}

describe("JWT workspace registrations", () => {
  it("registers all 253 JWT tools with reachable options, manual Run and required fields always in the form", () => {
    const slugs = CLIENT_CATEGORY_SLUGS["jwt-tools"];
    expect(slugs).toHaveLength(253);
    expect(Object.keys(JWT_TOOLS)).toHaveLength(253);

    for (const slug of slugs) {
      const tool = JWT_TOOLS[slug];
      expect(tool, `missing engine for ${slug}`).toBeDefined();
      const reg = getToolScreen(slug);
      expect(reg, `missing screen for ${slug}`).toBeDefined();
      expect(reg?.Layout, `${slug} Layout`).toBe(JwtFormLayout);

      const shape = shapeFor(slug);
      expect(shape.layout, slug).toBe("form-result");
      expect(shape.live, `${slug} live`).toBe(false);
      expect(shape.regenerate, `${slug} regenerate`).toBe(false);

      const combined = [...shape.formFields, ...shape.optionFields].map((f) => f.name).sort();
      expect(combined, `${slug} reachable options`).toEqual(tool.options.map((f) => f.name).sort());

      for (const field of shape.optionFields) {
        expect(field.required, `${slug} required field ${field.name} must stay in formFields`).not.toBe(true);
      }
    }
  });

  it("assigns accurate static output languages for codegen, YAML, TypeScript, text and JSON tools", () => {
    expect(shapeFor("spring-boot-jwt-configuration-generator").outputLanguage).toBe("yaml");
    expect(shapeFor("api-gateway-jwt-configuration-generator").outputLanguage).toBe("yaml");
    expect(shapeFor("typescript-jwt-code-generator").outputLanguage).toBe("typescript");
    expect(shapeFor("nextjs-jwt-configuration-generator").outputLanguage).toBe("typescript");
    expect(shapeFor("java-jwt-code-generator").outputLanguage).toBe("code");
    expect(shapeFor("python-jwt-code-generator").outputLanguage).toBe("code");
    expect(shapeFor("nginx-jwt-authentication-configuration-generator").outputLanguage).toBe("code");
    expect(shapeFor("jwt-curl-request-generator").outputLanguage).toBe("code");
    expect(shapeFor("jwt-encoder").outputLanguage).toBe("text");
    expect(shapeFor("jwt-decoder").outputLanguage).toBe("json");
    expect(shapeFor("keycloak-jwt-configuration-generator").outputLanguage).toBe("json");
    expect(shapeFor("jwt-postman-request-generator").outputLanguage).toBe("json");
  });
});

describe("JWT empty-select safety and bilingual enrichment", () => {
  it("replaces every empty-string select option with EMPTY_SELECT_SENTINEL across all 253 tools", () => {
    let sentinelToolCount = 0;

    for (const slug of CLIENT_CATEGORY_SLUGS["jwt-tools"]) {
      const enriched = enrichJwtShape(shapeFor(slug), slug);
      const sentinels = emptySentinelFieldsOf(enriched);
      if (sentinels.size > 0) sentinelToolCount += 1;

      for (const field of [...enriched.formFields, ...enriched.optionFields]) {
        if (field.type !== "select" || !field.options) continue;
        for (const choice of field.options) {
          expect(choice.value, `${slug}.${field.name} must not have empty select value`).not.toBe("");
          expect(choice.label.trim().length, `${slug}.${field.name} empty EN choice label`).toBeGreaterThan(0);
          expect((choice.labelKh ?? "").trim().length, `${slug}.${field.name} empty KH choice label`).toBeGreaterThan(0);
        }
        if (sentinels.has(field.name)) {
          expect(field.default, `${slug}.${field.name} default must map to sentinel`).toBe(EMPTY_SELECT_SENTINEL);
        }
      }
    }

    expect(sentinelToolCount).toBe(14);
  });

  it("round-trips empty string and EMPTY_SELECT_SENTINEL without leaking the sentinel", () => {
    const sentinels = new Set(["use", "prompt"]);
    const adapted = adaptJwtValuesForUi({ use: "", prompt: undefined, algorithm: "RS256" }, sentinels);
    expect(adapted).toEqual({
      use: EMPTY_SELECT_SENTINEL,
      prompt: EMPTY_SELECT_SENTINEL,
      algorithm: "RS256",
    });

    const restored = unadaptJwtValuesFromUi(adapted, sentinels);
    expect(restored).toEqual({ use: "", prompt: "", algorithm: "RS256" });
    expect(unadaptJwtValueFromUi("use", EMPTY_SELECT_SENTINEL, sentinels)).toBe("");
    expect(unadaptJwtValueFromUi("use", "sig", sentinels)).toBe("sig");
    expect(unadaptJwtValueFromUi("algorithm", EMPTY_SELECT_SENTINEL, sentinels)).toBe(EMPTY_SELECT_SENTINEL);
  });

  it("maps legacy description/descriptionKh into help/helpKh and enriches raw select choices with EN and KH labels", () => {
    const enriched = enrichJwtShape(shapeFor("jwks-key-finder"), "jwks-key-finder");
    const useField = enriched.formFields.find((f) => f.name === "use");
    const ktyField = enriched.formFields.find((f) => f.name === "kty");
    const kidField = enriched.formFields.find((f) => f.name === "kid");

    expect(kidField?.label).toBe("Key ID (kid)");
    expect(kidField?.labelKh).toMatch(KHMER_RE);
    expect(kidField?.help).toMatch(/Exact key id/i);
    expect(kidField?.helpKh).toMatch(KHMER_RE);

    expect(useField?.options?.[0]).toEqual({ value: EMPTY_SELECT_SENTINEL, label: "Any", labelKh: "ណាមួយ" });
    expect(useField?.options?.[1]).toEqual({ value: "sig", label: "Signing (sig)", labelKh: "ចុះហត្ថលេខា (sig)" });
    expect(ktyField?.options?.[0]).toEqual({ value: EMPTY_SELECT_SENTINEL, label: "Any", labelKh: "ណាមួយ" });

    const authChoice = enrichJwtField(
      {
        name: "clientAuth",
        type: "select",
        label: "Client authentication",
        labelKh: "ការផ្ទៀងផ្ទាត់ client",
        options: [
          { value: "none", label: "none", labelKh: "none" },
          { value: "client_secret_basic", label: "client_secret_basic", labelKh: "client_secret_basic" },
        ],
      },
      "oauth-token-request-builder",
    );
    expect(authChoice.options?.[0]).toEqual({ value: "none", label: "None (public client)", labelKh: "គ្មាន (public client)" });
    expect(authChoice.options?.[1]).toEqual({
      value: "client_secret_basic",
      label: "HTTP Basic (client_secret_basic)",
      labelKh: "HTTP Basic (client_secret_basic)",
    });

    const attackChoice = enrichJwtField(
      {
        name: "attack",
        type: "select",
        label: "Scenario",
        labelKh: "សេណារីយ៉ូ",
        options: [{ value: "none", label: "none", labelKh: "none" }],
      },
      "oauth-authorization-code-flow-simulator",
    );
    expect(attackChoice.options?.[0]).toEqual({ value: "none", label: "None (happy path)", labelKh: "គ្មាន (ផ្លូវធម្មតា)" });
  });
});

describe("JWT conditional visibility", () => {
  it("hides mode-inapplicable fields on multi-mode, JWS, JWE, JWK and codegen tools", () => {
    const hsShape = enrichJwtShape(shapeFor("jwt-hs256-generator-validator"), "jwt-hs256-generator-validator");
    const hsAll = [...hsShape.formFields, ...hsShape.optionFields];
    expect(
      filterVisibleJwtFields("jwt-hs256-generator-validator", hsShape.formFields, { mode: "generate" }, hsAll).map((f) => f.name),
    ).not.toContain("token");
    expect(
      filterVisibleJwtFields("jwt-hs256-generator-validator", hsShape.formFields, { mode: "validate" }, hsAll).map((f) => f.name),
    ).not.toContain("payload");

    const encDecShape = enrichJwtShape(shapeFor("jwt-encoder-decoder"), "jwt-encoder-decoder");
    const encDecAll = [...encDecShape.formFields, ...encDecShape.optionFields];
    expect(filterVisibleJwtFields("jwt-encoder-decoder", encDecShape.formFields, { mode: "decode" }, encDecAll).map((f) => f.name)).toEqual(
      ["mode", "token"],
    );

    const jwsShape = enrichJwtShape(shapeFor("jws-generator"), "jws-generator");
    expect(filterVisibleJwtFields("jws-generator", jwsShape.formFields, { serialization: "compact" }).map((f) => f.name)).not.toContain(
      "unprotectedHeader",
    );
    expect(filterVisibleJwtFields("jws-generator", jwsShape.formFields, { serialization: "flattened" }).map((f) => f.name)).toContain(
      "unprotectedHeader",
    );

    const jweShape = enrichJwtShape(shapeFor("jwe-encryption-decryption"), "jwe-encryption-decryption");
    const jweAll = [...jweShape.formFields, ...jweShape.optionFields];
    expect(
      filterVisibleJwtFields("jwe-encryption-decryption", jweShape.formFields, { mode: "encrypt", algorithm: "RSA-OAEP-256" }, jweAll).map(
        (f) => f.name,
      ),
    ).not.toContain("password");
    expect(
      filterVisibleJwtFields(
        "jwe-encryption-decryption",
        jweShape.formFields,
        { mode: "encrypt", algorithm: "PBES2-HS256+A128KW" },
        jweAll,
      ).map((f) => f.name),
    ).not.toContain("key");

    const nginxShape = enrichJwtShape(
      shapeFor("nginx-jwt-authentication-configuration-generator"),
      "nginx-jwt-authentication-configuration-generator",
    );
    expect(
      filterVisibleJwtFields("nginx-jwt-authentication-configuration-generator", nginxShape.formFields, { method: "auth_request" }).map(
        (f) => f.name,
      ),
    ).not.toContain("envVariable");
    expect(
      filterVisibleJwtFields("nginx-jwt-authentication-configuration-generator", nginxShape.formFields, { method: "njs-hmac" }).map(
        (f) => f.name,
      ),
    ).not.toContain("validatorUrl");
  });

  it("never hides required fields or any sample field across all 253 JWT tools", () => {
    for (const slug of CLIENT_CATEGORY_SLUGS["jwt-tools"]) {
      const tool = JWT_TOOLS[slug];
      const shape = enrichJwtShape(shapeFor(slug), slug);
      const allFields = [...shape.formFields, ...shape.optionFields];
      const allNames = new Set(allFields.map((f) => f.name));

      for (const sample of tool.samples) {
        const values: OptionValues = {};
        for (const [k, v] of Object.entries(sample)) {
          if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") values[k] = v;
        }
        const visibleForm = filterVisibleJwtFields(slug, shape.formFields, values, allFields);
        const visibleOpts = filterVisibleJwtFields(slug, shape.optionFields, values, allFields);
        const visibleNames = new Set([...visibleForm, ...visibleOpts].map((f) => f.name));

        for (const field of allFields) {
          if (field.required) expect(visibleNames.has(field.name), `${slug} hid required field ${field.name}`).toBe(true);
        }
        for (const key of Object.keys(sample)) {
          if (allNames.has(key)) {
            expect(visibleNames.has(key), `${slug} hid sample field ${key} for ${JSON.stringify(sample)}`).toBe(true);
          }
        }
      }
    }
  });
});

describe("JwtFormLayout, notices and dynamic result highlighting", () => {
  it("renders warning notices on token tools, info notices on reference tools and translates sentinel values back to empty string", () => {
    const referenceCount = CLIENT_CATEGORY_SLUGS["jwt-tools"].filter(isJwtReferenceSlug).length;
    expect(referenceCount).toBe(28);

    const setValues = vi.fn();
    const makeProps = (slug: string, values: OptionValues = {}) =>
      ({
        detail: detailFor(slug),
        shape: shapeFor(slug),
        session: {
          values,
          setValues,
          setValue: vi.fn(),
        },
        runner: { running: false },
        examples: [],
        onSample: null,
        applyExample: vi.fn(),
      }) as unknown as LayoutProps;

    const { rerender } = render(<JwtFormLayout {...makeProps("jwks-key-finder", { use: "", kty: "" })} />);
    expect(screen.getByTestId("jwt-notice")).toHaveAttribute("role", "note");
    expect(screen.getByTestId("jwt-notice")).toHaveAttribute("data-tone", "warning");
    expect(screen.getByTestId("jwt-notice")).toHaveTextContent("Decoded contents are untrusted.");

    const useNode = screen.getByTestId("mock-options-form").querySelector('[data-field="use"]');
    expect(useNode).toHaveAttribute("data-value", EMPTY_SELECT_SENTINEL);
    expect(useNode?.getAttribute("data-options")).toContain(EMPTY_SELECT_SENTINEL);

    fireEvent.click(screen.getByTestId("pick-empty-use"));
    expect(setValues).toHaveBeenCalledWith({ use: "", kty: "" });

    rerender(<JwtFormLayout {...makeProps("jwt-reference")} />);
    expect(screen.getByTestId("jwt-notice")).toHaveAttribute("data-tone", "info");

    rerender(<JwtFormLayout {...makeProps("ecc-key-pair-generator")} />);
    expect(screen.getByTestId("jwt-notice")).toHaveTextContent("Each run draws fresh random material.");
    expect(screen.getByTestId("jwt-notice")).not.toHaveTextContent("Decoded contents are untrusted.");

    rerender(<JwtFormLayout {...makeProps("jwe-compact-serialization-converter")} />);
    expect(screen.getByTestId("jwt-notice")).toHaveTextContent("Compact cannot carry");
    expect(screen.getByTestId("jwt-notice")).not.toHaveTextContent("Decoded contents are untrusted.");
  });

  it("resolves dynamic result highlighting from emitted file metadata and content", () => {
    expect(resolveJwtOutputLanguage({ name: "envoy-jwt.yaml", mime: "text/yaml" }, "http_filters:\n", "text")).toBe("yaml");
    expect(
      resolveJwtOutputLanguage(
        { name: "application.yml", mime: "text/plain" },
        "# Spring Boot resource server.\nspring.security.oauth2.resourceserver.jwt.issuer-uri=https://issuer.example.test\n",
        "yaml",
      ),
    ).toBe("text");
    expect(resolveJwtOutputLanguage({ name: "jwt.ts", mime: "text/plain" }, "export const x = 1;", "text")).toBe("typescript");
    expect(resolveJwtOutputLanguage({ name: "request.sh", mime: "text/x-shellscript" }, "curl ...", "text")).toBe("code");
    expect(resolveJwtOutputLanguage({ name: "nginx-jwt.conf", mime: "text/plain" }, "server {}", "text")).toBe("code");
    expect(resolveJwtOutputLanguage({ name: "jwt.txt", mime: "text/plain" }, "eyJhbGciOiJIUzI1NiJ9.e30.sig", "json")).toBe("text");
    expect(resolveJwtOutputLanguage({ name: "decoded.txt", mime: "text/plain" }, '{\n  "sub": "u1"\n}', "text")).toBe("json");
    expect(resolveJwtOutputLanguage(undefined, '{"valid":true}', "text")).toBe("json");

    const props = {
      shape: shapeFor("jwt-encoder-decoder"),
      runner: { output: { text: "eyJhbGciOiJIUzI1NiJ9.e30.sig", file: { name: "jwt.txt", mime: "text/plain" } } },
    } as unknown as LayoutProps;
    const { rerender } = render(<JwtResultPane {...props} />);
    expect(screen.getByRole("status")).toHaveTextContent("text");

    rerender(
      <JwtResultPane
        {...props}
        runner={{
          ...props.runner,
          output: { text: '{"header":{"alg":"HS256"}}', file: { name: "jwt-decoded.json", mime: "application/json", content: "{}" } },
        }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("json");
  });
});
