/* Application Dockerfile definitions: Node.js, Express, NestJS, Next.js, Nuxt, SvelteKit, React, Vue, Angular, Bun and Deno. */
import { ign, json, pathArg, wordsArg, type AppDef, type Ctx } from "../core/c-apps";
import { invalid, se, tx } from "../core/c-kit";

const wget = ({ port, path }: { port: number; path: string }) => `wget -q --spider http://127.0.0.1:${port}${path} || exit 1`;
const pm = se(
  "packageManager",
  ["npm", "yarn", "pnpm"],
  "npm",
  "Package manager (needs its lockfile).",
  "កម្មវិធីគ្រប់គ្រងកញ្ចប់ (ត្រូវការ lockfile របស់វា)។",
);
const entry = (def: string) => tx("entry", def, "Entry file started with node.", "ឯកសារចូលដែលចាប់ផ្តើមជាមួយ node។");
const outDir = (def: string) => tx("outputDir", def, "Folder the build writes the static site to.", "ថតដែល build សរសេរគេហទំព័រឋិតិវន្តទៅ។");
const ignNode = ign("common", "node");

interface Pm {
  lock: string;
  full: string;
  prod: string;
  cache: string;
  enable: string[];
}
const PM: Record<string, Pm> = {
  npm: { lock: "package.json package-lock.json", full: "npm ci", prod: "npm ci --omit=dev", cache: "/root/.npm", enable: [] },
  yarn: {
    lock: "package.json yarn.lock",
    full: "yarn install --frozen-lockfile",
    prod: "yarn install --frozen-lockfile --production",
    cache: "/usr/local/share/.cache/yarn",
    enable: ["RUN corepack enable"],
  },
  pnpm: {
    lock: "package.json pnpm-lock.yaml",
    full: "pnpm install --frozen-lockfile",
    prod: "pnpm install --frozen-lockfile --prod",
    cache: "/root/.local/share/pnpm/store",
    enable: ["RUN corepack enable"],
  },
};
const run = (p: Pm, cmd: string) => `RUN --mount=type=cache,target=${p.cache} ${cmd}`;
const script = (name: string, m: string) => (m === "npm" ? `npm run ${name}` : `${m} run ${name}`);
const sel = (c: Ctx) => c.sel("packageManager", ["npm", "yarn", "pnpm"], "npm");
const base = (c: Ctx) => `node:${c.v}-alpine`;

/** deps (production) + optional build + runtime on node:alpine as the node user. */
function nodeApp(c: Ctx, build: string | null, copy: string[], cmd: string[], env: string[] = []): string[] {
  const m = sel(c);
  const p = PM[m];
  return [
    `FROM ${base(c)} AS deps`,
    "WORKDIR /app",
    ...p.enable,
    `COPY ${p.lock} ./`,
    run(p, p.prod),
    "",
    ...(build
      ? [
          `FROM ${base(c)} AS build`,
          "WORKDIR /app",
          ...p.enable,
          `COPY ${p.lock} ./`,
          run(p, p.full),
          "COPY . .",
          `RUN ${script(build, m)}`,
          "",
        ]
      : []),
    `FROM ${base(c)}`,
    "WORKDIR /app",
    "ENV NODE_ENV=production",
    ...env,
    "COPY --from=deps --chown=node:node /app/node_modules ./node_modules",
    ...copy,
    "USER node",
    `EXPOSE ${c.port}`,
    `CMD ${json(cmd)}`,
  ];
}

