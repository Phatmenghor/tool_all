"use client";

/* XML-specific tree and highlighted XPath result views on the shared result pane. */
import { AppButton } from "@/components/custom";
import { useOptionalI18n } from "@/context/i18n-provider";
import { useState } from "react";
import type { LayoutProps } from "../../lib/types";
import { ResultPane } from "../../panels/result-pane";
import { Line } from "../../viewers/code-view";

type XmlNode =
  { name: string; namespace: string | null; attributes: Record<string, string>; children: XmlNode[] } | { type: string; value: string };

function XmlBranch({ node, initialOpen = false }: { node: XmlNode; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  if (!("name" in node))
    return (
      <li className="whitespace-pre-wrap break-all text-muted-foreground">
        {node.type} {node.value}
      </li>
    );
  const label = `<${node.name}${Object.entries(node.attributes)
    .map(([name, value]) => ` ${name}=${JSON.stringify(value)}`)
    .join("")}>`;
  return (
    <li>
      {node.children.length ? (
        <AppButton
          bare
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="max-w-full break-all rounded text-left hover:bg-muted focus-visible:ring-2"
        >
          <span aria-hidden="true">{open ? "▾ " : "▸ "}</span>
          <Line lang="html" text={label} tint />
        </AppButton>
      ) : (
        <span className="break-all">
          <Line lang="html" text={label} tint />
        </span>
      )}
      {open && node.children.length > 0 && (
        <ul className="ml-3 border-l pl-3">
          {node.children.map((child, index) => (
            <XmlBranch key={index} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function XmlTreeOutput(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const value = props.runner.output?.json;
  const tree = value && typeof value.name === "string" && Array.isArray(value.children) ? (value as XmlNode) : null;
  return (
    <ResultPane
      {...props}
      defaultView="xml-tree"
      extraViews={
        tree
          ? [
              {
                id: "xml-tree",
                label: t("xmlTools.tree"),
                render: () => (
                  <ul className="p-4 font-mono text-sm">
                    <XmlBranch node={tree} initialOpen />
                  </ul>
                ),
              },
            ]
          : []
      }
    />
  );
}

export function XPathOutput(props: LayoutProps) {
  const { t } = useOptionalI18n();
  const matches = props.runner.output?.json?.matches;
  const list = Array.isArray(matches) && matches.every((item): item is string => typeof item === "string") ? matches : null;
  return (
    <ResultPane
      {...props}
      defaultView="matches"
      extraViews={
        list
          ? [
              {
                id: "matches",
                label: t("xmlTools.matches"),
                render: () => (
                  <ol className="ml-6 list-decimal space-y-3 p-4">
                    {list.map((value, index) => (
                      <li key={index} className="whitespace-pre-wrap break-all font-mono text-sm">
                        {value.split("\n").map((line, i) => (
                          <span key={i} className="block">
                            <Line lang="html" text={line} tint />
                          </span>
                        ))}
                      </li>
                    ))}
                  </ol>
                ),
              },
            ]
          : []
      }
    />
  );
}
