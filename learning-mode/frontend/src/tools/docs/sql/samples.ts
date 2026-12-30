/* Runnable basic and advanced fixtures for every SQL engine so docs and tests verify real engine outputs. */
import { SQL_TOOLS } from "@/tools/client/sql";
import { SQL_REFERENCE_ENTRIES } from "@/tools/client/sql/reference";

export interface SqlSampleFixture {
  source?: string;
  options?: Record<string, unknown>;
}

const SHOP_DDL = `CREATE TABLE customers (
  id BIGINT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE orders (
  id BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_orders_customer ON orders (customer_id);`;

const SHOP_DDL_V2 = `CREATE TABLE customers (
  id BIGINT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(32),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE orders (
  id BIGINT PRIMARY KEY,
  customer_id BIGINT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  total_amount NUMERIC(14,2) NOT NULL CHECK (total_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE invoices (
  id BIGINT PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id),
  issued_at DATE NOT NULL
);

CREATE INDEX idx_orders_customer ON orders (customer_id);
CREATE INDEX idx_orders_status ON orders (status);`;

const SAMPLE_SELECT = `SELECT c.id, c.full_name, SUM(o.total_amount) AS revenue
FROM customers c
INNER JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'paid'
GROUP BY c.id, c.full_name
ORDER BY revenue DESC
LIMIT 20;`;

const SAMPLE_INSERT = `INSERT INTO customers (id, email, full_name)
VALUES
  (1, 'sokha@example.com', 'Sokha Chan'),
  (2, 'dara@example.com', 'Dara Ly');`;

const PG_PLAN_JSON = JSON.stringify([
  {
    Plan: {
      "Node Type": "Sort",
      "Startup Cost": 42.1,
      "Total Cost": 45.8,
      "Plan Rows": 1500,
      "Actual Rows": 1520,
      "Actual Total Time": 12.4,
      "Actual Loops": 1,
      "Sort Space Type": "Memory",
      Plans: [
        {
          "Node Type": "Seq Scan",
          "Relation Name": "orders",
          "Startup Cost": 0,
          "Total Cost": 31.0,
          "Plan Rows": 1500,
          "Actual Rows": 1520,
          "Actual Total Time": 4.2,
          "Actual Loops": 1,
        },
      ],
    },
    "Planning Time": 0.45,
    "Execution Time": 13.1,
  },
]);

const MYSQL_PLAN_JSON = JSON.stringify({
  query_block: {
    select_id: 1,
    ordering_operation: {
      using_filesort: true,
      table: { table_name: "orders", access_type: "ALL", rows_examined_per_scan: 4200, filtered: "25.00" },
    },
  },
});

const ORACLE_PLAN_TEXT = `Plan hash value: 2748192012
----------------------------------------------------------------------------
| Id  | Operation          | Name   | Rows  | Bytes | Cost (%CPU)| Time     |
----------------------------------------------------------------------------
|   0 | SELECT STATEMENT   |        |   500 | 24000 |    18   (0)| 00:00:01 |
|   1 |  TABLE ACCESS FULL | ORDERS |   500 | 24000 |    18   (0)| 00:00:01 |
----------------------------------------------------------------------------`;

const MSSQL_PLAN_XML = `<ShowPlanXML><RelOp PhysicalOp="Table Scan" LogicalOp="Table Scan" EstimateRows="2500" EstimatedTotalSubtreeCost="1.42" /></ShowPlanXML>`;