const nodejs: AppDef = {
  slug: "nodejs-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Node.js",
  label: "Node.js",
  khLabel: "Node.js",
  what: [
    "a Node.js service: production dependencies installed from the lockfile in a separate stage, run as the node user",
    "service Node.js៖ dependencies production ដែលដំឡើងពី lockfile ក្នុងដំណាក់កាលដាច់ដោយឡែក ដំណើរការជាអ្នកប្រើ node",
  ],
  version: "22",
  port: 3000,
  hcCmd: wget,
  extras: [pm, entry("server.js")],
  ignore: ignNode,
  gen: (c) =>
    nodeApp(c, null, ["COPY --chown=node:node . ."], ["node", pathArg(c.str("entry", "server.js"), "entry")], [`ENV PORT=${c.port}`]),
  samples: [{}, { packageManager: "pnpm", entry: "dist/index.js", version: "20", port: 8080 }],
  related: ["express-dockerfile-generator", "nestjs-dockerfile-generator", "worker-service-dockerfile-generator"],
};
const express: AppDef = {
  ...nodejs,
  slug: "express-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Express",
  label: "Express",
  khLabel: "Express",
  what: [
    "an Express server started with node, production dependencies only, non-root",
    "ម៉ាស៊ីនមេ Express ដែលចាប់ផ្តើមជាមួយ node ដោយមាន dependencies production តែប៉ុណ្ណោះ មិនមែន root",
  ],
  extras: [pm, entry("src/index.js")],
  gen: (c) =>
    nodeApp(c, null, ["COPY --chown=node:node . ."], ["node", pathArg(c.str("entry", "src/index.js"), "entry")], [`ENV PORT=${c.port}`]),
  samples: [{}, { entry: "app.js", packageManager: "yarn", port: 4000 }],
  related: ["nodejs-dockerfile-generator", "nestjs-dockerfile-generator", "worker-service-dockerfile-generator"],
};
const nest: AppDef = {
  slug: "nestjs-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ NestJS",
  label: "NestJS",
  khLabel: "NestJS",
  what: [
    "a NestJS application compiled in a build stage; the runtime image holds only dist and production dependencies",
    "កម្មវិធី NestJS ដែល compile ក្នុងដំណាក់កាល build៖ image runtime មានតែ dist និង dependencies production",
  ],
  version: "22",
  port: 3000,
  hcCmd: wget,
  extras: [pm, entry("dist/main.js")],
  ignore: ignNode,
  gen: (c) =>
    nodeApp(
      c,
      "build",
      ["COPY --from=build --chown=node:node /app/dist ./dist", "COPY --chown=node:node package.json ./"],
      ["node", pathArg(c.str("entry", "dist/main.js"), "entry")],
      [`ENV PORT=${c.port}`],
    ),
  samples: [{}, { packageManager: "pnpm", entry: "dist/src/main.js", port: 8080 }],
  related: ["nodejs-dockerfile-generator", "express-dockerfile-generator", "react-dockerfile-generator"],
};

const next: AppDef = {
  slug: "nextjs-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Next.js",
  label: "Next.js",
  khLabel: "Next.js",
  what: [
    "a Next.js application using output: 'standalone': only the traced server, static files and public folder reach the runtime image",
    "កម្មវិធី Next.js ដែលប្រើ output: 'standalone'៖ មានតែម៉ាស៊ីនមេដែលតាមដាន ឯកសារឋិតិវន្ត និងថត public ដល់ image runtime",
  ],
  version: "22",
  port: 3000,
  hcCmd: wget,
  extras: [pm],
  ignore: ign("common", "node"),
  gen: (c) => {
    const m = sel(c);
    const p = PM[m];
    return [
      `FROM ${base(c)} AS build`,
      "WORKDIR /app",
      ...p.enable,
      `COPY ${p.lock} ./`,
      run(p, p.full),
      "COPY . .",
      "ENV NEXT_TELEMETRY_DISABLED=1",
      `RUN ${script("build", m)}`,
      "",
      `FROM ${base(c)}`,
      "WORKDIR /app",
      "ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1",
      `ENV PORT=${c.port} HOSTNAME=0.0.0.0`,
      "# next.config must contain: output: 'standalone'",
      "COPY --from=build --chown=node:node /app/public ./public",
      "COPY --from=build --chown=node:node /app/.next/standalone ./",
      "COPY --from=build --chown=node:node /app/.next/static ./.next/static",
      "USER node",
      `EXPOSE ${c.port}`,
      'CMD ["node", "server.js"]',
    ];
  },
  samples: [{}, { packageManager: "pnpm", version: "20", port: 8080 }],
  related: ["react-dockerfile-generator", "nuxt-js-dockerfile-generator", "nodejs-dockerfile-generator"],
  note: [
    "The build fails if the project has no public folder or does not set output: 'standalone'.",
    "build បរាជ័យបើគម្រោងគ្មានថត public ឬមិនកំណត់ output: 'standalone'។",
  ],
};
const nuxt: AppDef = {
  slug: "nuxt-js-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Nuxt.js",
  label: "Nuxt",
  khLabel: "Nuxt.js",
  what: [
    "a Nuxt 3 application: only the self-contained .output folder is copied to the runtime image",
    "កម្មវិធី Nuxt 3៖ មានតែថត .output ដែលមានអ្វីគ្រប់យ៉ាងក្នុងខ្លួនត្រូវបានចម្លងទៅ image runtime",
  ],
  version: "22",
  port: 3000,
  hcCmd: wget,
  extras: [pm],
  ignore: ign("common", "node"),
  gen: (c) => {
    const m = sel(c);
    const p = PM[m];
    return [
      `FROM ${base(c)} AS build`,
      "WORKDIR /app",
      ...p.enable,
      `COPY ${p.lock} ./`,
      run(p, p.full),
      "COPY . .",
      `RUN ${script("build", m)}`,
      "",
      `FROM ${base(c)}`,
      "WORKDIR /app",
      "ENV NODE_ENV=production",
      `ENV NITRO_PORT=${c.port} NITRO_HOST=0.0.0.0`,
      "COPY --from=build --chown=node:node /app/.output ./.output",
      "USER node",
      `EXPOSE ${c.port}`,
      'CMD ["node", ".output/server/index.mjs"]',
    ];
  },
  samples: [{}, { packageManager: "yarn", port: 8080 }],
  related: ["nextjs-dockerfile-generator", "vue-js-dockerfile-generator", "sveltekit-dockerfile-generator"],
};
const svelte: AppDef = {
  slug: "sveltekit-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ SvelteKit",
  label: "SvelteKit",
  khLabel: "SvelteKit",
  what: [
    "a SvelteKit application with adapter-node: the build folder, package.json and production dependencies",
    "កម្មវិធី SvelteKit ជាមួយ adapter-node៖ ថត build package.json និង dependencies production",
  ],
  version: "22",
  port: 3000,
  hcCmd: wget,
  extras: [pm],
  ignore: ign("common", "node"),
  gen: (c) =>
    nodeApp(
      c,
      "build",
      ["COPY --from=build --chown=node:node /app/build ./build", "COPY --chown=node:node package.json ./"],
      ["node", "build"],
      [`ENV PORT=${c.port} HOST=0.0.0.0`],
    ),
  samples: [{}, { packageManager: "pnpm", port: 8080 }],
  related: ["nuxt-js-dockerfile-generator", "nextjs-dockerfile-generator", "nodejs-dockerfile-generator"],
  note: ["Requires @sveltejs/adapter-node in svelte.config.js.", "ត្រូវការ @sveltejs/adapter-node ក្នុង svelte.config.js។"],
};

