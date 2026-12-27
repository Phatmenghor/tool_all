/* XML tools against libxml2 (xmllint, xsltproc), python's XML / CSV parsers, native JSON and node:crypto. */
import { createPublicKey, createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect } from "vitest";
import { kat, run, sh } from "../../dev/__tests__/w4-harness";

const C = "xml-tools" as const;
const X = (slug: string, source: string, extra: Record<string, unknown> = {}) => run(C, slug, { source, input: source, ...extra });
const xp = (xml: string, e: string) => sh({ "a.xml": xml }, "xmllint", ["--xpath", e, "a.xml"]).replace(/\n$/, "");
const c14n = (xml: string) => sh({ "a.xml": xml }, "xmllint", ["--c14n", "a.xml"]);
const noblanks = (xml: string) => sh({ "a.xml": xml }, "sh", ["-c", "xmllint --noblanks a.xml | xmllint --c14n -"]);
const asText = (r: unknown) => (typeof r === "string" ? r : JSON.stringify(r));

const SRC = `<?xml version="1.0" encoding="UTF-8"?>
<!-- catalog -->
<cat xmlns:p="urn:p" v="1">
  <book id="b2" p:x="a&amp;b"><title>B &lt; C</title><price>12.5</price></book>
  <book id="b1"><title><![CDATA[<raw> & text]]></title><price>7</price></book>
  <empty/>
</cat>`;
const GOOD = SRC;
const BAD = ["<a><b></a></b>", "<a>", "<a/><b/>", "<a x=1/>", "<a>&nope;</a>", "<a x='1' x='2'/>", "<p:a/>", "plain"];

describe("parse and present", () => {
  for (const slug of ["xml-formatter", "xml-beautifier", "xml-minifier", "xml-editor"])
    kat(C, slug, "xmllint --noblanks --c14n equality", async () => {
      const out: string = await X(slug, SRC, { indent: 4, stripLayout: true });
      expect(noblanks(out)).toBe(noblanks(SRC));
      if (slug === "xml-minifier") expect(out.trim()).not.toMatch(/>\s*\n\s*</);
      else if (slug === "xml-beautifier") expect(out).toMatch(/\n {4}<book/);
      for (const bad of BAD) await expect(X(slug, bad), bad).rejects.toThrow();
    });
  kat(C, "xml-comment-remover", "xmllint count(//comment())", async () => {
    const out: string = await X("xml-comment-remover", "<a><!--x--><b><!-- y --></b><![CDATA[<!--keep-->]]></a>");
    expect(xp(out, "count(//comment())")).toBe("0");
    expect(xp(out, "string(/a)")).toContain("<!--keep-->");
  });
  for (const slug of ["xml-validator", "xml-syntax-checker"])
    kat(C, slug, "xmllint accept/reject", async () => {
      expect(asText(await X(slug, GOOD))).toMatch(/"valid":\s*true|well-formed|^valid/i);
      for (const bad of BAD) {
        if (bad !== "<p:a/>") expect(() => sh({ "a.xml": bad }, "xmllint", ["--noout", "a.xml"]), bad).toThrow();
        const r = await X(slug, bad).then(asText, (e: Error) => `rejected ${e.message}`);
        expect(r, bad).not.toMatch(/"valid":\s*true/);
        expect(r, bad).toMatch(/rejected|"valid":\s*false|invalid/i);
      }
    });
  kat(C, "xml-canonicalization", "xmllint --c14n", async () => {
    const src =
      '<?xml version="1.0"?>\n<d b="2" a="1&#9;x" xmlns:z="urn:z" xmlns:a="urn:a"><e z:k="1" a:k="2"></e><f/>t &gt; &#13;<![CDATA[<c>]]></d>\n';
    expect((await X("xml-canonicalization", src)).replace(/\n$/, "")).toBe(c14n(src).replace(/\n$/, ""));
    expect((await X("xml-canonicalization", SRC, { comments: false })).replace(/\n$/, "")).toBe(
      sh({ "a.xml": SRC.replace("<!-- catalog -->\n", "") }, "xmllint", ["--c14n", "a.xml"]).replace(/\n$/, ""),
    );
  });
  kat(C, "xml-escape", "xmllint parses the escaped text back", async () => {
    const s = `a<b>&"c' ]]> é`;
    const out: string = (await X("xml-escape", s)).replace(/\n$/, "");
    expect(xp(`<r>${out}</r>`, "string(/r)")).toBe(s);
  });
  kat(C, "xml-unescape", "XML 1.0 predefined and numeric entities", async () => {
    expect((await X("xml-unescape", "&lt;a&gt; &amp;amp; &quot;&apos; &#65;&#x1F600;")).replace(/\n$/, "")).toBe(`<a> &amp; "' A😀`);
  });
  kat(C, "xml-cdata-generator", "xmllint", async () => {
    const s = "x ]]> y <&";
    const out: string = (await X("xml-cdata-generator", s)).trim();
    expect(xp(`<r>${out}</r>`.replace(/<r><\?xml[^>]*>/, "<r>"), "string(/r)")).toBe(s);
  });
  kat(C, "xml-cdata-extractor", "hand", async () => {
    const r = asText(await X("xml-cdata-extractor", "<r><a><![CDATA[one<]]></a><![CDATA[two]]></r>"));
    expect(r).toContain("one<");
    expect(r).toContain("two");
  });
});

