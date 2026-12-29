/** Notices follow the interface language independently of generated record locales. */
export function notice(en: string, km: string): string {
  return typeof document !== "undefined" && /^(km|kh)(-|$)/i.test(document.documentElement.lang) ? km : en;
}
