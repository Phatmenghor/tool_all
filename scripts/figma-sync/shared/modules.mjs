/** Maps an application route to the Figma section it is imported into. */
export const SECTIONS = [
  "01 Design Foundations", "02 Shared Components", "03 Navigation", "04 Homepage", "05 Authentication",
  "06 Tool Catalog", "07 Categories", "08 Developer Tools", "09 Calculators", "10 Documents", "11 Images",
  "12 Audio and Video", "13 User Account", "14 Administration", "15 Testing Management", "16 Responsive Layouts",
  "17 Application States",
];

export function moduleForRoute(route) {
  const p = route.split("?")[0];
  if (p === "/") return "04 Homepage";
  if (/^\/(login|register|forgot-password|reset-password|verify)/.test(p)) return "05 Authentication";
  if (/^\/admin\/tools(\/|$)/.test(p)) return "15 Testing Management";
  if (p.startsWith("/admin")) return "14 Administration";
  if (/^\/(account|profile|favorites)/.test(p)) return "13 User Account";
  if (p === "/categories" || p.startsWith("/categories/")) return "07 Categories";
  const m = p.match(/^\/tools\/([^/]+)\/[^/]+/);
  if (m) {
    const c = m[1];
    if (/calculator|unit|date-time|conversion/.test(c)) return "09 Calculators";
    if (/document|pdf|office/.test(c)) return "10 Documents";
    if (/image/.test(c)) return "11 Images";
    if (/audio|video/.test(c)) return "12 Audio and Video";
    return "08 Developer Tools";
  }
  if (p === "/tools" || p.startsWith("/tools/")) return "06 Tool Catalog";
  return "17 Application States";
}