describe("query and edit", () => {
  const EXPR = ["count(//book)", "string(//book[@id='b1']/price)", "sum(//price)", "//book/price/text()", "string(//book[2]/title)"];
  for (const slug of ["xpath-tester", "xpath-extractor"])
    kat(C, slug, "xmllint --xpath", async () => {
      for (const e of slug === "xpath-extractor" ? ["//book/price", "//book[@id='b1']/title", "//book[2]"] : EXPR) {
        const want = xp(SRC, e);
        const r = await X(slug, SRC, { expression: e });
        const text = asText(r);
        if (slug === "xpath-extractor") expect(c14n(`<w>${text}</w>`), e).toBe(c14n(`<w>${want}</w>`));
        else for (const line of want.split("\n")) expect(text, `${e}: ${text}`).toContain(line.startsWith("<raw>") ? "raw" : line);
      }
    });
  kat(C, "xpath-generator", "the generated path selects the first match in xmllint", async () => {
    const path: string = (await X("xpath-generator", SRC, { element: "price" })).trim();
    expect(xp(SRC, `count(${path})`)).toBe("1");
    expect(xp(SRC, `string(${path})`)).toBe("12.5");
    await expect(X("xpath-generator", SRC, { element: "nope" })).rejects.toThrow();
  });
  kat(C, "xml-element-extractor", "xmllint", async () => {
    const out = asText(await X("xml-element-extractor", SRC, { element: "price" }));
    expect(out).toContain("12.5");
    expect(out.match(/price/g)!.length).toBeGreaterThanOrEqual(2);
    expect(out).not.toContain("title");
  });
  kat(C, "xml-attribute-extractor", "xmllint", async () => {
    const out = asText(await X("xml-attribute-extractor", SRC, { attribute: "id" }));
    expect(out).toContain("b2");
    expect(out).toContain("b1");
    expect(out.indexOf("b2")).toBeLessThan(out.indexOf("b1"));
  });
  kat(C, "xml-attribute-editor", "xmllint", async () => {
    const out: string = await X("xml-attribute-editor", SRC, { element: "book", attribute: "lang", value: `k<&"` });
    expect(xp(out, `count(//book[@lang='k<&"'])`.replace(`'k<&"'`, `concat('k<&','"')`))).toBe("2");
  });
  kat(C, "xml-node-remover", "xmllint", async () => {
    const out: string = await X("xml-node-remover", SRC, { element: "price" });
    expect(xp(out, "count(//price)")).toBe("0");
    expect(xp(out, "count(//title)")).toBe("2");
  });
  kat(C, "xml-node-filter", "xmllint (direct children of the root)", async () => {
    const out: string = await X("xml-node-filter", SRC, { element: "book" });
    expect(xp(out, "count(/cat/*)")).toBe("2");
    expect(xp(out, "count(//price)")).toBe("2");
    expect(xp(out, "count(//empty)")).toBe("0");
  });
  kat(C, "xml-node-sorter", "xmllint (code-point order)", async () => {
    const out: string = await X("xml-node-sorter", '<l><i k="pear"/><i k="Apple"/><i k="fig"/></l>', { attribute: "k" });
    expect([1, 2, 3].map((i) => xp(out, `string(/l/i[${i}]/@k)`))).toEqual(["Apple", "fig", "pear"]);
  });
  kat(C, "xml-search-and-replace", "xmllint", async () => {
    const out: string = await X("xml-search-and-replace", '<a x="cat">cat <cat/> concat</a>', { search: "cat", value: "d<g" });
    expect(xp(out, "string(/a/text()[1])")).toBe("d<g ");
    expect(xp(out, "count(/a/cat)")).toBe("1");
  });
  kat(C, "xml-duplicate-remover", "xmllint", async () => {
    const out: string = await X("xml-duplicate-remover", "<l><i a='1' b='2'>x</i><i b='2' a='1'>x</i><i a='1'>x</i><i>y</i><i>y</i></l>");
    expect(xp(out, "count(/l/i)")).toBe("3");
  });
  kat(C, "xml-duplicate-element-finder", "hand count", async () => {
    const r = await X("xml-duplicate-element-finder", "<l><i>x</i><i>x</i><i>y</i></l>");
    expect(asText(r)).toMatch(/2|duplicate/i);
    expect(asText(r)).not.toContain(">y<");
  });
  kat(C, "xml-statistics-analyzer", "xmllint counts", async () => {
    const r = (await X("xml-statistics-analyzer", SRC)) as Record<string, number>;
    const flat = JSON.stringify(r);
    expect(flat).toMatch(new RegExp(`"elements":${xp(SRC, "count(//*)")}\\b`));
    expect(flat).toMatch(new RegExp(`"attributes":${Number(xp(SRC, "count(//@*)")) + 1}\\b`)); /* DOM counts the xmlns:p declaration too */
    expect(flat).toMatch(/"maxDepth":3\b/);
  });
  kat(C, "xml-merge", "xmllint (documents wrapped in <merged>)", async () => {
    const out: string = await X("xml-merge", "<l><a/></l>", { other: "<m><b/><c/></m>" });
    expect(xp(out, "count(/merged/*)")).toBe("2");
    expect(xp(out, "count(/merged/l/a)")).toBe("1");
    expect(xp(out, "count(/merged/m/*)")).toBe("2");
  });
  kat(C, "xml-diff-checker", "returns the revision for the Diff view; xmllint equality", async () => {
    const out: string = await X("xml-diff-checker", "<a><b>1</b></a>", { other: "<a><b>2</b></a>" });
    expect(noblanks(out)).toBe(noblanks("<a><b>2</b></a>"));
  });
  kat(C, "xml-semantic-comparison", "hand equivalence", async () => {
    expect((await X("xml-semantic-comparison", '<a y="2" x="1"><b/></a>', { other: "<a x='1'   y='2'><b></b></a>" })).equivalent).toBe(
      true,
    );
    expect((await X("xml-semantic-comparison", '<p:a xmlns:p="u"/>', { other: '<q:a xmlns:q="u"/>' })).equivalent).toBe(true);
    for (const other of ["<a><b>2</b></a>", "<a><b>1</b><b/></a>", '<a z="1"><b>1</b></a>'])
      expect((await X("xml-semantic-comparison", "<a><b>1</b></a>", { other })).equivalent, other).toBe(false);
  });
});