/** Explicit basic/advanced fixtures for text-driven or specialized SQL tools. */
export const EXPLICIT_SQL_SAMPLES: Record<string, readonly [basic: SqlSampleFixture, advanced: SqlSampleFixture]> = {
  "sql-formatter": [
    {
      source: "select id, email from users where active = true order by id desc;",
      options: { dialect: "postgresql", keywordCase: "upper", indent: "2" },
    },
    {
      source:
        "with paid as (select customer_id, sum(total) s from orders where status = 'paid' group by customer_id) select * from paid where s > 100;",
      options: { dialect: "mysql", keywordCase: "upper", indent: "4" },
    },
  ],
  "json-to-sql": [
    {
      source: '[{"id":1,"email":"sokha@example.com","active":true}]',
      options: { statement: "insert", dialect: "postgresql", table: "users" },
    },
    {
      source: '[{"id":1,"email":"sokha@example.com","total":89.5}]',
      options: { statement: "create", dialect: "mysql", table: "users", primaryKey: "id" },
    },
  ],
  "csv-to-sql-inserts": [
    {
      source: "id,email,name\n1,sokha@example.com,Sokha\n2,dara@example.com,Dara",
      options: { tableName: "users", dialect: "postgres", createTable: true },
    },
    {
      source: "sku,price,in_stock\nKB-01,89.5,true\nDK-02,65,false",
      options: { tableName: "products", dialect: "mysql", createTable: false },
    },
  ],
  "sql-minifier": [
    { source: `-- Fetch paid orders\n${SAMPLE_SELECT}`, options: { dialect: "postgresql", keepComments: false } },
    { source: `/* billing report */\n${SAMPLE_SELECT}`, options: { dialect: "mysql", keepComments: true } },
  ],
  "sql-editor": [
    { source: "select id, email from customers where id = 1;", options: { dialect: "postgresql", indent: 2, formatOnRun: true } },
    { source: SAMPLE_SELECT, options: { dialect: "sqlite", indent: 4, formatOnRun: true } },
  ],
  "sql-viewer": [
    { source: SAMPLE_SELECT, options: { dialect: "postgresql" } },
    { source: `${SHOP_DDL}\n\n${SAMPLE_INSERT}`, options: { dialect: "postgresql" } },
  ],
  "sql-syntax-highlighter": [
    { source: "SELECT id, email FROM customers WHERE status = 'active';", options: { dialect: "postgresql", includeWhitespace: false } },
    { source: "SELECT `id`, `price` FROM `products` WHERE `price` >= 50;", options: { dialect: "mysql", includeWhitespace: true } },
  ],
  "sql-comment-remover": [
    {
      source: "-- lead comment\nSELECT /*+ INDEX(o) */ id FROM orders o; /* tail */",
      options: { dialect: "postgresql", keepHints: false },
    },
    { source: "-- lead comment\nSELECT /*+ INDEX(o) */ id FROM orders o; /* tail */", options: { dialect: "oracle", keepHints: true } },
  ],
  "sql-comment-generator": [
    {
      source: "SELECT id, email FROM customers;",
      options: { dialect: "postgresql", style: "header", author: "dba", purpose: "Customer export" },
    },
    {
      source: `${SAMPLE_SELECT}\nDELETE FROM sessions WHERE expired = TRUE;`,
      options: { dialect: "mysql", style: "line", author: "ops", purpose: "Nightly report" },
    },
  ],
  "sql-indentation-fixer": [
    { source: "SELECT id,\nemail\n   FROM customers\n WHERE id > 0;", options: { dialect: "postgresql", indent: 2, useTabs: false } },
    { source: SAMPLE_SELECT, options: { dialect: "sqlserver", indent: 4, useTabs: true } },
  ],
  "sql-keyword-case-converter": [
    { source: "select id, full_name from customers where active = true;", options: { dialect: "postgresql", keywordCase: "upper" } },
    { source: "SELECT id, full_name FROM customers WHERE active = TRUE;", options: { dialect: "postgresql", keywordCase: "lower" } },
  ],
  "sql-query-splitter": [
    { source: "SELECT 1;\nSELECT 'a;b' AS literal;", options: { dialect: "postgresql", includeEmpty: false } },
    { source: `${SHOP_DDL}\n\n${SAMPLE_INSERT}`, options: { dialect: "postgresql", includeEmpty: false } },
  ],
  "sql-statement-extractor": [
    { source: `${SHOP_DDL}\n\n${SAMPLE_INSERT}\n\n${SAMPLE_SELECT}`, options: { dialect: "postgresql", statementType: "SELECT" } },
    { source: `${SHOP_DDL}\n\n${SAMPLE_INSERT}\n\n${SAMPLE_SELECT}`, options: { dialect: "postgresql", statementType: "CREATE" } },
  ],
  "sql-syntax-validator": [
    { source: SAMPLE_SELECT, options: { dialect: "postgresql", version: "17" } },
    { source: "SELECT id, name FROM orders WHERE total_amount > 100 ORDER BY id DESC;", options: { dialect: "mysql", version: "8.4" } },
  ],
  "sql-query-analyzer": [
    { source: SAMPLE_SELECT, options: { dialect: "postgresql" } },
    {
      source:
        "WITH paid AS (SELECT id, customer_id, total_amount FROM orders WHERE status = 'paid') SELECT c.full_name, ROW_NUMBER() OVER (ORDER BY p.total_amount DESC) AS rn FROM paid p JOIN customers c ON c.id = p.customer_id;",
      options: { dialect: "postgresql" },
    },
  ],
  "sql-linter": [
    {
      source: "select * from orders limit 10;",
      options: { dialect: "postgresql", enforceUppercaseKeywords: true, forbidSelectStar: true },
    },
    { source: "DELETE FROM sessions;", options: { dialect: "mysql", enforceUppercaseKeywords: true, forbidSelectStar: true } },
  ],
  "sql-statement-analyzer": [
    { source: `${SAMPLE_SELECT}\nUPDATE orders SET status = 'archived' WHERE id = 1;`, options: { dialect: "postgresql" } },
    { source: "BEGIN;\nDROP TABLE old_logs;\nCOMMIT;", options: { dialect: "postgresql" } },
  ],
  "sql-table-reference-extractor": [
    { source: SAMPLE_SELECT, options: { dialect: "postgresql" } },
    {
      source: "INSERT INTO audit_log (order_id) SELECT o.id FROM billing.orders o JOIN billing.customers c ON c.id = o.customer_id;",
      options: { dialect: "postgresql" },
    },
  ],
  "sql-column-reference-extractor": [
    { source: SAMPLE_SELECT, options: { dialect: "postgresql" } },
    {
      source: "UPDATE orders SET status = 'shipped', updated_at = CURRENT_TIMESTAMP WHERE customer_id = 7;",
      options: { dialect: "postgresql" },
    },
  ],
  "sql-dependency-analyzer": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    {
      source: `${SHOP_DDL_V2}\nCREATE VIEW v_paid_orders AS SELECT o.id, c.email FROM orders o JOIN customers c ON c.id = o.customer_id;`,
      options: { dialect: "postgresql" },
    },
  ],
  "sql-data-type-validator": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    { source: "CREATE TABLE items (id INT PRIMARY KEY, payload JSONB, label VARCHAR);", options: { dialect: "mysql" } },
  ],
  "sql-constraint-validator": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    {
      source: "CREATE TABLE orphan_orders (order_id BIGINT, customer_id BIGINT REFERENCES missing_customers(id));",
      options: { dialect: "postgresql" },
    },
  ],
  "sql-schema-validator": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    { source: SHOP_DDL_V2, options: { dialect: "postgresql" } },
  ],
  "sql-query-complexity-analyzer": [
    { source: "SELECT id, email FROM customers WHERE id = 1;", options: { dialect: "postgresql" } },
    {
      source:
        "WITH cte AS (SELECT id, customer_id FROM orders WHERE status = 'paid' UNION ALL SELECT id, customer_id FROM orders WHERE status = 'shipped') SELECT c.id, ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY x.id) FROM customers c JOIN cte x ON x.customer_id = c.id WHERE c.id IN (SELECT customer_id FROM orders);",
      options: { dialect: "postgresql" },
    },
  ],
  "sql-compatibility-checker": [
    {
      source: "SELECT id, email FROM customers WHERE email ILIKE '%@example.com' LIMIT 10;",
      options: { targetDialect: "mysql", targetVersion: "8.4" },
    },
    {
      source: "INSERT INTO products (sku, price) VALUES ('A1', 10) ON CONFLICT (sku) DO UPDATE SET price = EXCLUDED.price RETURNING id;",
      options: { targetDialect: "oracle", targetVersion: "19c" },
    },
  ],
  "sql-to-json": [
    { source: SAMPLE_INSERT, options: { dialect: "postgresql", indent: 2 } },
    { source: SHOP_DDL, options: { dialect: "postgresql", indent: 2 } },
  ],
  "sql-to-xml": [
    { source: SAMPLE_INSERT, options: { dialect: "postgresql", rootElement: "export" } },
    { source: SHOP_DDL, options: { dialect: "postgresql", rootElement: "schema" } },
  ],
  "sql-to-yaml": [
    { source: SAMPLE_INSERT, options: { dialect: "postgresql" } },
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
  ],
  "sql-to-csv": [
    { source: SAMPLE_INSERT, options: { dialect: "postgresql", protectFormulas: true } },
    { source: "INSERT INTO ledger (id, formula) VALUES (1, '=SUM(A1:A5)');", options: { dialect: "postgresql", protectFormulas: true } },
  ],
  "sql-to-excel": [
    { source: SAMPLE_INSERT, options: { dialect: "postgresql", protectFormulas: true } },
    { source: SHOP_DDL, options: { dialect: "postgresql", protectFormulas: true } },
  ],
  "sql-to-markdown": [
    { source: SAMPLE_INSERT, options: { dialect: "postgresql" } },
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
  ],
  "sql-to-html": [
    { source: SAMPLE_INSERT, options: { dialect: "postgresql", includeCaption: true } },
    { source: SHOP_DDL, options: { dialect: "postgresql", includeCaption: false } },
  ],
  "sql-to-java-entity": [
    { source: SHOP_DDL, options: { dialect: "postgresql", packageName: "com.acme.shop", includeJpaAnnotations: false } },
    { source: SHOP_DDL, options: { dialect: "postgresql", packageName: "com.acme.shop", includeJpaAnnotations: true } },
  ],
  "sql-to-java-dto": [
    { source: SHOP_DDL, options: { dialect: "postgresql", packageName: "com.acme.dto", suffix: "Dto" } },
    { source: SHOP_DDL, options: { dialect: "mysql", packageName: "com.acme.api", suffix: "Record" } },
  ],
  "sql-to-typescript": [
    { source: SHOP_DDL, options: { dialect: "postgresql", kind: "interface", readonly: false, camelCase: false } },
    { source: SHOP_DDL, options: { dialect: "postgresql", kind: "type", readonly: true, camelCase: true } },
  ],
  "sql-to-python-model": [
    { source: SHOP_DDL, options: { dialect: "postgresql", style: "dataclass" } },
    { source: SHOP_DDL, options: { dialect: "postgresql", style: "typeddict" } },
  ],
  "sql-to-c-sharp-model": [
    { source: SHOP_DDL, options: { dialect: "postgresql", namespace: "Acme.Shop", useRecord: false } },
    { source: SHOP_DDL, options: { dialect: "sqlserver", namespace: "Acme.Records", useRecord: true } },
  ],
  "sql-to-kotlin-model": [
    { source: SHOP_DDL, options: { dialect: "postgresql", packageName: "com.acme.model" } },
    { source: SHOP_DDL_V2, options: { dialect: "postgresql", packageName: "com.acme.v2" } },
  ],
  "sql-to-go-struct": [
    { source: SHOP_DDL, options: { dialect: "postgresql", packageName: "models" } },
    { source: SHOP_DDL_V2, options: { dialect: "mysql", packageName: "shop" } },
  ],
  "sql-to-php-model": [
    { source: SHOP_DDL, options: { dialect: "postgresql", namespace: "App\\Models" } },
    { source: SHOP_DDL_V2, options: { dialect: "mysql", namespace: "Shop\\Entity" } },
  ],
  "sql-to-dbml": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    { source: SHOP_DDL_V2, options: { dialect: "postgresql" } },
  ],
  "dbml-to-sql": [
    {
      source:
        "Table users {\n  id bigint [pk, increment]\n  email varchar(255) [not null, unique]\n}\nTable orders {\n  id bigint [pk]\n  user_id bigint [not null]\n}\nRef: orders.user_id > users.id",
      options: { dialect: "postgresql" },
    },
    { source: "Table products {\n  sku varchar(40) [pk]\n  price decimal(10,2) [not null]\n}", options: { dialect: "mysql" } },
  ],
  "sql-to-prisma-schema": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    { source: SHOP_DDL_V2, options: { dialect: "mysql" } },
  ],
  "prisma-schema-to-sql": [
    {
      source: 'model User {\n  id Int @id @default(autoincrement())\n  email String @unique\n  fullName String?\n  @@map("users")\n}',
      options: { dialect: "postgresql" },
    },
    {
      source:
        'model Invoice {\n  id BigInt @id\n  total Decimal\n  paid Boolean\n  createdAt DateTime @default(now())\n  @@map("invoices")\n}',
      options: { dialect: "mysql" },
    },
  ],
  "sql-dialect-converter": [
    {
      source: "CREATE TABLE users (id BIGSERIAL PRIMARY KEY, email VARCHAR(255) NOT NULL, active BOOLEAN DEFAULT TRUE);",
      options: { sourceDialect: "postgresql", targetDialect: "mysql", targetVersion: "8.4" },
    },
    {
      source: "SELECT id, email FROM users WHERE email ILIKE '%@example.com' LIMIT 20 OFFSET 40;",
      options: { sourceDialect: "postgresql", targetDialect: "sqlserver", targetVersion: "2022" },
    },
  ],
  "sql-sample-data-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql", rows: 3, seed: 42, locale: "en" } },
    { source: SHOP_DDL, options: { dialect: "mysql", rows: 3, seed: 99, locale: "kh" } },
  ],
  "sql-mock-data-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql", rows: 4, seed: 1337, locale: "en" } },
    { source: SHOP_DDL, options: { dialect: "sqlite", rows: 4, seed: 2026, locale: "kh" } },
  ],
  "sql-test-data-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql", seed: 77, includeEdgeCases: true } },
    { source: SHOP_DDL, options: { dialect: "mysql", seed: 88, includeEdgeCases: false } },
  ],
  "sql-insert-data-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql", rows: 3, seed: 55, locale: "en" } },
    { source: SHOP_DDL, options: { dialect: "oracle", rows: 2, seed: 66, locale: "kh" } },
  ],
  "sql-diff-checker": [
    {
      source: "SELECT id, email FROM users WHERE active = TRUE;",
      options: { other: "SELECT id, email, phone FROM users WHERE active = TRUE;", ignoreWhitespace: false },
    },
    { source: "SELECT  id,  email FROM users;", options: { other: "SELECT id, email FROM users;", ignoreWhitespace: true } },
  ],
  "sql-semantic-comparison": [
    {
      source: "select id, email from users where active = true;",
      options: { other: "SELECT id,\n  email\nFROM users\nWHERE active = TRUE;", dialect: "postgresql" },
    },
    {
      source: "SELECT id FROM users WHERE active = TRUE;",
      options: { other: "SELECT id FROM users WHERE active = FALSE;", dialect: "postgresql" },
    },
  ],
  "sql-schema-comparison": [
    { source: SHOP_DDL, options: { other: SHOP_DDL_V2, dialect: "postgresql" } },
    { source: SHOP_DDL, options: { other: SHOP_DDL, dialect: "postgresql" } },
  ],
  "sql-table-comparison": [
    { source: SHOP_DDL, options: { other: SHOP_DDL_V2, dialect: "postgresql" } },
    { source: SHOP_DDL_V2, options: { other: SHOP_DDL, dialect: "postgresql" } },
  ],
  "sql-column-comparison": [
    { source: SHOP_DDL, options: { other: SHOP_DDL_V2, dialect: "postgresql" } },
    {
      source: "CREATE TABLE items (id INT PRIMARY KEY, label VARCHAR(50));",
      options: { other: "CREATE TABLE items (id INT PRIMARY KEY, title VARCHAR(50));", dialect: "postgresql" },
    },
  ],
  "sql-index-comparison": [
    { source: SHOP_DDL, options: { other: SHOP_DDL_V2, dialect: "postgresql" } },
    { source: SHOP_DDL_V2, options: { other: SHOP_DDL, dialect: "postgresql" } },
  ],
  "sql-constraint-comparison": [
    { source: SHOP_DDL, options: { other: SHOP_DDL_V2, dialect: "postgresql" } },
    {
      source: "CREATE TABLE a (id INT PRIMARY KEY, v INT CHECK (v > 0));",
      options: { other: "CREATE TABLE a (id INT PRIMARY KEY, v INT CHECK (v >= 10));", dialect: "postgresql" },
    },
  ],
  "sql-migration-diff-generator": [
    { source: SHOP_DDL, options: { other: SHOP_DDL_V2, dialect: "postgresql", includeDestructiveDrops: false } },
    { source: SHOP_DDL_V2, options: { other: SHOP_DDL, dialect: "postgresql", includeDestructiveDrops: true } },
  ],
  "sql-schema-merge": [
    {
      source: "CREATE TABLE customers (id BIGINT PRIMARY KEY, email VARCHAR(255));",
      options: {
        other:
          "CREATE TABLE customers (id BIGINT PRIMARY KEY, phone VARCHAR(32));\nCREATE TABLE tags (id INT PRIMARY KEY, name VARCHAR(64));",
        dialect: "postgresql",
      },
    },
    { source: SHOP_DDL, options: { other: SHOP_DDL_V2, dialect: "mysql" } },
  ],
  "sql-er-diagram-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    { source: SHOP_DDL_V2, options: { dialect: "postgresql" } },
  ],
  "sql-database-relationship-viewer": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    { source: `${SHOP_DDL_V2}\nCREATE TABLE audit_events (id BIGINT PRIMARY KEY, payload TEXT);`, options: { dialect: "postgresql" } },
  ],
  "sql-database-dictionary-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql", format: "markdown" } },
    { source: SHOP_DDL, options: { dialect: "postgresql", format: "html" } },
  ],
  "sql-schema-documentation-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql", title: "Shop Schema" } },
    { source: SHOP_DDL_V2, options: { dialect: "mysql", title: "Shop Schema v2" } },
  ],
  "database-normalization-analyzer": [
    {
      source:
        "CREATE TABLE order_lines (order_id BIGINT, product_id BIGINT, product_name VARCHAR(100), qty INT, PRIMARY KEY (order_id, product_id));",
      options: { dialect: "postgresql", functionalDependencies: "product_id -> product_name" },
    },
    {
      source: "CREATE TABLE contacts (id INT, phone1 VARCHAR(20), phone2 VARCHAR(20), tags TEXT[]);",
      options: { dialect: "postgresql", functionalDependencies: "" },
    },
  ],
  "database-naming-convention-checker": [
    { source: SHOP_DDL, options: { dialect: "postgresql", caseStyle: "snake_case", maxIdentifierLength: 63, requireFkPrefix: true } },
    {
      source: "CREATE TABLE BadTable (UserID INT PRIMARY KEY, FirstName VARCHAR(50));\nCREATE INDEX bad_idx ON BadTable (FirstName);",
      options: { dialect: "postgresql", caseStyle: "snake_case", maxIdentifierLength: 30, requireFkPrefix: true },
    },
  ],
  "sql-query-optimization-analyzer": [
    {
      source: "SELECT * FROM orders WHERE LOWER(status) = 'paid' AND note LIKE '%urgent%' ORDER BY RANDOM() OFFSET 5000;",
      options: { dialect: "postgresql" },
    },
    { source: SAMPLE_SELECT, options: { dialect: "postgresql" } },
  ],
  "sql-index-recommendation-tool": [
    {
      source: "SELECT id, total_amount FROM orders WHERE customer_id = 42 AND status = 'paid' ORDER BY created_at DESC;",
      options: { dialect: "postgresql" },
    },
    { source: SAMPLE_SELECT, options: { dialect: "mysql" } },
  ],
  "sql-execution-plan-analyzer": [
    { source: PG_PLAN_JSON, options: { engine: "auto" } },
    { source: MYSQL_PLAN_JSON, options: { engine: "mysql" } },
  ],
  "postgresql-explain-analyzer": [
    { source: PG_PLAN_JSON, options: {} },
    {
      source:
        "Seq Scan on orders  (cost=0.00..48.50 rows=2000 width=64) (actual time=0.02..3.45 rows=2000 loops=1)\nPlanning Time: 0.20 ms\nExecution Time: 3.70 ms",
      options: {},
    },
  ],
  "mysql-explain-analyzer": [
    { source: MYSQL_PLAN_JSON, options: {} },
    { source: "-> Sort: orders.created_at DESC (cost=412.5 rows=4200)\n    -> Table scan on orders (cost=110.2 rows=4200)", options: {} },
  ],
  "oracle-execution-plan-analyzer": [
    { source: ORACLE_PLAN_TEXT, options: {} },
    { source: "| 0 | SELECT STATEMENT | | 100 | 4800 | 5 |\n| 1 | MERGE JOIN CARTESIAN | | 100 | 4800 | 5 |", options: {} },
  ],
  "sql-server-execution-plan-analyzer": [
    { source: MSSQL_PLAN_XML, options: {} },
    {
      source: "|--Nested Loops(Inner Join)\n     |--Index Seek(OBJECT:([dbo].[orders]))\n     |--Key Lookup(OBJECT:([dbo].[orders]))",
      options: {},
    },
  ],
  "sql-slow-query-analyzer": [
    {
      source: "SELECT * FROM orders WHERE note LIKE '%express%' OFFSET 10000;",
      options: { dialect: "postgresql", observedDurationMs: 1850 },
    },
    { source: SAMPLE_SELECT, options: { dialect: "mysql", observedDurationMs: 45 } },
  ],
  "sql-join-analyzer": [
    { source: SAMPLE_SELECT, options: { dialect: "postgresql" } },
    { source: "SELECT * FROM customers CROSS JOIN products;", options: { dialect: "postgresql" } },
  ],
  "sql-subquery-analyzer": [
    {
      source:
        "SELECT id, (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) AS cnt FROM customers c WHERE c.id IN (SELECT customer_id FROM orders);",
      options: { dialect: "postgresql" },
    },
    {
      source: "SELECT c.id FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);",
      options: { dialect: "postgresql" },
    },
  ],
  "sql-query-anti-pattern-detector": [
    {
      source: "SELECT * FROM users WHERE LOWER(email) = 'a@example.com' AND id NOT IN (SELECT user_id FROM bans);",
      options: { dialect: "postgresql" },
    },
    { source: "SELECT id, email FROM users WHERE email = 'a@example.com';", options: { dialect: "postgresql" } },
  ],
  "sql-n-plus-1-query-pattern-analyzer": [
    {
      source:
        "SELECT * FROM customers WHERE id = 1;\nSELECT * FROM customers WHERE id = 2;\nSELECT * FROM customers WHERE id = 3;\nSELECT * FROM customers WHERE id = 4;",
      options: { repeatThreshold: 3 },
    },
    {
      source:
        "SELECT * FROM orders WHERE customer_id = 10;\nSELECT * FROM orders WHERE customer_id = 11;\nSELECT * FROM products WHERE id = 1;",
      options: { repeatThreshold: 2 },
    },
  ],
  "sql-index-usage-analyzer": [
    {
      source:
        "CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id BIGINT, status VARCHAR(20));\nCREATE INDEX idx_c ON orders (customer_id);\nCREATE INDEX idx_cs ON orders (customer_id, status);",
      options: { dialect: "postgresql" },
    },
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
  ],
  "sql-lock-analyzer": [
    {
      source:
        "pid=1421 relation=orders mode=AccessExclusiveLock granted=false waiting\npid=1102 relation=orders mode=RowExclusiveLock granted=true",
      options: {},
    },
    { source: "pid=2001 relation=customers mode=ShareLock granted=true", options: {} },
  ],
  "sql-deadlock-analyzer": [
    {
      source:
        "ERROR: deadlock detected\nDETAIL: Process 1201 waits for ShareLock on transaction 884; blocked by process 1202.\nProcess 1202 waits for ShareLock on transaction 883; blocked by process 1201.\nUPDATE accounts SET balance = balance - 10 WHERE id = 1;",
      options: {},
    },
    {
      source:
        "LATEST DETECTED DEADLOCK\n*** (1) TRANSACTION: UPDATE orders SET status='paid' WHERE id=1\n*** (2) TRANSACTION: UPDATE orders SET status='shipped' WHERE id=2",
      options: {},
    },
  ],
  "sql-injection-risk-analyzer": [
    { source: 'const q = "SELECT * FROM users WHERE email = \'" + req.body.email + "\'";', options: {} },
    { source: "SELECT id, email FROM users WHERE email = $1;", options: {} },
  ],
  "sql-parameterized-query-generator": [
    { source: "SELECT id, email FROM users WHERE status = 'active' AND id = 42;", options: { dialect: "postgresql", driver: "node-pg" } },
    { source: "UPDATE orders SET status = 'shipped' WHERE id = 101;", options: { dialect: "postgresql", driver: "jdbc" } },
  ],
  "sql-sensitive-data-detector": [
    { source: "INSERT INTO users (email, phone) VALUES ('sokha@example.com', '+855-12-345-678');", options: {} },
    { source: "CREATE USER svc IDENTIFIED BY 'SuperSecret123!';", options: {} },
  ],
  "sql-sensitive-data-masking": [
    { source: "INSERT INTO users (email, phone) VALUES ('sokha@example.com', '+855-12-345-678');", options: { maskToken: "[REDACTED]" } },
    { source: "ALTER USER app WITH PASSWORD 'raw_secret_val';", options: { maskToken: "<MASKED>" } },
  ],
  "sql-query-security-analyzer": [
    { source: "GRANT ALL PRIVILEGES ON orders TO PUBLIC;\nDELETE FROM audit_logs;", options: { dialect: "postgresql" } },
    { source: "GRANT SELECT, INSERT ON orders TO app_service;", options: { dialect: "postgresql" } },
  ],
  "sql-destructive-statement-detector": [
    { source: "TRUNCATE TABLE staging_events;\nDROP TABLE old_cache;", options: { dialect: "postgresql" } },
    { source: "SELECT id FROM orders WHERE status = 'paid';", options: { dialect: "postgresql" } },
  ],
  "sql-database-permission-analyzer": [
    { source: "GRANT ALL PRIVILEGES ON *.* TO 'app'@'%' WITH GRANT OPTION;\nGRANT SELECT ON orders TO PUBLIC;", options: {} },
    { source: "GRANT SELECT, INSERT ON billing.orders TO app_service;", options: {} },
  ],
  "postgresql-configuration-analyzer": [
    { source: "ssl = off\npassword_encryption = md5\nmax_connections = 800\nautovacuum = on", options: {} },
    { source: "ssl = on\npassword_encryption = scram-sha-256\nmax_connections = 150\nautovacuum = on\nfsync = on", options: {} },
  ],
  "mysql-configuration-analyzer": [
    { source: "bind-address = 0.0.0.0\nlocal_infile = ON\ninnodb_flush_log_at_trx_commit = 0\ncharacter-set-server = latin1", options: {} },
    {
      source: "bind-address = 127.0.0.1\nlocal_infile = OFF\ninnodb_flush_log_at_trx_commit = 1\ncharacter-set-server = utf8mb4",
      options: {},
    },
  ],
  "sql-query-playground": [
    {
      source:
        "SELECT c.full_name, SUM(o.total_amount) AS total_spent FROM customers c JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid' GROUP BY c.full_name ORDER BY total_spent DESC;",
      options: { sampleDatabase: "shop", maxRows: 50 },
    },
    {
      source:
        "SELECT d.name, COUNT(e.id) AS headcount, AVG(e.salary) AS avg_salary FROM departments d LEFT JOIN employees e ON e.department_id = d.id GROUP BY d.name ORDER BY avg_salary DESC;",
      options: { sampleDatabase: "hr", maxRows: 50 },
    },
  ],
  "postgresql-playground": [
    {
      source:
        "SELECT c.full_name, SUM(o.total_amount) AS total_spent FROM customers c JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid' GROUP BY c.full_name ORDER BY total_spent DESC;",
      options: { sampleDatabase: "shop", maxRows: 50 },
    },
    {
      source: "SELECT full_name, salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS salary_rank FROM employees ORDER BY salary_rank;",
      options: { sampleDatabase: "hr", maxRows: 50 },
    },
  ],
  "mysql-playground": [
    {
      source: "SELECT `full_name`, `city`, `tier` FROM `customers` WHERE `tier` = 'gold' ORDER BY `full_name`;",
      options: { sampleDatabase: "shop", maxRows: 50 },
    },
    {
      source:
        "SELECT `status`, COUNT(*) AS `order_count`, SUM(`total_amount`) AS `sum_total` FROM `orders` GROUP BY `status` ORDER BY `status`;",
      options: { sampleDatabase: "shop", maxRows: 50 },
    },
  ],
  "sqlite-playground": [
    { source: "SELECT name, category, price FROM products ORDER BY price DESC;", options: { sampleDatabase: "shop", maxRows: 50 } },
    {
      source: "SELECT full_name, salary FROM employees WHERE salary >= 2500 ORDER BY salary DESC;",
      options: { sampleDatabase: "hr", maxRows: 50 },
    },
  ],
  "sql-query-result-viewer": [
    { source: "id | full_name | tier\n---+-----------+-----\n1  | Sokha Chan | gold\n2  | Dara Ly | silver", options: {} },
    { source: '[{"id":101,"status":"paid","total":154.5},{"id":102,"status":"pending","total":65}]', options: {} },
  ],
  "sql-query-result-comparison": [
    { source: "id,status\n1,paid\n2,pending", options: { other: "id,status\n2,pending\n1,paid", ignoreRowOrder: true } },
    { source: "id,status\n1,paid\n2,pending", options: { other: "id,status\n1,paid\n3,shipped", ignoreRowOrder: true } },
  ],
  "sql-test-case-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    { source: SHOP_DDL, options: { dialect: "sqlite" } },
  ],
  "sql-database-seed-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    { source: SHOP_DDL, options: { dialect: "sqlite" } },
  ],
  "sql-migration-validator": [
    {
      source:
        "CREATE TABLE items (id INTEGER PRIMARY KEY, sku TEXT NOT NULL UNIQUE, price REAL NOT NULL);\nINSERT INTO items VALUES (1, 'SKU-1', 19.50);",
      options: { engine: "sqlite" },
    },
    {
      source:
        "CREATE TABLE items (id BIGINT PRIMARY KEY, sku VARCHAR(64) NOT NULL UNIQUE, price NUMERIC(10,2) NOT NULL);\nINSERT INTO items VALUES (1, 'SKU-1', 19.50);",
      options: { engine: "postgresql" },
    },
  ],
  "sql-rollback-script-generator": [
    { source: SHOP_DDL, options: { dialect: "postgresql" } },
    {
      source: "ALTER TABLE customers ADD COLUMN loyalty_points INT;\nCREATE INDEX idx_cust_lp ON customers (loyalty_points);",
      options: { dialect: "postgresql" },
    },
  ],
  "sql-transaction-simulator": [
    { source: "UPDATE customers SET tier = 'platinum' WHERE id = 1;", options: { finalAction: "ROLLBACK" } },
    { source: "UPDATE customers SET tier = 'platinum' WHERE id = 1;", options: { finalAction: "COMMIT" } },
  ],
  "sql-query-execution-visualizer": [
    {
      source: "SELECT status, COUNT(*) AS cnt FROM orders WHERE total_amount > 50 GROUP BY status ORDER BY cnt DESC LIMIT 5;",
      options: { sampleDatabase: "shop" },
    },
    {
      source:
        "SELECT d.name, AVG(e.salary) AS avg_sal FROM departments d JOIN employees e ON e.department_id = d.id GROUP BY d.name HAVING AVG(e.salary) > 2200 ORDER BY avg_sal DESC;",
      options: { sampleDatabase: "hr" },
    },
  ],
  "sql-practice-exercises": [
    {
      source:
        "SELECT c.full_name, SUM(o.total_amount) AS total_spent FROM customers c JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid' GROUP BY c.full_name ORDER BY total_spent DESC;",
      options: { exerciseId: "shop-top-customers" },
    },
    {
      source:
        "SELECT d.name, AVG(e.salary) AS avg_salary FROM departments d JOIN employees e ON e.department_id = d.id GROUP BY d.name ORDER BY avg_salary DESC;",
      options: { exerciseId: "hr-dept-avg" },
    },
  ],
};

