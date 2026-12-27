/* URL Tools: route and rewrite code generators (Next.js, Spring Boot, Express, nginx, Apache, API gateways) and the dynamic route converter. */
import { compilePath, paramsOf, type Compiled } from "../core/c-pattern";
import { invalid, inputD, lines, opt, selD, tool } from "../core/c-kit";
import { ROUTE_STYLES, isStatic, regexSource, staticPath, toStyle } from "../core/c-route-style";
import { out, type UrlTool } from "../core/spec";

const ROUTES_IN: [string, string] = [
  "Routes, one per line: [METHOD] pattern. Variables may be written as :id, {id}, [id] or <id>.",
  "ផ្លូវ មួយបន្ទាត់ក្នុងមួយ៖ [METHOD] pattern។ អថេរអាចសរសេរជា :id, {id}, [id] ឬ <id>។",
];

interface Line {
  method: string;
  pattern: string;
  c: Compiled;
}
function routeLines(text: string): Line[] {
  return lines(text, 500).map((l) => {
    const m = /^(?:(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|ANY)\s+)?(\S+)$/i.exec(l);
    if (!m) return invalid(`route "${l.slice(0, 40)}"`);
    return { method: (m[1] ?? "GET").toUpperCase(), pattern: m[2], c: compilePath(m[2]) };
  });
}
const camel = (s: string) => s.replace(/[-_]+(.)/g, (_, c: string) => c.toUpperCase());
const pascal = (s: string) => camel(s).replace(/^./, (c) => c.toUpperCase());
const noteLines = (notes: string[], mark: string) => [...new Set(notes)].map((n) => `${mark} NOTE: ${n}\n`).join("");

const dynamicRoute = tool({
  kh: "កម្មវិធីបង្កើត Dynamic Route",
  ov: [
    "Converts a route written in one framework syntax into the syntax of Next.js, Express (4 and 5), Spring, OpenAPI, Laravel, Flask, Django, FastAPI, Rails and URL Pattern, and warns when a feature cannot be expressed.",
    "បំប្លែង route ដែលសរសេរជាវាក្យសម្ព័ន្ធ framework មួយទៅជាវាក្យសម្ព័ន្ធ Next.js, Express (4 និង 5), Spring, OpenAPI, Laravel, Flask, Django, FastAPI, Rails និង URL Pattern ហើយព្រមានពេលមុខងារមិនអាចបង្ហាញបាន។",
  ],
  use: [
    "Use it when you port an API between frameworks or document the same endpoint for several stacks.",
    "ប្រើពេលអ្នកផ្លាស់ប្តូរ API រវាង framework ឬចងក្រងឯកសារ endpoint តែមួយសម្រាប់ stack ច្រើន។",
  ],
  limit: [
    "Only the path shape is converted: types, constraints and optional segments depend on each framework, so every difference is listed as a note and must be reviewed. Mixed segments such as file-:name.json do not exist in Next.js.",
    "បំប្លែងតែរូបរាង path ប៉ុណ្ណោះ៖ ប្រភេទ ការកំណត់ និង segment ស្រេចចិត្តអាស្រ័យលើ framework នីមួយៗ ដូច្នេះភាពខុសគ្នាត្រូវរាយជាចំណាំ ហើយត្រូវពិនិត្យ។ segment លាយដូចជា file-:name.json មិនមានក្នុង Next.js ទេ។",
  ],
  input: true,
  options: [
    inputD(["Route patterns, one per line.", "គំរូ route មួយបន្ទាត់ក្នុងមួយ។"]),
    selD("target", ["all", ...ROUTE_STYLES], "all", ["Target syntax, or all of them.", "វាក្យសម្ព័ន្ធគោលដៅ ឬទាំងអស់។"]),
  ],
  samples: [{ input: "/users/:id/posts/:postId" }, { input: "/docs/[...slug]\n/shop/{category}/{id:[0-9]+}", target: "express" }],
  related: ["url-route-generator", "nextjs-route-generator", "express-route-generator"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const target = o.choice("target", ["all", ...ROUTE_STYLES], "all");
    const styles = target === "all" ? ROUTE_STYLES : [target];
    const results = lines(text, 500).map((l) => {
      const c = compilePath(l);
      return { input: l, variables: paramsOf(c).map((p) => p.name), converted: Object.fromEntries(styles.map((s) => [s, toStyle(c, s)])) };
    });
    return { count: results.length, results };
  },
});