describe("conversions", () => {
  const ROWS = '<rows><row><a>x,"y"</a><b>1</b></row><row><a>=1+1</a><b>ខ្មែរ</b></row></rows>';
  const pycsv = (s: string) =>
    JSON.parse(
      sh({ "a.csv": s }, "python3", [
        "-I",
        "-c",
        "import csv,json;print(json.dumps(list(csv.reader(open('a.csv',newline='',encoding='utf-8-sig')))))",
      ]),
    );
  kat(C, "xml-to-csv", "python csv", async () => {
    expect(pycsv(await X("xml-to-csv", ROWS))).toEqual([
      ["a", "b"],
      ['x,"y"', "1"],
      ["'=1+1", "ខ្មែរ"],
    ]);
  });
  kat(C, "csv-to-xml", "xmllint", async () => {
    const out: string = await X("csv-to-xml", 'a,b\n"x,<y>",1\n"l1\nl2",&\n');
    expect(xp(out, "count(/rows/row)")).toBe("2");
    expect(xp(out, "string(/rows/row[1]/a)")).toBe("x,<y>");
    expect(xp(out, "string(/rows/row[2]/a)")).toBe("l1\nl2");
    expect(xp(out, "string(/rows/row[2]/b)")).toBe("&");
  });
  kat(C, "html-to-xml", "xmllint well-formedness", async () => {
    const out: string = await X("html-to-xml", "<p class=x>a<br>b &amp; c<input disabled></p>");
    expect(xp(out, "string(//*[local-name()='p']/@class)")).toBe("x");
    expect(xp(out, "count(//*[local-name()='br'])")).toBe("1");
    expect(xp(out, "string(//*[local-name()='p'])")).toBe("ab & c");
  });
  kat(C, "xml-to-toml", "python tomllib", async () => {
    const out: string = await X("xml-to-toml", '<cfg v="1"><name>a "b"</name><port>80</port></cfg>');
    const got = sh({ "a.toml": out }, "python3", ["-I", "-c", "import tomllib,json;print(json.dumps(tomllib.load(open('a.toml','rb'))))"]);
    expect(got).toContain('"a \\"b\\""');
    expect(got).toContain('"80"');
  });
  kat(C, "toml-to-xml", "round trip through xml-to-toml, compared with xmllint", async () => {
    const src = '<cfg v="1"><name>a &amp; "b"</name><port>80</port></cfg>';
    const back: string = await X("toml-to-xml", await X("xml-to-toml", src));
    expect(noblanks(back)).toBe(noblanks(src));
    await expect(X("toml-to-xml", "name = 1")).rejects.toThrow();
  });
  kat(C, "xml-to-plain-text", "xmllint string()", async () => {
    const out: string = await X("xml-to-plain-text", "<a><b>one &amp; two</b> <c><![CDATA[<3]]></c></a>");
    expect(out.replace(/\s+/g, " ").trim()).toBe("one & two <3");
  });
  kat(C, "xml-to-sql", "executed in sqlite3", async () => {
    const out: string = await X(
      "xml-to-sql",
      "<rows><row><id>1</id><name>O'Brien</name></row><row><id>2</id><name>b;c</name></row></rows>",
      { table: "t" },
    );
    const create = /CREATE TABLE/i.test(out) ? "" : "CREATE TABLE t(id,name);\n";
    const got = JSON.parse(
      sh({ "a.sql": `${create}${out.replace(/\bE'/g, "'")}\nSELECT id,name FROM t;\n` }, "sh", ["-c", "sqlite3 -json :memory: < a.sql"]),
    );
    expect(got.map((r: any) => [String(r.id), r.name])).toEqual([
      ["1", "O'Brien"],
      ["2", "b;c"],
    ]);
  });
  kat(C, "xml-to-html", "DOM parse; markup stays text", async () => {
    const out: string = await X("xml-to-html", "<rows><row><a>&lt;script&gt;alert(1)&lt;/script&gt;</a><b>2</b></row></rows>");
    const d = new DOMParser().parseFromString(out, "text/html");
    expect(d.querySelectorAll("script")).toHaveLength(0);
    expect([...d.querySelectorAll("th")].map((x) => x.textContent)).toEqual(["a", "b"]);
    expect([...d.querySelectorAll("td")].map((x) => x.textContent)).toEqual(["<script>alert(1)</script>", "2"]);
  });
  for (const [slug, root] of [["xml-to-java", "Root"]] as const)
    kat(
      C,
      slug,
      "javac compile",
      async () => {
        const out: string = await X(slug, '<cfg v="1"><name>a</name><item><k>1</k></item><item><k>2</k></item></cfg>', { rootName: root });
        sh({ [`${root}.java`]: out }, "javac", ["-d", "o", `${root}.java`]);
      },
      120000,
    );
  kat(C, "xml-to-python", "python3 executes", async () => {
    const out: string = await X("xml-to-python", "<cfg><name>a</name></cfg>", { rootName: "Root" });
    sh({ "m.py": out }, "python3", ["m.py"]);
    expect(out).toContain("name");
  });
});

