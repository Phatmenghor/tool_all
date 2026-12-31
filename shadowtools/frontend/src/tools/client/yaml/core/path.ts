/* A non-evaluating JSONPath/yq path subset for YAML ASTs. */
import { isMap, isScalar, isSeq, type Document, type Node } from "yaml";
import { yamlError } from "./index";

export type Step = string | number;
const wildcard = Symbol("wildcard");
type Selector = Step | typeof wildcard;
const identifier = /^[A-Za-z_][A-Za-z0-9_-]*/;

export function parsePath(input: string): Selector[] {
  const path = input.trim();
  if (path === "$" || path === ".") return [];
  let rest = path.startsWith("$") ? path.slice(1) : path;
  const steps: Selector[] = [];
  while (rest.length && steps.length < 64) {
    if (rest.startsWith(".")) {
      rest = rest.slice(1);
      if (rest.startsWith("*")) {
        steps.push(wildcard);
        rest = rest.slice(1);
        continue;
      }
      const key = identifier.exec(rest)?.[0];
      if (!key) yamlError("path");
      steps.push(key);
      rest = rest.slice(key.length);
      continue;
    }
    const bracket = /^\[(\*|0|[1-9][0-9]{0,5}|"(?:[^"\\]|\\.)*")\]/.exec(rest);
    if (!bracket) yamlError("path");
    const token = bracket[1];
    try {
      steps.push(token === "*" ? wildcard : token.startsWith('"') ? (JSON.parse(token) as string) : Number(token));
    } catch {
      yamlError("path");
    }
    rest = rest.slice(bracket[0].length);
  }
  if (rest || !steps.length) yamlError("path");
  return steps;
}

export function printPath(path: readonly Step[]) {
  return (
    "$" +
    path
      .map((part) => (typeof part === "number" || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(part) ? `[${JSON.stringify(part)}]` : `.${part}`))
      .join("")
  );
}

export type Match = { path: Step[]; node: Node | null; remove(): void; replace(node: Node | null): void };

export function findNodes(doc: Document, path: readonly Selector[]): Match[] {
  let results: Match[] = [
    {
      path: [],
      node: doc.contents,
      remove: () => {
        doc.contents = null;
      },
      replace: (node) => {
        doc.contents = node;
      },
    },
  ];
  for (const selector of path) {
    results = results.flatMap<Match>(({ node, path }) => {
      if (isMap(node)) {
        return node.items.flatMap((pair) => {
          if (!isScalar(pair.key) || typeof pair.key.value !== "string" || (selector !== wildcard && selector !== pair.key.value))
            return [];
          return [
            {
              path: [...path, pair.key.value],
              node: (pair.value as Node | null) ?? null,
              remove: () => {
                node.items.splice(node.items.indexOf(pair), 1);
              },
              replace: (value) => {
                pair.value = value;
              },
            },
          ];
        });
      }
      if (!isSeq(node)) return [];
      return node.items.flatMap((item, index) => {
        if (selector !== wildcard && selector !== index) return [];
        return [
          {
            path: [...path, index],
            node: (item as Node | null) ?? null,
            remove: () => {
              node.items.splice(index, 1);
            },
            replace: (value) => {
              node.items[index] = value;
            },
          },
        ];
      });
    });
  }
  return results;
}
