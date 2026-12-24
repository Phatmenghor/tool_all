/* Canonical mapping key representation for duplicate checks. */
import { isAlias, isMap, isScalar, isSeq } from "yaml";

function numberKey(value: number) {
  if (Number.isNaN(value)) return ".nan";
  if (value === Infinity) return ".inf";
  if (value === -Infinity) return "-.inf";
  return String(value);
}

function canonical(node: unknown): unknown {
  if (node === null || node === undefined) return ["null"];
  if (isAlias(node)) return ["alias", node.source];
  if (isSeq(node)) return [node.tag ?? "seq", node.items.map(canonical)];
  if (isMap(node)) {
    const items = node.items.map(({ key, value }) => [canonical(key), canonical(value)]);
    items.sort(([a], [b]) => {
      const keyA = JSON.stringify(a);
      const keyB = JSON.stringify(b);
      return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
    });
    return [node.tag ?? "map", items];
  }
  if (!isScalar(node)) return [typeof node, node];
  const value = node.value;
  const tag = node.tag?.replace(/^tag:yaml\.org,2002:/, "");
  if (value === null) return [tag ?? "null"];
  if (typeof value === "bigint") return [tag ?? "int", String(value)];
  if (typeof value === "number") return [tag ?? (Number.isInteger(value) && !node.range ? "int" : "float"), numberKey(value)];
  if (value instanceof Date) return [tag ?? "timestamp", value.toISOString()];
  if (value instanceof Uint8Array) return [tag ?? "binary", Array.from(value)];
  return [tag ?? (typeof value === "string" ? "str" : typeof value === "boolean" ? "bool" : typeof value), value];
}

export const nodeFingerprint = (node: unknown) => JSON.stringify(canonical(node));