describe("validators, generators, protocols", () => {
  const DTD = "<!ELEMENT a (b, c)><!ELEMENT b (#PCDATA)><!ELEMENT c EMPTY><!ATTLIST a id CDATA #REQUIRED>";
  const lint = (files: Record<string, string>, args: string[]) => {
    try {
      sh(files, "xmllint", [...args, "--noout", "a.xml"]);
      return true;
    } catch {
      return false;
    }
  };
  const valid = (r: unknown) => !/"valid":\s*false|invalid|error/i.test(asText(r)) || /"valid":\s*true/.test(asText(r));
  kat(C, "xml-dtd-validator", "xmllint --dtdvalid", async () => {
    for (const doc of [
      '<a id="1"><b>x</b><c/></a>',
      '<a id="1"><b/><b/><c/></a>',
      "<a><b/><c/></a>",
      '<a id="1"><c/></a>',
      '<a id="1"><c/><b/></a>',
      '<a id="1"><b/><c>x</c></a>',
      '<a id="1" z="1"><b/><c/></a>',
      '<a id="1">t<b/><c/></a>',
    ]) {
      const want = lint({ "a.xml": doc, "a.dtd": DTD }, ["--dtdvalid", "a.dtd"]);
      const got = await X("xml-dtd-validator", doc, { dtd: DTD }).then(valid, () => false);
      expect(got, doc).toBe(want);
    }
  });
  const XSD =
    '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="a"><xs:complexType><xs:sequence><xs:element name="n" type="xs:int"/><xs:element name="d" type="xs:boolean" minOccurs="0"/></xs:sequence><xs:attribute name="id" type="xs:integer" use="required"/></xs:complexType></xs:element></xs:schema>';
  const DOCS = [
    '<a id="1"><n>5</n></a>',
    '<a id="1"><n>5</n><d>true</d></a>',
    '<a id="x"><n>5</n></a>',
    "<a><n>5</n></a>",
    '<a id="1"><n>x</n></a>',
    '<a id="1"><n>2147483648</n></a>',
    '<a id="1"><n>5</n><d>maybe</d></a>',
    '<a id="1"><d>1</d></a>',
    '<a id="1"><n>5</n><n>6</n></a>',
  ];
  kat(C, "xml-schema-xsd-validator", "xmllint --schema", async () => {
    for (const doc of DOCS) {
      const want = lint({ "a.xml": doc, "a.xsd": XSD }, ["--schema", "a.xsd"]);
      const got = await X("xml-schema-xsd-validator", doc, { schema: XSD }).then(valid, () => false);
      expect(got, doc).toBe(want);
    }
  });
  kat(C, "xml-schema-xsd-generator", "xmllint validates the source against the generated XSD", async () => {
    const src = '<a id="1"><i><n>x</n></i><i><n>y</n></i><e/></a>';
    const xsd: string = await X("xml-schema-xsd-generator", src);
    expect(lint({ "a.xml": src, "a.xsd": xsd }, ["--schema", "a.xsd"])).toBe(true);
    expect(lint({ "a.xml": "<a><zzz/></a>", "a.xsd": xsd }, ["--schema", "a.xsd"])).toBe(false);
  });
  kat(C, "xml-dtd-generator", "xmllint validates the source against the generated DTD", async () => {
    const src = '<a id="1"><i><n>x</n></i><i><n>y</n></i><e/></a>';
    const dtd: string = await X("xml-dtd-generator", src);
    expect(lint({ "a.xml": src, "a.dtd": dtd }, ["--dtdvalid", "a.dtd"])).toBe(true);
    expect(lint({ "a.xml": '<a id="1"><zzz/></a>', "a.dtd": dtd }, ["--dtdvalid", "a.dtd"])).toBe(false);
  });
  kat(C, "xml-sample-generator-from-xsd", "xmllint validates the sample", async () => {
    const simple =
      '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="a"><xs:complexType><xs:sequence><xs:element name="n" type="xs:int"/><xs:element name="d" type="xs:boolean"/></xs:sequence></xs:complexType></xs:element></xs:schema>';
    const doc: string = await X("xml-sample-generator-from-xsd", simple);
    expect(lint({ "a.xml": doc, "a.xsd": simple }, ["--schema", "a.xsd"]), doc).toBe(true);
    await expect(X("xml-sample-generator-from-xsd", XSD)).rejects.toThrow();
  });
  kat(C, "xml-sample-generator-from-dtd", "xmllint validates the sample", async () => {
    const simple = "<!ELEMENT a (b, c)><!ELEMENT b (#PCDATA)><!ELEMENT c EMPTY>";
    const doc: string = await X("xml-sample-generator-from-dtd", simple, { root: "a" });
    expect(lint({ "a.xml": doc, "a.dtd": simple }, ["--dtdvalid", "a.dtd"]), doc).toBe(true);
    await expect(X("xml-sample-generator-from-dtd", "<!ELEMENT a (b+)><!ELEMENT b EMPTY>", { root: "a" })).rejects.toThrow();
  });
  const XSL =
    '<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"><xsl:output method="xml" omit-xml-declaration="yes"/><xsl:template match="/"><r><xsl:for-each select="cat/book"><p><xsl:value-of select="price"/></p></xsl:for-each></r></xsl:template></xsl:stylesheet>';
  kat(C, "xslt-transformer", "xsltproc", async () => {
    const want = sh({ "a.xml": SRC, "s.xsl": XSL }, "xsltproc", ["s.xsl", "a.xml"]);
    expect(noblanks(await X("xslt-transformer", SRC, { stylesheet: XSL }))).toBe(noblanks(want));
  });
  kat(C, "xml-rpc-request-generator", "python xmlrpc.client loads", async () => {
    const out: string = await X("xml-rpc-request-generator", '[1, "a<b", true, {"k": 2.5}, [null]]', { method: "m.sum" }).catch(async () =>
      X("xml-rpc-request-generator", '[1, "a<b", true, {"k": 2.5}]', { method: "m.sum" }),
    );
    const got = sh({ "a.xml": out }, "python3", [
      "-I",
      "-c",
      "import xmlrpc.client,json;p,m=xmlrpc.client.loads(open('a.xml','rb').read(),use_builtin_types=True);print(json.dumps([m,p]))",
    ]);
    expect(JSON.parse(got)[0]).toBe("m.sum");
    expect(JSON.parse(got)[1].slice(0, 4)).toEqual([1, "a<b", true, { k: 2.5 }]);
  });
  kat(C, "xml-rpc-response-parser", "python xmlrpc.client dumps", async () => {
    const xml = sh({}, "python3", [
      "-I",
      "-c",
      "import xmlrpc.client;print(xmlrpc.client.dumps(({'n':3,'s':'x<y','l':[True,1.5]},),methodresponse=True))",
    ]);
    const r = asText(await X("xml-rpc-response-parser", xml)).replace(/\\"/g, '"');
    for (const s of ['"n"', "3", "x<y", "true", "1.5"]) expect(r).toContain(s);
  });
  kat(C, "xml-sensitive-data-masking", "xmllint", async () => {
    const out: string = await X(
      "xml-sensitive-data-masking",
      '<u password="p1"><token>t1</token><name>n</name><api><secret>s1</secret></api></u>',
      { names: "password,token,secret", value: "[redacted]" },
    );
    expect(xp(out, "string(/u/@password)")).toBe("[redacted]");
    expect(xp(out, "string(//token)")).toBe("[redacted]");
    expect(xp(out, "string(//secret)")).toBe("[redacted]");
    expect(xp(out, "string(//name)")).toBe("n");
    expect(out).not.toMatch(/p1|t1|s1/);
  });
  kat(C, "xml-xxe-risk-analyzer", "hand classification", async () => {
    const bad = asText(
      await X("xml-xxe-risk-analyzer", '<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>').catch((e: Error) => e.message),
    );
    const good = asText(await X("xml-xxe-risk-analyzer", "<a/>"));
    expect(bad).toMatch(/DOCTYPE|ENTITY|external|XXE/i);
    expect(good).not.toEqual(bad);
    expect(good).not.toContain("passwd");
  });
  kat(C, "xml-digital-signature-generator", "node:crypto verifies the RSA signature over xmllint canonical bytes", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    const signed: string = await X("xml-digital-signature-generator", "<d><v>1</v></d>", { privateKey, signatureAlgorithm: "rsa" });
    const sig = xp(signed, "string(//*[local-name()='SignatureValue'])").replace(/\s/g, "");
    const info = /<((?:\w+:)?SignedInfo)[\s\S]*?<\/\1>/.exec(signed)![0];
    const ns = /xmlns(?::\w+)?="http:\/\/www\.w3\.org\/2000\/09\/xmldsig#"/.exec(signed)![0];
    const standalone = info.includes("xmlns") ? info : info.replace(/^<([\w:]+)/, `<$1 ${ns}`);
    expect(createVerify("RSA-SHA256").update(c14n(standalone)).verify(createPublicKey(publicKey), sig, "base64"), signed).toBe(true);
    const check = async (x: string) =>
      asText(await X("xml-digital-signature-validator", x, { publicKey }).catch((e: Error) => `rejected ${e.message}`));
    expect(await check(signed)).toMatch(/"valid":\s*true|^Valid|signature is valid/i);
    expect(await check(signed.replace("<v>1</v>", "<v>2</v>"))).toMatch(/rejected|"valid":\s*false|invalid/i);
  });
  kat(C, "xml-digital-signature-validator", "signature produced then tampered (node key)", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    const other = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    const signed: string = await X("xml-digital-signature-generator", "<d><v>1</v></d>", { privateKey, signatureAlgorithm: "rsa" });
    const check = async (x: string, k = publicKey) =>
      asText(await X("xml-digital-signature-validator", x, { publicKey: k }).catch((e: Error) => `rejected ${e.message}`));
    expect(await check(signed)).toMatch(/"valid":\s*true/);
    expect(await check(signed.replace("<v>1</v>", "<v>2</v>"))).toMatch(/rejected|"valid":\s*false/);
    expect(await check(signed, other.publicKey)).toMatch(/rejected|"valid":\s*false/);
  });
  for (const slug of ["xml-encryption", "xml-decryption"])
    kat(C, slug, "encrypt/decrypt round trip + xmllint", async () => {
      const key = "07".repeat(32);
      const enc: string = await X("xml-encryption", "<d><v>secret-value</v></d>", { encryptionKey: key });
      expect(enc).not.toContain("secret-value");
      sh({ "a.xml": enc }, "xmllint", ["--noout", "a.xml"]);
      expect(c14n(await X("xml-decryption", enc, { encryptionKey: key }))).toBe(c14n("<d><v>secret-value</v></d>"));
      await expect(X("xml-decryption", enc, { encryptionKey: "08".repeat(32) })).rejects.toThrow();
    });
});