const NGINX_CONF = (spa: boolean) => [
  "COPY <<'EOF' /etc/nginx/conf.d/default.conf",
  "server {",
  "  listen 8080;",
  "  root /usr/share/nginx/html;",
  "  index index.html;",
  "  gzip on;",
  "  gzip_types text/css application/javascript application/json image/svg+xml;",
  '  add_header X-Content-Type-Options "nosniff" always;',
  '  add_header X-Frame-Options "SAMEORIGIN" always;',
  '  add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
  "  location ~* \\.(?:css|js|woff2?|png|jpe?g|svg|ico)$ {",
  '    add_header Cache-Control "public, max-age=31536000, immutable";',
  "    try_files $uri =404;",
  "  }",
  "  location / {",
  spa ? "    try_files $uri $uri/ /index.html;" : "    try_files $uri $uri/ =404;",
  "  }",
  "}",
  "EOF",
];
function spaApp(c: Ctx, out: string, spa = true): string[] {
  const m = sel(c);
  const p = PM[m];
  return [
    `FROM ${base(c)} AS build`,
    "WORKDIR /app",
    ...p.enable,
    `COPY ${p.lock} ./`,
    run(p, p.full),
    "COPY . .",
    `RUN ${script("build", m)}`,
    "",
    "FROM nginxinc/nginx-unprivileged:1.27-alpine",
    ...NGINX_CONF(spa),
    `COPY --from=build --chown=nginx:nginx /app/${pathArg(out, "outputDir")}/ /usr/share/nginx/html/`,
    "USER nginx",
    "EXPOSE 8080",
    'CMD ["nginx", "-g", "daemon off;"]',
  ];
}
const spaHc = ({ path }: { port: number; path: string }) => `wget -q --spider http://127.0.0.1:8080${path} || exit 1`;
const react: AppDef = {
  slug: "react-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ React",
  label: "React",
  khLabel: "React",
  what: [
    "a React single-page app built in Node and served by unprivileged nginx with SPA routing, caching and security headers",
    "កម្មវិធីទំព័រតែមួយ React ដែល build ក្នុង Node និងបម្រើដោយ nginx គ្មានសិទ្ធិ ជាមួយ SPA routing caching និង header សុវត្ថិភាព",
  ],
  version: "22",
  port: 8080,
  hcCmd: spaHc,
  extras: [pm, outDir("dist")],
  ignore: ignNode,
  gen: (c) => spaApp(c, c.str("outputDir", "dist")),
  samples: [{}, { outputDir: "build", packageManager: "yarn" }],
  related: ["vue-js-dockerfile-generator", "angular-dockerfile-generator", "static-website-dockerfile-generator"],
  note: [
    "The container always listens on 8080 (the port option only documents it).",
    "container ស្តាប់លើ 8080 ជានិច្ច (ជម្រើសច្រកគ្រាន់តែចងក្រងឯកសារវា)។",
  ],
};
const vue: AppDef = {
  ...react,
  slug: "vue-js-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Vue.js",
  label: "Vue.js",
  khLabel: "Vue.js",
  what: [
    "a Vue single-page app built with Vite or Vue CLI and served by unprivileged nginx",
    "កម្មវិធីទំព័រតែមួយ Vue ដែល build ជាមួយ Vite ឬ Vue CLI ហើយបម្រើដោយ nginx គ្មានសិទ្ធិ",
  ],
  samples: [{}, { packageManager: "pnpm", version: "20" }],
  related: ["react-dockerfile-generator", "nuxt-js-dockerfile-generator", "angular-dockerfile-generator"],
};
const angular: AppDef = {
  ...react,
  slug: "angular-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Angular",
  label: "Angular",
  khLabel: "Angular",
  what: [
    "an Angular application built with the Angular CLI and served by unprivileged nginx (Angular 17+ output under dist/<project>/browser)",
    "កម្មវិធី Angular ដែល build ជាមួយ Angular CLI ហើយបម្រើដោយ nginx គ្មានសិទ្ធិ (លទ្ធផល Angular 17+ នៅក្រោម dist/<project>/browser)",
  ],
  extras: [pm, outDir("dist/app/browser")],
  gen: (c) => spaApp(c, c.str("outputDir", "dist/app/browser")),
  samples: [{}, { outputDir: "dist/shop/browser", packageManager: "pnpm" }],
  related: ["react-dockerfile-generator", "vue-js-dockerfile-generator", "static-website-dockerfile-generator"],
};