const tsType = (c: Compiled) => {
  const fields = c.segs.flatMap((s) =>
    s.toks
      .filter((t) => t.t === "p")
      .map((t) => `${(t as { name: string }).name}${s.mod === "*" ? "?: string[]" : s.mod === "+" ? ": string[]" : ": string"}`),
  );
  return `{ ${fields.join("; ")} }`;
};

const nextjs = tool({
  kh: "កម្មវិធីបង្កើត Route សម្រាប់ Next.js",
  ov: [
    "Creates the App Router folder and file for each route (page.tsx or route.ts) with typed async params for dynamic, catch-all and optional catch-all segments.",
    "បង្កើត folder និង file របស់ App Router សម្រាប់ route នីមួយៗ (page.tsx ឬ route.ts) ជាមួយ params async មានប្រភេទសម្រាប់ segment dynamic catch-all និង optional catch-all។",
  ],
  use: [
    "Use it to scaffold pages and API handlers of a Next.js 15 app from a route list.",
    "ប្រើដើម្បីបង្កើតទំព័រ និង API handler របស់កម្មវិធី Next.js 15 ពីបញ្ជី route។",
  ],
  limit: [
    "Follows the Next.js 15 App Router where params is a Promise. A mixed segment or a per-parameter regex cannot be expressed in file names and is reported instead of generated wrongly. The generated files are listed in one text; split them at the FILE comments. The sample output was type checked with tsc in strict mode (React types only, without the Next.js package).",
    "ធ្វើតាម App Router របស់ Next.js 15 ដែល params ជា Promise។ segment លាយ ឬ regex ក្នុង parameter មិនអាចបង្ហាញក្នុងឈ្មោះ file បានទេ ត្រូវរាយការណ៍ ជំនួសការបង្កើតខុស។ file ដែលបង្កើតត្រូវបានរាយក្នុងអត្ថបទតែមួយ ចែកវាតាមមតិ FILE។ លទ្ធផលគំរូត្រូវបានពិនិត្យ type ដោយ tsc របៀប strict (មានតែ type របស់ React ដោយគ្មាន package Next.js)។",
  ],
  input: true,
  options: [
    inputD([...ROUTES_IN]),
    selD("kind", ["page", "route-handler"], "page", [
      "Generate a page (page.tsx) or an API route handler (route.ts).",
      "បង្កើតទំព័រ (page.tsx) ឬ API route handler (route.ts)។",
    ]),
  ],
  samples: [
    { input: "/users/:id\n/docs/[...slug]" },
    { input: "GET /api/items/:id\nPOST /api/items\nGET /api/files/[[...path]]", kind: "route-handler" },
  ],
  related: ["dynamic-route-generator", "nextjs-url-builder-code-generator", "express-route-generator"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const kind = o.choice("kind", ["page", "route-handler"], "page");
    const files = new Map<string, string[]>();
    const notes: string[] = [];
    for (const r of routeLines(text)) {
      const st = toStyle(r.c, "nextjs");
      notes.push(...st.notes);
      const dir = `app${st.route === "/" ? "" : st.route}`;
      const names = paramsOf(r.c).map((p) => p.name);
      const params = names.length ? `{ params }: { params: Promise<${tsType(r.c)}> }` : "";
      const destructure = names.length ? `  const { ${names.join(", ")} } = await params;\n` : "";
      const payload = names.length ? `{ ${names.join(", ")} }` : "{}";
      if (kind === "page") {
        files.set(`${dir}/page.tsx`, [
          `export default async function Page(${params}) {\n${destructure}  return <pre>{JSON.stringify(${payload})}</pre>;\n}\n`,
        ]);
      } else {
        const file = `${dir}/route.ts`;
        const m = r.method === "ANY" ? "GET" : r.method;
        const sig = `_request: Request${params ? `, ${params}` : ""}`;
        const list = files.get(file) ?? [];
        list.push(`export async function ${m}(${sig}) {\n${destructure}  return Response.json(${payload});\n}\n`);
        files.set(file, list);
      }
    }
    const body = [...files].map(([f, parts]) => `// FILE: ${f}\n${parts.join("\n")}`).join("\n");
    return out(`${noteLines(notes, "//")}${notes.length ? "\n" : ""}${body}`, "next-routes.tsx", { files: files.size });
  },
});

