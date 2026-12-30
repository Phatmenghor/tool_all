/* Bilingual guide inputs are shared because their file syntax is the same in both locales. */
export interface ConversionSample {
  source: string;
  options?: Record<string, unknown>;
  workbook?: { sheets: { name: string; rows: (string | number | boolean)[][] }[] };
}

const sample = (source: string, options?: Record<string, unknown>): ConversionSample => ({ source, options });
const models = ["java", "typescript", "python", "c-sharp", "kotlin", "go", "php"];
const basicModel = "name: tea\nprice: 2.5\ninStock: true\n";
const advancedModel = "product-id: 12\nname: 'Tea: Citrus'\nlabels: [cold, seasonal]\nsupplier:\n  city: Phnom Penh\n  active: true\n";
const basicTable = "- sku: A01\n  qty: 2\n- sku: B02\n  qty: 3\n";
const advancedTable = "- sku: A01\n  name: 'Tea | Citrus'\n  qty: null\n- sku: B02\n  name: '=1+1'\n  qty: 2\n";

export const conversionSamples: Record<string, ConversionSample> = {
  "yaml-to-json": sample(basicModel),
  "json-to-yaml": sample('{"name":"tea","price":2.5,"inStock":true}'),
  "xml-to-yaml": sample('<order id="A01"><item>Tea &amp; Rice</item></order>'),
  "yaml-to-xml": sample("events:\n  - kind: open\n    name: item\n  - kind: text\n    value: Tea & Rice\n  - kind: close"),
  "yaml-to-csv": sample(basicTable),
  "csv-to-yaml": sample("sku,qty\nA01,2\nB02,3\n"),
  "yaml-to-toml": sample("service:\n  name: web\n  port: 8080\n"),
  "toml-to-yaml": sample('[service]\nname = "web"\nport = 8080\n'),
  "yaml-to-excel": sample(basicTable),
  "excel-to-yaml": {
    source: "",
    workbook: {
      sheets: [
        {
          name: "Orders",
          rows: [
            ["sku", "qty"],
            ["A01", 2],
          ],
        },
      ],
    },
  },
  "yaml-to-properties": sample("server:\n  port: 8080\n  host: localhost\n"),
  "properties-to-yaml": sample("server.port=8080\nserver.host=localhost\n"),
  "yaml-to-env": sample('APP_NAME: "Tea Shop"\nPORT: 8080\n'),
  "env-to-yaml": sample('APP_NAME="Tea Shop"\nPORT=8080\n'),
  "yaml-to-ini": sample("app: storefront\nserver:\n  port: 8080\n  host: localhost\n"),
  "ini-to-yaml": sample("app=storefront\n\n[server]\nport=8080\nhost=localhost\n"),
  "yaml-to-sql": sample(basicTable),
  "yaml-to-markdown": sample(basicTable),
  ...Object.fromEntries(models.map((language) => [`yaml-to-${language}`, sample(basicModel)])),
};

export const advancedConversionSamples: Record<string, ConversionSample> = {
  "yaml-to-json": sample("# marks release\n---\nfeature: on\n---\nfeature: off\n", { version: "1.2", sortKeys: true, indent: "4" }),
  "json-to-yaml": sample('{"flags":["on","yes"],"message":"tea\\n- rice","limit":9007199254740993}', {
    version: "1.2",
    indent: "4",
    sortKeys: true,
  }),
  "xml-to-yaml": sample('<t:order xmlns:t="urn:shop"><!-- note --><![CDATA[tea & rice]]></t:order>'),
  "yaml-to-xml": sample("events:\n  - kind: open\n    name: memo\n  - kind: cdata\n    value: Tea & Rice\n  - kind: close"),
  "yaml-to-csv": sample(advancedTable, { delimiter: "semicolon", protect: true }),
  "csv-to-yaml": sample("sku;qty;available\nA01;2;true\nB02;3;false\n", { delimiter: "semicolon", autoTypes: true }),
  "yaml-to-toml": sample("service:\n  port: 8080\n  peers: [alpha, beta]\nlogging:\n  enabled: true\n"),
  "toml-to-yaml": sample('released = 2024-04-12\nbuild = 9007199254740993\n\n[[service]]\nname = "web"\n'),
  "yaml-to-excel": sample(advancedTable),
  "excel-to-yaml": {
    source: "",
    options: { sheet: 2, header: false },
    workbook: {
      sheets: [
        { name: "Summary", rows: [["Orders", 2]] },
        {
          name: "Orders",
          rows: [
            ["A01", 2],
            ["B02", 3],
          ],
        },
      ],
    },
  },
  "yaml-to-properties": sample("paths:\n  - 'a=b'\n  - 'tea: # citrus'\nmessage: |-\n  line one\n  line two\n"),
  "properties-to-yaml": sample("server.port=8080\nmessage=tea\\nline two\nfeature.enabled=true\n", { autoTypes: true }),
  "yaml-to-env": sample('APP:\n  PROFILE: production\n  QUERY: "tea: # citrus"\nSIGN: "$HOME"\n'),
  "env-to-yaml": sample('export PORT=8080\n# development flag\nACTIVE=true\nBASE="/srv/tea shop"\n', { autoTypes: true }),
  "yaml-to-ini": sample('logging:\n  level: warning\n  pattern: "tea: citrus #2024"\n'),
  "ini-to-yaml": sample('[server]\nport=8080\npriority=2\nmessage="tea: # citrus"\n', { autoTypes: true }),
  "yaml-to-sql": sample(advancedTable, { table: "tea inventory" }),
  "yaml-to-markdown": sample(advancedTable),
  ...Object.fromEntries(models.map((language) => [`yaml-to-${language}`, sample(advancedModel, { rootName: "Product" })])),
};
