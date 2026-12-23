/* Page lists as the "1-3, 5" text the PDF engines read. */

/** [1,2,3,5] -> "1-3, 5" */
export function pagesToSpec(pages: number[]): string {
  const s = [...new Set(pages)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? (j === i + 1 ? `${s[i]}, ${s[j]}` : `${s[i]}-${s[j]}`) : `${s[i]}`);
    i = j + 1;
  }
  return out.join(", ");
}