const javaStr = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

const springBoot = tool({
  kh: "កម្មវិធីបង្កើត Route សម្រាប់ Spring Boot",
  ov: [
    "Generates a Spring Boot @RestController with one mapped method per route, @PathVariable parameters and the right mapping annotation for each HTTP method.",
    "បង្កើត @RestController របស់ Spring Boot ដែលមាន method មួយក្នុងមួយ route, parameter @PathVariable និង annotation mapping ត្រឹមត្រូវសម្រាប់ HTTP method នីមួយៗ។",
  ],
  use: [
    "Use it to start a controller from a route list or to check how a path maps to Spring syntax.",
    "ប្រើដើម្បីចាប់ផ្តើម controller ពីបញ្ជី route ឬពិនិត្យថា path ត្រូវនឹងវាក្យសម្ព័ន្ធ Spring យ៉ាងដូចម្តេច។",
  ],
  limit: [
    "Spring PathPattern has no optional segment: an optional variable produces two mappings. {*rest} also matches an empty rest. The sample Java was compiled with javac against the real Spring 6.2 jars.",
    "Spring PathPattern គ្មាន segment ស្រេចចិត្តទេ៖ អថេរស្រេចចិត្តបង្កើត mapping ពីរ។ {*rest} ក៏ផ្គូផ្គងផ្នែកដែលនៅសល់ទទេដែរ។ Java គំរូត្រូវបាន compile ដោយ javac ជាមួយ jar Spring 6.2 ពិត។",
  ],
  input: true,
  options: [
    inputD([...ROUTES_IN]),
    opt("package", "text", ["Java package of the controller.", "Java package របស់ controller។"], { default: "com.example.demo" }),
    opt("className", "text", ["Controller class name.", "ឈ្មោះ class របស់ controller។"], { default: "RoutesController" }),
  ],
  samples: [
    { input: "GET /users/:id\nPOST /users" },
    {
      input: "GET /files/[...path]\nDELETE /orders/{orderId:[0-9]+}\nGET /items/:id?",
      package: "org.acme.api",
      className: "ItemController",
    },
  ],
  related: ["dynamic-route-generator", "spring-boot-url-builder-code-generator", "express-route-generator"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const pkg = o.str("package", "com.example.demo") ?? "";
    const cls = o.str("className", "RoutesController") ?? "";
    if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/.test(pkg)) invalid("package name");
    if (!/^[A-Z][A-Za-z0-9_]*$/.test(cls)) invalid("class name");
    const used = new Set<string>();
    const notes: string[] = [];
    const methods = routeLines(text).map((r) => {
      const st = toStyle(r.c, "spring");
      notes.push(...st.notes);
      const optional = r.c.segs.findIndex((s) => s.mod === "?");
      const paths = [st.route];
      if (optional >= 0) {
        const without = compilePath(
          `/${r.c.segs
            .filter((_, i) => i !== optional)
            .map((s) => s.raw)
            .join("/")}`,
        );
        paths.push(toStyle(without, "spring").route);
      }
      const ann = r.method === "ANY" ? "RequestMapping" : `${pascal(r.method.toLowerCase())}Mapping`;
      const names = paramsOf(r.c);
      let name = camel(
        `${r.method.toLowerCase()}-${r.c.segs.map((s) => s.toks.map((t) => (t.t === "s" ? t.v : `by-${t.name}`)).join("-")).join("-") || "root"}`,
      ).replace(/[^A-Za-z0-9_]/g, "");
      while (used.has(name)) name += "X";
      used.add(name);
      const args = names
        .map((p) => `@PathVariable(name = "${p.name}"${p.mod === "?" ? ", required = false" : ""}) String ${p.name}`)
        .join(", ");
      const quoted = paths.map((p) => `"${javaStr(p)}"`);
      const mapping = paths.length > 1 ? `{${quoted.join(", ")}}` : quoted[0];
      return `    @${ann}(${mapping})\n    public Map<String, Object> ${name}(${args}) {\n        Map<String, Object> result = new LinkedHashMap<>();\n${names.map((p) => `        result.put("${p.name}", ${p.name});\n`).join("")}        return result;\n    }\n`;
    });
    const code = `package ${pkg};\n\nimport java.util.LinkedHashMap;\nimport java.util.Map;\nimport org.springframework.web.bind.annotation.*;\n\n@RestController\npublic class ${cls} {\n\n${methods.join("\n")}}\n`;
    return out(`${noteLines(notes, "//")}${code}`, `${cls}.java`, { routes: methods.length }, "text/x-java-source");
  },
});

