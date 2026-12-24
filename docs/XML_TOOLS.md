# XML Tools

XML Tools is the `xml-tools` subcategory in Developer Tools. The manifest defines the presentation order, names, and groups. The database has 104 new client-side definitions and links the existing XML/JSON converters into the conversion group.

| Group                   | New | Linked |
| ----------------------- | --: | -----: |
| Formatting & Editing    |  10 |      0 |
| Validation & Analysis   |  10 |      0 |
| Conversion              |  19 |      2 |
| Query & Transformation  |  12 |      0 |
| Generation              |  12 |      0 |
| Comparison & Processing |  11 |      0 |
| Security                |   8 |      0 |
| API & Integration       |  12 |      0 |
| Learning & References   |  10 |      0 |

The Security group uses `xml-security` in V59. The manifest says `security`, which V57 already assigned to Nginx. The existing database constraint reserves each category slug globally.

## Implementation

The workspace loads the engines under `src/tools/client/xml`. The shared core checks input budgets and rejects DTD markup before invoking the browser XML parser. The browser DOM resolves namespaces and XML character references. The workspace provides an XML tree, a highlighted XPath node list, table previews, a line diff, and reports through the existing UI kit.

The seed and option metadata come from `scripts/export-xml-specs.mjs`. Bilingual guide copy is authored per tool under `src/tools/docs/xml/guides`. The example test replays both documented inputs and compares their output to the recorded engine results. Run the manifest generator first. V59 derives `READY` from the generated browser manifest and records stable `xml_001` through `xml_104` codes. Set the two existing converters' options on their original tool pages. The links retain those tool identities and their existing JSON mapping.

No dependencies were added. The engines reuse the browser DOM, XPath, WebCrypto, and `DecompressionStream`. ExcelJS and JSZip handle workbook data after an archive size check. The YAML interchange uses the bounded YAML Tools core and the TOML interchange uses smol-toml. Both reuse the XML ordered-event mapping. Their definitions remain in XML Tools and V60 links them into YAML Tools. Model generation delegates to the existing JSON renderers. XML-generated Java sets the renderer to emit a single Java file without Jackson annotations. XML-generated Kotlin uses plain data classes without Gson annotations.

## Input handling and interoperability

- The XML parser caps input at 200,000 UTF-16 code units, 12,000 markup constructs, and 64 levels of nesting. Pasted XML has already been decoded. The encoding checker reports the declared encoding and leading BOM character when available.
- XML/YAML and XML/TOML use ordered events to carry namespace declarations, attributes, character data, comments, and processing instructions. Parser normalization can change raw entity spelling and line endings. CSV, Excel, HTML tables, and SQL project repeated flat records and omit surrounding markup. CSV protection changes formula-like cell text when enabled. SQL is generated for PostgreSQL.
- Excel import reads the first worksheet and expects unique XML names in its header row. It rejects formulas and caps the ZIP at 2 MiB compressed and 8 MiB expanded. Styles and additional sheets are omitted.
- The XSD and DTD tools display their supported and excluded constructs in the workspace and in the guides. XSD validation supports unnamespaced inline elements, selected built-in types, bounded sequence or choice declarations, and basic attributes. The separate text-level DTD parser supports ELEMENT and CDATA ATTLIST declarations without resolving entities. XSD 1.1 assertions, imported schemas, full DTD grammars, and external references require separate processors. Inference produces starter declarations from observed markup. Unsupported constructs produce named diagnostics.
- XPath testing uses browser XPath 1.0. XQuery supports local paths, count and single-variable FLWOR. XSLT supports one local XSLT 1.0 root template with literal XML, value-of, text, if and for-each. The workspace lists the supported syntax and unsupported constructs. XQuery 3.1 modules and general XSLT stylesheets are outside those profiles.
- Canonicalization applies inclusive C14N 1.0 to the entire DTD-free input. XMLDSig uses an enveloped whole-document profile with SHA-256, inclusive C14N, and RSA or P-256 ECDSA. The validator uses a separately trusted public key and rejects remote references, extra signatures, and unsupported transforms. Certificate-chain validation is outside the profile.
- XML Encryption 1.1 uses WebCrypto AES-256-GCM with an out-of-band raw key. The inline CipherValue carries base64 of the 12-byte IV followed by ciphertext and a 16-byte tag. The tool caps encryption input at 140,000 UTF-8 bytes and authenticates before revealing plaintext.
- Risk analysis reports lexical indicators. Masking targets named elements and attributes. The sanitizer strips processing instructions and selected active elements and attributes. Downstream XML consumers still need vocabulary-specific validation.
- SOAP testing generates a shell-quoted curl command for local execution and accepts a pasted response. Browser access to arbitrary endpoints is subject to CORS. SOAP, WSDL, RSS, Atom, sitemap, and SVG checks cover the structural profiles described in the tool guides. The offline reference tools give searchable bilingual summaries with links to the normative standards.

## Primary specifications

[XML 1.0](https://www.w3.org/TR/xml/) · [Namespaces in XML](https://www.w3.org/TR/xml-names/) · [XPath 1.0](https://www.w3.org/TR/1999/REC-xpath-19991116/) · [XPath and XQuery Functions and Operators 3.1](https://www.w3.org/TR/xpath-functions/) · [XQuery 3.1](https://www.w3.org/TR/xquery-31/) · [XSLT 3.0](https://www.w3.org/TR/xslt-30/) · [XSD 1.1 datatypes](https://www.w3.org/TR/xmlschema11-2/)

[Canonical XML 1.0](https://www.w3.org/TR/2001/REC-xml-c14n-20010315) · [XML Encryption 1.1](https://www.w3.org/TR/xmlenc-core1/) · [XML Signature 1.1](https://www.w3.org/TR/xmldsig-core1/) · [SOAP 1.2](https://www.w3.org/TR/soap12-part1/) · [WSDL 1.1](https://www.w3.org/TR/wsdl.html) · [WSDL 2.0](https://www.w3.org/TR/wsdl20/)

[XML-RPC](https://xmlrpc.com/spec.md) · [RSS 2.0](https://www.rssboard.org/rss-specification) · [Atom RFC 4287](https://www.rfc-editor.org/rfc/rfc4287) · [Sitemaps protocol](https://www.sitemaps.org/protocol.html)