const bun: AppDef = {
  slug: "bun-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Bun",
  label: "Bun",
  khLabel: "Bun",
  what: [
    "a Bun application with frozen production dependencies, run by the bun user of the official image",
    "កម្មវិធី Bun ជាមួយ dependencies production ដែលបង្កក់ ដំណើរការដោយអ្នកប្រើ bun នៃ image ផ្លូវការ",
  ],
  version: "1",
  port: 3000,
  hcCmd: wget,
  extras: [entry("src/index.ts")],
  ignore: ignNode,
  gen: (c) => [
    `FROM oven/bun:${c.v}-alpine AS deps`,
    "WORKDIR /app",
    "COPY package.json bun.lock* bun.lockb* ./",
    "RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --production",
    "",
    `FROM oven/bun:${c.v}-alpine`,
    "WORKDIR /app",
    "ENV NODE_ENV=production",
    "COPY --from=deps --chown=bun:bun /app/node_modules ./node_modules",
    "COPY --chown=bun:bun . .",
    "USER bun",
    `EXPOSE ${c.port}`,
    `CMD ${json(["bun", "run", pathArg(c.str("entry", "src/index.ts"), "entry")])}`,
  ],
  samples: [{}, { entry: "index.ts", port: 8080, version: "1.1" }],
  related: ["deno-dockerfile-generator", "nodejs-dockerfile-generator", "express-dockerfile-generator"],
};
const deno: AppDef = {
  slug: "deno-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Deno",
  label: "Deno",
  khLabel: "Deno",
  what: [
    "a Deno application with cached dependencies and only the permissions you list, run as the deno user",
    "កម្មវិធី Deno ជាមួយ dependencies ដែល cache និងសិទ្ធិដែលអ្នករាយតែប៉ុណ្ណោះ ដំណើរការជាអ្នកប្រើ deno",
  ],
  version: "2.1.4",
  port: 8000,
  hcCmd: undefined,
  extras: [
    entry("main.ts"),
    tx(
      "permissions",
      "--allow-net --allow-env",
      "Deno permission flags (never --allow-all or -A).",
      "ទង់សិទ្ធិ Deno (មិនដែល --allow-all ឬ -A)។",
    ),
  ],
  ignore: ign("common"),
  gen: (c) => {
    const perms = wordsArg(c.str("permissions", "--allow-net --allow-env"), "permissions");
    if (perms.some((x) => x === "-A" || x === "--allow-all" || !x.startsWith("--"))) invalid("permissions: list specific --allow-* flags");
    const file = pathArg(c.str("entry", "main.ts"), "entry");
    return [
      `FROM denoland/deno:${c.v}`,
      "WORKDIR /app",
      "COPY deno.json* deno.lock* ./",
      "COPY --chown=deno:deno . .",
      `RUN deno cache ${file}`,
      "USER deno",
      `EXPOSE ${c.port}`,
      `CMD ${json(["run", ...perms, file])}`,
    ];
  },
  samples: [{}, { entry: "src/server.ts", permissions: "--allow-net=0.0.0.0:8000 --allow-read=./public", port: 8000 }],
  related: ["bun-dockerfile-generator", "nodejs-dockerfile-generator", "worker-service-dockerfile-generator"],
  note: ["The Deno image has no shell tools, so no HEALTHCHECK is added.", "image Deno គ្មានឧបករណ៍ shell ដូច្នេះមិនបន្ថែម HEALTHCHECK ទេ។"],
};

export const NODE_APPS: AppDef[] = [nodejs, express, nest, next, nuxt, svelte, react, vue, angular, bun, deno];
export { NGINX_CONF, spaHc };