const express = tool({
  kh: "កម្មវិធីបង្កើត Route សម្រាប់ Express",
  ov: [
    "Generates an Express Router module with one handler per route in Express 4 or Express 5 path syntax, in CommonJS or ES module style.",
    "បង្កើត module Express Router ដែលមាន handler មួយក្នុងមួយ route តាមវាក្យសម្ព័ន្ធ path របស់ Express 4 ឬ Express 5 ជារចនាប័ទ្ម CommonJS ឬ ES module។",
  ],
  use: [
    "Use it to get the exact path string right when you migrate from Express 4 to 5 (which dropped :id? and bare *).",
    "ប្រើដើម្បីទទួលបានខ្សែអក្សរ path ត្រឹមត្រូវពេលផ្លាស់ប្តូរពី Express 4 ទៅ 5 (ដែលលុប :id? និង * ទទេ)។",
  ],
  limit: [
    "Only route paths and a placeholder handler are generated. Express 5 uses path-to-regexp 8, so per-parameter regular expressions are not available there and are reported. The sample output was syntax checked with node --check.",
    "បង្កើតតែ path របស់ route និង handler ជំនួសប៉ុណ្ណោះ។ Express 5 ប្រើ path-to-regexp 8 ដូច្នេះ regular expression ក្នុង parameter មិនមានទេ ហើយត្រូវរាយការណ៍។ លទ្ធផលគំរូត្រូវបានពិនិត្យ syntax ដោយ node --check។",
  ],
  input: true,
  options: [
    inputD([...ROUTES_IN]),
    selD("version", ["5", "4"], "5", ["Express major version: path syntax differs.", "កំណែ Express សំខាន់៖ វាក្យសម្ព័ន្ធ path ខុសគ្នា។"]),
    selD("module", ["esm", "commonjs"], "esm", ["Module style of the generated file.", "រចនាប័ទ្ម module នៃ file ដែលបានបង្កើត។"]),
  ],
  samples: [
    { input: "GET /users/:id\nPOST /users" },
    { input: "GET /files/:path+\nGET /posts/:year/:slug?", version: "4", module: "commonjs" },
  ],
  related: ["dynamic-route-generator", "url-route-matcher", "nextjs-route-generator"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const v5 = o.choice("version", ["5", "4"], "5") === "5";
    const esm = o.choice("module", ["esm", "commonjs"], "esm") === "esm";
    const notes: string[] = [];
    const rows = routeLines(text).map((r) => {
      const st = toStyle(r.c, v5 ? "express5" : "express");
      notes.push(...st.notes);
      if (v5 && paramsOf(r.c).some((p) => p.re))
        notes.push(`"${r.pattern}": Express 5 has no per-parameter regex, validate in the handler`);
      const m = r.method === "ANY" ? "all" : r.method.toLowerCase();
      return `router.${m}(${JSON.stringify(st.route)}, (req, res) => {\n  res.json({ params: req.params });\n});\n`;
    });
    const head = esm
      ? 'import express from "express";\n\nconst router = express.Router();\n'
      : 'const express = require("express");\n\nconst router = express.Router();\n';
    const tail = esm ? "\nexport default router;\n" : "\nmodule.exports = router;\n";
    return out(
      `${noteLines(notes, "//")}${head}\n${rows.join("\n")}${tail}`,
      esm ? "routes.mjs" : "routes.cjs",
      { routes: rows.length },
      "text/javascript",
    );
  },
});