/** Returns deterministic basic and advanced runnable fixtures for any SQL tool slug. */
export function getSqlSamples(slug: string): readonly [basic: SqlSampleFixture, advanced: SqlSampleFixture] {
  const explicit = EXPLICIT_SQL_SAMPLES[slug];
  if (explicit) return explicit;

  // Dialect pair converters (Group 6)
  if (slug.includes("-to-") && SQL_TOOLS[slug]?.options.some((o) => o.name === "targetVersion")) {
    const basicSql =
      "CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id BIGINT NOT NULL, active BOOLEAN DEFAULT TRUE, total NUMERIC(12,2));";
    const advSql = "SELECT id, COALESCE(note, 'none') AS note FROM orders WHERE active = TRUE ORDER BY id DESC LIMIT 20 OFFSET 40;";
    return [
      { source: basicSql, options: { includeReportComment: false } },
      { source: advSql, options: { includeReportComment: true } },
    ];
  }

  // Reference tools (Group 13)
  const refEntries = SQL_REFERENCE_ENTRIES[slug];
  if (refEntries) {
    const firstTerm = refEntries[0][0].split(/[\s/(]/)[0];
    return [{ options: { search: "", locale: "en" } }, { options: { search: firstTerm, locale: "kh" } }];
  }

  // Form-driven generators & calculators: basic = default options, advanced = alternate dialect or non-default option
  const spec = SQL_TOOLS[slug];
  if (!spec) return [{ options: {} }, { options: {} }];
  const basicOpts: Record<string, unknown> = {};
  const advOpts: Record<string, unknown> = {};
  for (const opt of spec.options) {
    if (opt.default !== undefined) {
      basicOpts[opt.name] = opt.default;
      advOpts[opt.name] = opt.default;
    }
  }
  const dialectField = spec.options.find((o) => o.name === "dialect" && o.options?.length);
  if (dialectField && dialectField.options) {
    const alt = dialectField.options.find((o) => o.value !== basicOpts.dialect)?.value ?? "mysql";
    advOpts.dialect = alt;
  } else {
    const selectField = spec.options.find((o) => o.type === "select" && o.options && o.options.length > 1);
    if (selectField && selectField.options) {
      const alt = selectField.options.find((o) => o.value !== basicOpts[selectField.name])?.value;
      if (alt) advOpts[selectField.name] = alt;
    } else {
      const boolField = spec.options.find((o) => o.type === "boolean");
      if (boolField) advOpts[boolField.name] = !Boolean(basicOpts[boolField.name]);
      else {
        const numField = spec.options.find((o) => o.type === "number");
        if (numField && typeof basicOpts[numField.name] === "number") {
          advOpts[numField.name] = Math.min(numField.max ?? 999999, (basicOpts[numField.name] as number) + 10);
        }
      }
    }
  }
  return [{ options: basicOpts }, { options: advOpts }];
}
