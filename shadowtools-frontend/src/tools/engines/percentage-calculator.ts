import type { ClientTool } from "@/tools/types";

function roundTo(value: number, decimals: number): string {
  const d = Math.min(Math.max(Math.trunc(decimals), 0), 10);
  const factor = 10 ** d;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(d).replace(/\.?0+$/, "");
}

const percentageCalculator: ClientTool = {
  engineCode: "percentage-calculator",
  liveRun: true,
  hideTextInput: true,
  outputLabel: "Calculation Result",
  downloadFilename: "percentage-result.txt",
  examples: [
    {
      label: "20% of 150",
      text: "",
      options: { mode: "percent_of", valueA: 20, valueB: 150, decimals: 2 },
    },
    {
      label: "Change 80 → 100",
      text: "",
      options: { mode: "percent_change", valueA: 80, valueB: 100, decimals: 2 },
    },
  ],
  run({ options }) {
    const mode = String(options.mode ?? "percent_of");
    const a = Number(options.valueA);
    const b = Number(options.valueB);
    const decimals = Number(options.decimals ?? 2);

    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      throw new Error("Enter valid numbers for both Value A and Value B.");
    }

    let result: number;
    let explanation: string;

    switch (mode) {
      case "percent_of":
        result = (a / 100) * b;
        explanation = `${a}% of ${b} = ${roundTo(result, decimals)}`;
        break;
      case "what_percent":
        if (b === 0) throw new Error("Value B cannot be 0 when calculating what percent A is of B.");
        result = (a / b) * 100;
        explanation = `${a} is ${roundTo(result, decimals)}% of ${b}`;
        break;
      case "percent_change": {
        if (a === 0) throw new Error("Initial value (A) cannot be 0 for percentage change.");
        result = ((b - a) / Math.abs(a)) * 100;
        const dir = result >= 0 ? "increase" : "decrease";
        explanation = `From ${a} to ${b} is a ${roundTo(Math.abs(result), decimals)}% ${dir} (${result >= 0 ? "+" : ""}${roundTo(result, decimals)}%)`;
        break;
      }
      case "increase_by":
        result = a * (1 + b / 100);
        explanation = `${a} increased by ${b}% = ${roundTo(result, decimals)}`;
        break;
      case "decrease_by":
        result = a * (1 - b / 100);
        explanation = `${a} decreased by ${b}% = ${roundTo(result, decimals)}`;
        break;
      default:
        throw new Error(`Unsupported calculation mode: ${mode}`);
    }

    const formatted = roundTo(result, decimals);
    const suffix = mode === "what_percent" || mode === "percent_change" ? "%" : "";
    return {
      text: `${explanation}`,
      stats: [
        { label: "Result", value: `${formatted}${suffix}` },
        { label: "Value A", value: a },
        { label: "Value B", value: b },
      ],
    };
  },
};

export default percentageCalculator;