const nginxLocation = tool({
  kh: "កម្មវិធីបង្កើត Location Pattern សម្រាប់ nginx",
  ov: [
    "Writes an nginx location block for each route, choosing exact (=), prefix or named-capture regex matching, and proxies to your upstream.",
    "សរសេរ block location របស់ nginx សម្រាប់ route នីមួយៗ ដោយជ្រើសការផ្គូផ្គង exact (=) prefix ឬ regex មាន named capture ហើយ proxy ទៅ upstream របស់អ្នក។",
  ],
  use: [
    "Use it to turn an application route list into nginx routing without mistakes in regex and match order.",
    "ប្រើដើម្បីបំប្លែងបញ្ជី route របស់កម្មវិធីទៅជា routing របស់ nginx ដោយគ្មានកំហុសក្នុង regex និងលំដាប់ផ្គូផ្គង។",
  ],
  limit: [
    "nginx picks locations by its own precedence (exact, then longest ^~ prefix, then regex in file order, then longest prefix). The blocks put regex locations after prefix ones, but you must still test them with nginx -t, which was not run here.",
    "nginx ជ្រើស location តាមលំដាប់ផ្ទាល់ខ្លួន (exact បន្ទាប់មក ^~ prefix វែងបំផុត រួច regex តាមលំដាប់ file បន្ទាប់មក prefix វែងបំផុត)។ block ដាក់ regex ក្រោយ prefix ប៉ុន្តែអ្នកត្រូវសាកល្បងដោយ nginx -t ដែលមិនបានដំណើរការទីនេះ។",
  ],
  input: true,
  options: [
    inputD([...ROUTES_IN]),
    opt("upstream", "text", ["proxy_pass target, for example http://app_backend.", "គោលដៅ proxy_pass ឧទាហរណ៍ http://app_backend។"], {
      default: "http://app_backend",
    }),
    selD("static", ["prefix", "exact", "prefix-priority"], "prefix", [
      "Match mode for routes without variables.",
      "របៀបផ្គូផ្គងសម្រាប់ route គ្មានអថេរ។",
    ]),
    opt("caseInsensitive", "boolean", ["Use ~* (case-insensitive regex).", "ប្រើ ~* (regex មិនប្រកាន់អក្សរតូចធំ)។"], { default: false }),
  ],
  samples: [
    { input: "/api/health\n/api/users/:id" },
    {
      input: "/static/\n/files/:path+\n/orders/:id/items",
      upstream: "http://127.0.0.1:8080",
      static: "prefix-priority",
      caseInsensitive: true,
    },
  ],
  related: ["apache-rewrite-pattern-generator", "api-gateway-route-pattern-generator", "dynamic-route-generator"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const up = o.str("upstream", "http://app_backend") ?? "";
    if (!/^https?:\/\/[A-Za-z0-9._:-]+(?:\/[A-Za-z0-9._~/-]*)?$/.test(up)) invalid("upstream");
    const mode = o.choice("static", ["prefix", "exact", "prefix-priority"], "prefix");
    const ci = o.bool("caseInsensitive");
    const prefix: string[] = [];
    const regex: string[] = [];
    for (const r of routeLines(text)) {
      const body = `{\n    proxy_pass ${up};\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n}\n`;
      if (isStatic(r.c)) {
        const p = staticPath(r.c);
        prefix.push(`${mode === "exact" ? `location = ${p}` : mode === "prefix-priority" ? `location ^~ ${p}` : `location ${p}`} ${body}`);
      } else {
        const re = regexSource(r.c, "pcre").replace(/\{/g, "\\{");
        regex.push(`location ${ci ? "~*" : "~"} "${re}" ${body}`);
      }
    }
    const all = [...prefix, ...regex];
    return out(all.join("\n"), "locations.conf", { locations: all.length });
  },
});

const apacheRewrite = tool({
  kh: "កម្មវិធីបង្កើត Rewrite Pattern សម្រាប់ Apache",
  ov: [
    "Writes mod_rewrite RewriteRule lines that map pretty URLs to a front controller with the variables as query parameters.",
    "សរសេរបន្ទាត់ RewriteRule របស់ mod_rewrite ដែលផ្គូផ្គង URL ស្អាតទៅ front controller ជាមួយអថេរជា query parameter។",
  ],
  use: ["Use it for PHP and legacy apps behind .htaccess or a virtual host.", "ប្រើសម្រាប់កម្មវិធី PHP និងកម្មវិធីចាស់ក្រោម .htaccess ឬ virtual host។"],
  limit: [
    "The pattern differs by context: in .htaccess (per-directory) the matched path has no leading slash, in a virtual host it does. Choose the context. The rules were not run through httpd -t here.",
    "pattern ខុសគ្នាតាម context៖ ក្នុង .htaccess (ក្នុងមួយ directory) path ដែលផ្គូផ្គងគ្មាន / នៅខាងមុខ ក្នុង virtual host មាន។ ជ្រើស context។ ច្បាប់មិនបានដំណើរការតាម httpd -t ទីនេះទេ។",
  ],
  input: true,
  options: [
    inputD([
      "Routes, one per line. Variables are :name, {name}, [name] or <name>.",
      "ផ្លូវ មួយបន្ទាត់ក្នុងមួយ។ អថេរគឺ :name, {name}, [name] ឬ <name>។",
    ]),
    opt("target", "text", ["Script or path that receives the request.", "script ឬ path ដែលទទួលសំណើ។"], { default: "/index.php" }),
    selD("context", ["htaccess", "server"], "htaccess", [
      "Where the rules live: .htaccess or a virtual host.",
      "កន្លែងដែលច្បាប់នៅ៖ .htaccess ឬ virtual host។",
    ]),
    opt(
      "redirect",
      "boolean",
      [
        "Send an external 301 redirect (to the target plus the first variable) instead of an internal rewrite.",
        "ផ្ញើ redirect 301 ខាងក្រៅ (ទៅ target បូកអថេរទី១) ជំនួស rewrite ខាងក្នុង។",
      ],
      { default: false },
    ),
  ],
  samples: [{ input: "/users/:id\n/blog/:year/:slug" }, { input: "/old/:path+", target: "/new", context: "server", redirect: true }],
  related: ["nginx-location-pattern-generator", "api-gateway-route-pattern-generator", "dynamic-route-generator"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const target = o.str("target", "/index.php") ?? "";
    if (!/^\/[A-Za-z0-9._~/-]*$/.test(target)) invalid("target");
    const htaccess = o.choice("context", ["htaccess", "server"], "htaccess") === "htaccess";
    const redirect = o.bool("redirect");
    const rules = lines(text, 500).map((l) => {
      const c = compilePath(l);
      let re = regexSource(c, "plain");
      if (htaccess) re = re.replace(/^\^\//, "^");
      const names = paramsOf(c).map((p) => p.name);
      if (names.length > 9) invalid("Apache supports at most 9 back references");
      const q = names.map((n, i) => `${n}=$${i + 1}`).join("&");
      if (redirect) return `RewriteRule ${re} ${target}${names.length ? "/$1" : ""} [R=301,L]`;
      return `RewriteRule ${re} ${target}${q ? `?${q}` : ""} [L,QSA]`;
    });
    return out(`RewriteEngine On\n${rules.join("\n")}`, htaccess ? "htaccess.txt" : "rewrite.conf", { rules: rules.length });
  },
});

const GATEWAYS = ["aws-api-gateway", "kong", "spring-cloud-gateway", "traefik", "envoy"] as const;
const apiGateway = tool({
  kh: "កម្មវិធីបង្កើត Route Pattern សម្រាប់ API Gateway",
  ov: [
    "Converts routes into the path matching syntax of AWS API Gateway, Kong, Spring Cloud Gateway, Traefik or Envoy and states what the gateway cannot express.",
    "បំប្លែង route ទៅជាវាក្យសម្ព័ន្ធផ្គូផ្គង path របស់ AWS API Gateway, Kong, Spring Cloud Gateway, Traefik ឬ Envoy ហើយប្រាប់អ្វីដែល gateway មិនអាចបង្ហាញបាន។",
  ],
  use: [
    "Use it to keep gateway routes in step with the application routes during a migration.",
    "ប្រើដើម្បីរក្សា route របស់ gateway ឲ្យស្របនឹង route របស់កម្មវិធីក្នុងអំឡុងពេលផ្លាស់ប្តូរ។",
  ],
  limit: [
    "Only the path matcher is produced, not authentication, timeouts or upstream settings. Gateways differ in regex flavour (Kong and Envoy use PCRE or RE2 variants), so test on the real gateway; none of the snippets was loaded into a gateway here.",
    "បង្កើតតែ path matcher ប៉ុណ្ណោះ មិនមែន authentication timeout ឬការកំណត់ upstream ទេ។ gateway ខុសគ្នាក្នុងប្រភេទ regex (Kong និង Envoy ប្រើ PCRE ឬ RE2) ដូច្នេះសាកល្បងលើ gateway ពិត គ្មាន snippet ណាត្រូវបានផ្ទុកចូល gateway ទីនេះទេ។",
  ],
  input: true,
  options: [inputD([...ROUTES_IN]), selD("gateway", GATEWAYS, "aws-api-gateway", ["Target gateway.", "gateway គោលដៅ។"])],
  samples: [{ input: "GET /users/:id\nGET /files/:path+" }, { input: "GET /orders/:id/items\nPOST /orders", gateway: "kong" }],
  related: ["nginx-location-pattern-generator", "dynamic-route-generator", "url-route-conflict-detector"],
  refs: ["rfc3986", "whatwg-url"],
  run: (o, text) => {
    const gw = o.choice("gateway", GATEWAYS, "aws-api-gateway");
    const notes: string[] = [];
    const rows = routeLines(text).map((r) => {
      const st = toStyle(r.c, gw === "spring-cloud-gateway" ? "spring" : "openapi");
      const dyn = !isStatic(r.c);
      switch (gw) {
        case "aws-api-gateway":
          notes.push(...st.notes);
          return `${r.method === "ANY" ? "x-amazon-apigateway-any-method" : r.method.toLowerCase()} ${st.route}`;
        case "kong":
          return dyn ? `paths: ["~${regexSource(r.c, "pcre")}"]` : `paths: ["${staticPath(r.c)}"]  # prefix match`;
        case "spring-cloud-gateway":
          notes.push(...st.notes);
          return `predicates:\n  - Path=${st.route}${r.method === "ANY" ? "" : `\n  - Method=${r.method}`}`;
        case "traefik":
          return dyn ? `rule: "PathRegexp(\`${regexSource(r.c, "re2")}\`)"` : `rule: "Path(\`${staticPath(r.c)}\`)"`;
        default:
          return dyn
            ? `match:\n  safe_regex:\n    regex: "${regexSource(r.c, "plain").replace(/\\/g, "\\\\")}"`
            : `match:\n  path: "${staticPath(r.c)}"`;
      }
    });
    if (gw === "kong" || gw === "traefik")
      notes.push(
        "Variables are matched by regex only: the gateway does not pass them on as named path parameters unless you add a plugin or middleware.",
      );
    return out(`${noteLines(notes, "#")}${rows.join("\n")}`, `${gw}.txt`, { gateway: gw, routes: rows.length });
  },
});

export const routingGenTools: Record<string, UrlTool> = {
  "dynamic-route-generator": dynamicRoute,
  "nextjs-route-generator": nextjs,
  "spring-boot-route-generator": springBoot,
  "express-route-generator": express,
  "nginx-location-pattern-generator": nginxLocation,
  "apache-rewrite-pattern-generator": apacheRewrite,
  "api-gateway-route-pattern-generator": apiGateway,
};
