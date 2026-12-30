/* Calculators, unit converters, date/time, colour and QR/barcode tools: form on the left, big readable result cards on the right. */
import { OptionsForm } from "@/components/tools/options-form";
import type { LayoutProps, ToolScreen } from "../lib/types";
import { registerCategoryScreen, registerToolScreen } from "../registry";
import { ColorTextInput } from "./calc-units-color-qr/color";
import { FamilyInput } from "./calc-units-color-qr/family-input";
import { LogoPicker, QrPreviewOutput, ScanInput, ScanResultsOutput, WifiQrInput } from "./calc-units-color-qr/qr";
import { ReportOutput } from "./calc-units-color-qr/report-view";
import { ScientificInput } from "./calc-units-color-qr/scientific";
import { UNIT_SLUGS, UnitInput } from "./calc-units-color-qr/units";

/* Panels are plain functions called by the layout, so each one only returns an element (hooks live in the components). */
const defaultInput = (p: LayoutProps) => <FamilyInput {...p} />;
const reportOutput = (p: LayoutProps) => <ReportOutput {...p} />;

const formScreen: ToolScreen = {
  layout: "form-result",
  live: true,
  formFields: "all",
  panels: { input: defaultInput, output: reportOutput },
};

registerCategoryScreen("calculator-tools", formScreen);
registerCategoryScreen("date-time-tools", formScreen);
registerCategoryScreen("unit-conversion-tools", { ...formScreen, basicOptions: ["digits", "all_units"] });
registerCategoryScreen("color-tools", formScreen);
registerCategoryScreen("qr-barcode-tools", {
  layout: "form-result",
  live: true,
  formFields: "all",
  panels: { input: defaultInput, output: (p) => <QrPreviewOutput {...p} /> },
});

/* ---- calculators ---- */
registerToolScreen("scientific-calculator", {
  panels: {
    input: (p) => (
      <FamilyInput {...p} prefill={false}>
        <ScientificInput {...p} />
      </FamilyInput>
    ),
  },
});

/* ---- unit converters: value, From, swap, To; the rest of the form only for CSS sizes ---- */
for (const slug of UNIT_SLUGS) {
  registerToolScreen(slug, {
    formFields:
      slug === "css-typography-unit-converter"
        ? ["value", "from_unit", "to_unit", "base_font_px", "parent_font_px", "viewport_width_px", "viewport_height_px"]
        : ["value", "from_unit", "to_unit"],
    panels: {
      input: (p) => (
        <FamilyInput {...p}>
          <UnitInput {...p} />
        </FamilyInput>
      ),
    },
  });
}

/* ---- date and time ---- */
registerToolScreen("timezone-converter", { formFields: ["dateTime", "fromZone", "toZones", "ambiguous"] });

/* ---- colour ---- */
const colorWithForm = (p: LayoutProps) => (
  <FamilyInput {...p}>
    <ColorTextInput {...p} />
    <OptionsForm
      fields={p.shape.formFields.filter((f) => f.name !== "color")}
      values={p.session.values}
      onChange={p.session.setValues}
      hideFieldExamples
    />
  </FamilyInput>
);
registerToolScreen("color-picker-inspector", {
  formFields: ["color"],
  panels: {
    input: (p) => (
      <FamilyInput {...p}>
        <ColorTextInput {...p} />
      </FamilyInput>
    ),
  },
});
registerToolScreen("color-harmony-generator", { formFields: ["color", "scheme", "angle"], panels: { input: colorWithForm } });
registerToolScreen("tints-and-shades-generator", { formFields: ["color", "steps", "mode"], panels: { input: colorWithForm } });
registerToolScreen("css-gradient-generator", {
  formFields: ["stops", "type", "angle", "shape", "repeating"],
  basicOptions: ["format", "width", "height"],
});
registerToolScreen("color-contrast-matrix-checker", { formFields: ["colors"] });

/* ---- QR and barcode generators: live preview, PNG and SVG download ---- */
registerToolScreen("styled-qr-code-generator", {
  formFields: ["text", "shape", "eyes", "dark", "dark2", "light"],
  basicOptions: ["logoSize", "scale", "border", "errorCorrection"],
  panels: {
    input: (p) => (
      <FamilyInput {...p}>
        <OptionsForm fields={p.shape.formFields} values={p.session.values} onChange={p.session.setValues} hideFieldExamples />
        <LogoPicker {...p} />
      </FamilyInput>
    ),
  },
});
registerToolScreen("wifi-qr-generator", {
  formFields: ["ssid", "security", "password", "hidden"],
  basicOptions: ["format", "scale", "errorCorrection", "border"],
  panels: {
    input: (p) => (
      <FamilyInput {...p}>
        <WifiQrInput {...p} />
      </FamilyInput>
    ),
  },
});
registerToolScreen("vcard-qr-generator", {
  formFields: [
    "firstName",
    "lastName",
    "organization",
    "jobTitle",
    "phone",
    "mobile",
    "email",
    "website",
  ],
  basicOptions: ["scale", "border", "errorCorrection", "format"],
});
registerToolScreen("barcode-generator", {
  formFields: ["type", "value", "showText", "dark", "light"],
  basicOptions: ["barWidth", "height", "quietZone", "format"],
});

/* ---- scanners: drop a picture, the codes found appear straight away ---- */
const scanner: ToolScreen = {
  layout: "file-batch",
  live: true,
  formFields: undefined,
  panels: { input: (p) => <ScanInput {...p} />, output: (p) => <ScanResultsOutput {...p} /> },
};
registerToolScreen("qr-code-scanner", scanner);
registerToolScreen("barcode-scanner", scanner);
