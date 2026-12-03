import type { ClientTool } from "@/tools/types";

function estimateCharset(pw: string): number {
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/[0-9]/.test(pw)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(pw)) pool += 33;
  return pool;
}

const pdfPasswordStrengthChecker: ClientTool = {
  engineCode: "pdf-password-strength-checker",
  liveRun: true,
  inputLabel: "PDF Password to Evaluate",
  outputLabel: "Strength Assessment",
  inputPlaceholder: "Type a password to check its strength for PDF encryption (never sent anywhere)...",
  run({ text }) {
    if (!text) return { text: "", stats: [] };
    const pool = estimateCharset(text);
    const entropy = pool > 0 ? Math.round(text.length * Math.log2(pool) * 10) / 10 : 0;
    const hasLower = /[a-z]/.test(text);
    const hasUpper = /[A-Z]/.test(text);
    const hasDigit = /[0-9]/.test(text);
    const hasSymbol = /[^a-zA-Z0-9]/.test(text);
    const common = /^(1234|password|admin|qwerty|letmein|1111)/i.test(text);
    const rating = common || entropy < 36 ? "Weak" : entropy < 60 ? "Moderate" : entropy < 80 ? "Strong" : "Very Strong";
    const lines = [
      `Rating: ${rating}`,
      `Length: ${text.length} characters`,
      `Estimated Entropy: ${entropy} bits`,
      `Character classes: ${[hasLower && "lowercase", hasUpper && "uppercase", hasDigit && "digits", hasSymbol && "symbols"].filter(Boolean).join(", ") || "none"}`,
      text.length < 12 ? "Recommendation: Use at least 12 characters with mixed symbols for AES-256 PDF protection." : "Recommendation: Suitable length for AES-256 PDF protection.",
    ];
    return {
      text: lines.join("\n"),
      stats: [
        { label: "Rating", value: rating },
        { label: "Length", value: text.length },
        { label: "Entropy", value: `${entropy} bits` },
      ],
    };
  },
};

export default pdfPasswordStrengthChecker;
