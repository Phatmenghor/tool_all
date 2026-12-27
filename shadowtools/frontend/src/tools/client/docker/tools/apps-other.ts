/* Application Dockerfile definitions: Python, FastAPI, Flask, Django, AI model service, PHP, Laravel, Go, Rust, ASP.NET Core, Rails, Nginx, Apache, static site, worker and scheduled job. */
import { ign, json, pathArg, wordsArg, type AppDef, type Ctx } from "../core/c-apps";
import { bo, invalid, se, tx } from "../core/c-kit";
import { NGINX_CONF, spaHc } from "./apps-node";

const pyHc = ({ port, path }: { port: number; path: string }) =>
  `python -c "import sys,urllib.request as u; sys.exit(0 if u.urlopen('http://127.0.0.1:${port}${path}', timeout=3).status < 400 else 1)"`;
const wget = ({ port, path }: { port: number; path: string }) => `wget -q --spider http://127.0.0.1:${port}${path} || exit 1`;
const req = tx(
  "requirements",
  "requirements.txt",
  "Requirements file (pin versions, ideally with hashes).",
  "ឯកសារ requirements (ចាក់សោកំណែ ល្អបំផុតជាមួយ hash)។",
);
const modOpt = (def: string, what: string) => tx("module", def, `${what} module:object path.`, `ផ្លូវ module:object របស់ ${what}។`);
const ident = (v: string, what: string) =>
  /^[A-Za-z_][A-Za-z0-9_.]*(:[A-Za-z_][A-Za-z0-9_]*)?$/.test(v) ? v : invalid(`${what}: ${v.slice(0, 40)}`);
const ignPy = ign("common", "python");

/** Builder stage creating a virtualenv, runtime stage on slim as a fixed non-root user. */
function py(c: Ctx, pre: string[], cmd: string[], env: string[] = [], post: string[] = [], pipExtra = ""): string[] {
  const r = pathArg(c.str("requirements", "requirements.txt"), "requirements");
  return [
    `FROM python:${c.v}-slim AS build`,
    "WORKDIR /app",
    "RUN python -m venv /opt/venv",
    "ENV PATH=/opt/venv/bin:$PATH",
    `COPY ${r} ./`,
    `RUN --mount=type=cache,target=/root/.cache/pip pip install --no-cache-dir ${pipExtra}-r ${r}`,
    "",
    `FROM python:${c.v}-slim`,
    "RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app",
    "WORKDIR /app",
    "COPY --from=build /opt/venv /opt/venv",
    "ENV PATH=/opt/venv/bin:$PATH PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1",
    ...env,
    ...pre,
    "COPY --chown=app:app . .",
    ...post,
    "USER 10001:10001",
    `EXPOSE ${c.port}`,
    `CMD ${json(cmd)}`,
  ];
}
const python: AppDef = {
  slug: "python-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Python",
  label: "Python",
  khLabel: "Python",
  what: [
    "a Python application: dependencies installed into a virtualenv in a build stage, copied to a slim runtime image, non-root",
    "កម្មវិធី Python៖ dependencies ដែលដំឡើងក្នុង virtualenv នៅដំណាក់កាល build ចម្លងទៅ image runtime slim មិនមែន root",
  ],
  version: "3.12",
  port: 8000,
  hcCmd: pyHc,
  extras: [req, tx("command", "python app.py", "Start command (plain words).", "ពាក្យបញ្ជាចាប់ផ្តើម (ពាក្យធម្មតា)។")],
  ignore: ignPy,
  gen: (c) => py(c, [], wordsArg(c.str("command", "python app.py"), "command")),
  samples: [{}, { command: "python -m myapp", version: "3.13", port: 9000 }],
  related: ["fastapi-dockerfile-generator", "flask-dockerfile-generator", "django-dockerfile-generator"],
};
const fastapi: AppDef = {
  slug: "fastapi-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ FastAPI",
  label: "FastAPI",
  khLabel: "FastAPI",
  what: [
    "a FastAPI application served by uvicorn on 0.0.0.0 inside a virtualenv-based slim image",
    "កម្មវិធី FastAPI ដែលបម្រើដោយ uvicorn លើ 0.0.0.0 ក្នុង image slim ផ្អែកលើ virtualenv",
  ],
  version: "3.12",
  port: 8000,
  hcCmd: pyHc,
  extras: [req, modOpt("app.main:app", "ASGI app")],
  ignore: ignPy,
  gen: (c) => py(c, [], ["uvicorn", ident(c.str("module", "app.main:app"), "module"), "--host", "0.0.0.0", "--port", String(c.port)]),
  samples: [{}, { module: "main:app", port: 8080 }],
  related: ["flask-dockerfile-generator", "ai-model-service-dockerfile-generator", "python-dockerfile-generator"],
  note: ["requirements must include uvicorn.", "requirements ត្រូវមាន uvicorn។"],
};
const flask: AppDef = {
  slug: "flask-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Flask",
  label: "Flask",
  khLabel: "Flask",
  what: [
    "a Flask application served by gunicorn (never the development server) in a slim non-root image",
    "កម្មវិធី Flask ដែលបម្រើដោយ gunicorn (មិនដែលម៉ាស៊ីនមេអភិវឌ្ឍន៍) ក្នុង image slim មិនមែន root",
  ],
  version: "3.12",
  port: 8000,
  hcCmd: pyHc,
  extras: [req, modOpt("app:app", "WSGI app"), tx("workers", "2", "Gunicorn worker processes.", "ដំណើរការ worker របស់ Gunicorn។")],
  ignore: ignPy,
  gen: (c) => {
    const w = c.str("workers", "2");
    if (!/^[1-9]\d?$/.test(w)) invalid("workers");
    return py(c, [], ["gunicorn", "--bind", `0.0.0.0:${c.port}`, "--workers", w, ident(c.str("module", "app:app"), "module")]);
  },
  samples: [{}, { module: "wsgi:app", workers: "4", port: 5000 }],
  related: ["django-dockerfile-generator", "fastapi-dockerfile-generator", "python-dockerfile-generator"],
  note: ["requirements must include gunicorn.", "requirements ត្រូវមាន gunicorn។"],
};
const django: AppDef = {
  slug: "django-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Django",
  label: "Django",
  khLabel: "Django",
  what: [
    "a Django application served by gunicorn with optional collectstatic at build time, non-root",
    "កម្មវិធី Django ដែលបម្រើដោយ gunicorn ជាមួយ collectstatic ស្រេចចិត្តពេល build មិនមែន root",
  ],
  version: "3.12",
  port: 8000,
  hcCmd: pyHc,
  extras: [
    req,
    modOpt("config.wsgi:application", "WSGI"),
    bo(
      "collectstatic",
      false,
      "Run collectstatic during the build (needs settings that do not require a database).",
      "ដំណើរការ collectstatic ពេល build (ត្រូវការ settings ដែលមិនត្រូវការមូលដ្ឋានទិន្នន័យ)។",
    ),
  ],
  ignore: [...ignPy, "db.sqlite3", "media"],
  gen: (c) =>
    py(
      c,
      [],
      ["gunicorn", "--bind", `0.0.0.0:${c.port}`, "--workers", "3", ident(c.str("module", "config.wsgi:application"), "module")],
      ["ENV DJANGO_SETTINGS_MODULE=config.settings"],
      c.flag("collectstatic", false) ? ["RUN python manage.py collectstatic --noinput"] : [],
    ),
  samples: [{}, { collectstatic: true, module: "shop.wsgi:application", port: 8080 }],
  related: ["flask-dockerfile-generator", "python-dockerfile-generator", "fastapi-dockerfile-generator"],
  note: [
    "Set SECRET_KEY, ALLOWED_HOSTS and database settings through environment variables at run time, never in the image.",
    "កំណត់ SECRET_KEY, ALLOWED_HOSTS និងការកំណត់មូលដ្ឋានទិន្នន័យតាមអថេរបរិស្ថានពេលដំណើរការ មិនដាក់ក្នុង image ទេ។",
  ],
};
const ai: AppDef = {
  slug: "ai-model-service-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់សេវា AI Model",
  label: "AI model service",
  khLabel: "សេវា AI model",
  what: [
    "a Python model-serving API (uvicorn) whose model files stay outside the image in a mounted /models directory",
    "API បម្រើ model Python (uvicorn) ដែលឯកសារ model នៅក្រៅ image ក្នុងថត /models ដែល mount",
  ],
  version: "3.12",
  port: 8000,
  hcCmd: pyHc,
  extras: [
    req,
    modOpt("main:app", "ASGI app"),
    bo(
      "cpuTorch",
      false,
      "Install PyTorch from the CPU wheel index (much smaller image).",
      "ដំឡើង PyTorch ពី index wheel CPU (image តូចជាងច្រើន)។",
    ),
  ],
  ignore: [...ignPy, "models", "*.safetensors", "*.gguf", "*.onnx", "*.pt"],
  gen: (c) =>
    py(
      c,
      ["RUN mkdir -p /models && chown app:app /models"],
      ["uvicorn", ident(c.str("module", "main:app"), "module"), "--host", "0.0.0.0", "--port", String(c.port)],
      ["ENV MODEL_DIR=/models HF_HOME=/models/.cache"],
      ["VOLUME /models"],
      c.flag("cpuTorch", false) ? "--extra-index-url https://download.pytorch.org/whl/cpu " : "",
    ),
  samples: [{}, { cpuTorch: true, module: "serve:app", port: 8080 }],
  related: ["fastapi-dockerfile-generator", "python-dockerfile-generator", "worker-service-dockerfile-generator"],
  note: [
    "No GPU support is generated: for CUDA start from an nvidia/cuda base image and run with the NVIDIA container toolkit. Model files are mounted, not baked in, so check their licence and size.",
    "មិនបង្កើតការគាំទ្រ GPU ទេ៖ សម្រាប់ CUDA ចាប់ផ្តើមពី base image nvidia/cuda ហើយដំណើរការជាមួយ NVIDIA container toolkit។ ឯកសារ model ត្រូវបាន mount មិនដាក់ក្នុង image ទេ ដូច្នេះពិនិត្យអាជ្ញាប័ណ្ណ និងទំហំរបស់វា។",
  ],
};

function php(c: Ctx, docroot: string, laravel: boolean): string[] {
  return [
    "FROM composer:2 AS vendor",
    "WORKDIR /app",
    "COPY composer.json composer.lock ./",
    "RUN --mount=type=cache,target=/tmp/cache composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction",
    "COPY . .",
    "RUN composer dump-autoload --no-dev --optimize --no-interaction",
    "",
    `FROM php:${c.v}-apache`,
    `ENV APACHE_DOCUMENT_ROOT=/var/www/html${docroot}`,
    'RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \\',
    " && a2enmod rewrite headers \\",
    " && sed -ri -e 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/*.conf /etc/apache2/apache2.conf /etc/apache2/conf-available/*.conf \\",
    " && sed -ri -e 's/Listen 80$/Listen 8080/' /etc/apache2/ports.conf \\",
    " && sed -ri -e 's/<VirtualHost \\*:80>/<VirtualHost *:8080>/' /etc/apache2/sites-available/*.conf \\",
    " && chown -R www-data:www-data /var/run/apache2 /var/lock/apache2 /var/log/apache2",
    "WORKDIR /var/www/html",
    "COPY --from=vendor --chown=www-data:www-data /app ./",
    ...(laravel
      ? [
          "ENV APP_ENV=production APP_DEBUG=false",
          "RUN mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache && chown -R www-data:www-data storage bootstrap/cache",
        ]
      : []),
    "USER www-data",
    "EXPOSE 8080",
    'CMD ["apache2-foreground"]',
  ];
}
const phpHc = ({ path }: { port: number; path: string }) => `curl -fsS http://127.0.0.1:8080${path} || exit 1`;
const phpApp: AppDef = {
  slug: "php-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ PHP",
  label: "PHP",
  khLabel: "PHP",
  what: [
    "a PHP application on Apache with Composer dependencies from a separate stage, production php.ini and Apache on port 8080 as www-data",
    "កម្មវិធី PHP លើ Apache ជាមួយ dependencies Composer ពីដំណាក់កាលដាច់ដោយឡែក php.ini production និង Apache លើច្រក 8080 ជា www-data",
  ],
  version: "8.3",
  port: 8080,
  hcCmd: phpHc,
  extras: [
    tx("docroot", "", "Document root below /var/www/html (for example /public).", "document root ក្រោម /var/www/html (ឧទាហរណ៍ /public)។"),
  ],
  ignore: ign("common", "php"),
  gen: (c) => {
    const d = c.str("docroot", "");
    if (d && !/^\/[A-Za-z0-9_./-]{0,60}$/.test(d)) invalid("docroot");
    return php(c, d, false);
  },
  samples: [{}, { docroot: "/public", version: "8.2" }],
  related: ["laravel-dockerfile-generator", "apache-http-server-dockerfile-generator", "nginx-dockerfile-generator"],
  note: ["The container always listens on 8080.", "container ស្តាប់លើ 8080 ជានិច្ច។"],
};
const laravel: AppDef = {
  ...phpApp,
  slug: "laravel-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Laravel",
  label: "Laravel",
  khLabel: "Laravel",
  what: [
    "a Laravel application on Apache with the public folder as document root, writable storage and bootstrap/cache, production settings",
    "កម្មវិធី Laravel លើ Apache ជាមួយថត public ជា document root storage និង bootstrap/cache ដែលសរសេរបាន ការកំណត់ production",
  ],
  extras: [],
  gen: (c) => php(c, "/public", true),
  samples: [{}, { version: "8.4", dockerignore: false }],
  related: ["php-dockerfile-generator", "nginx-dockerfile-generator", "apache-http-server-dockerfile-generator"],
  note: [
    "Run migrations and artisan optimize at deploy time, not in the image. APP_KEY comes from the environment.",
    "ដំណើរការ migration និង artisan optimize ពេល deploy មិនមែនក្នុង image ទេ។ APP_KEY មកពីបរិស្ថាន។",
  ],
};

const go: AppDef = {
  slug: "go-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Go",
  label: "Go",
  khLabel: "Go",
  what: [
    "a statically linked Go binary built with module and build caches and copied to a distroless static nonroot image",
    "binary Go ដែលភ្ជាប់ឋិតិវន្តដែល build ជាមួយ cache module និង build ហើយចម្លងទៅ image distroless static nonroot",
  ],
  version: "1.23",
  port: 8080,
  hcCmd: undefined,
  extras: [tx("package", "./cmd/server", "Package to build (path starting with ./).", "កញ្ចប់ដែលត្រូវ build (ផ្លូវចាប់ផ្តើមដោយ ./)។")],
  ignore: ign("common", "go"),
  gen: (c) => {
    const pkg = c.str("package", "./cmd/server");
    if (!/^\.(\/[A-Za-z0-9_./-]*)?$/.test(pkg) || pkg.includes("..")) invalid("package");
    return [
      `FROM golang:${c.v}-alpine AS build`,
      "WORKDIR /src",
      "COPY go.mod go.sum ./",
      "RUN --mount=type=cache,target=/go/pkg/mod go mod download",
      "COPY . .",
      `RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/app ${pkg}`,
      "",
      "FROM gcr.io/distroless/static-debian12:nonroot",
      "COPY --from=build /out/app /app",
      "USER nonroot:nonroot",
      `EXPOSE ${c.port}`,
      'ENTRYPOINT ["/app"]',
    ];
  },
  samples: [{}, { package: ".", version: "1.22", port: 9090 }],
  related: ["rust-dockerfile-generator", "worker-service-dockerfile-generator", "scheduled-job-dockerfile-generator"],
  note: [
    "The distroless image has no shell or HTTP client, so no HEALTHCHECK is added: use the orchestrator's probe or a health subcommand of your binary.",
    "image distroless គ្មាន shell ឬ HTTP client ដូច្នេះមិនបន្ថែម HEALTHCHECK ទេ៖ ប្រើ probe របស់ orchestrator ឬ subcommand health របស់ binary។",
  ],
};
const rust: AppDef = {
  slug: "rust-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Rust",
  label: "Rust",
  khLabel: "Rust",
  what: [
    "a Rust release binary built with cargo caches and copied to a distroless cc nonroot image",
    "binary release Rust ដែល build ជាមួយ cache cargo ហើយចម្លងទៅ image distroless cc nonroot",
  ],
  version: "1.82",
  port: 8080,
  hcCmd: undefined,
  extras: [tx("binary", "app", "Name of the binary (the package name in Cargo.toml).", "ឈ្មោះ binary (ឈ្មោះកញ្ចប់ក្នុង Cargo.toml)។")],
  ignore: ign("common", "rust"),
  gen: (c) => {
    const b = c.str("binary", "app");
    if (!/^[A-Za-z0-9_-]{1,60}$/.test(b)) invalid("binary");
    return [
      `FROM rust:${c.v}-slim AS build`,
      "WORKDIR /src",
      "COPY . .",
      `RUN --mount=type=cache,target=/usr/local/cargo/registry --mount=type=cache,target=/src/target cargo build --release --locked && cp target/release/${b} /out-app`,
      "",
      "FROM gcr.io/distroless/cc-debian12:nonroot",
      "COPY --from=build /out-app /app",
      "USER nonroot:nonroot",
      `EXPOSE ${c.port}`,
      'ENTRYPOINT ["/app"]',
    ];
  },
  samples: [{}, { binary: "server", version: "1.83", port: 3000 }],
  related: ["go-dockerfile-generator", "worker-service-dockerfile-generator", "scheduled-job-dockerfile-generator"],
  note: [
    "Needs Cargo.lock. The binary is dynamically linked to glibc; use a musl target with a static image if you need none. No HEALTHCHECK (distroless).",
    "ត្រូវការ Cargo.lock។ binary ភ្ជាប់ថាមវន្តជាមួយ glibc៖ ប្រើ target musl ជាមួយ image ឋិតិវន្តបើអ្នកមិនត្រូវការ។ គ្មាន HEALTHCHECK (distroless)។",
  ],
};
const dotnet: AppDef = {
  slug: "asp-net-core-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ ASP.NET Core",
  label: "ASP.NET Core",
  khLabel: "ASP.NET Core",
  what: [
    "an ASP.NET Core application restored and published in the SDK image and run on the aspnet image as the built-in app user on port 8080",
    "កម្មវិធី ASP.NET Core ដែល restore និង publish ក្នុង image SDK ហើយដំណើរការលើ image aspnet ជាអ្នកប្រើ app ដែលភ្ជាប់មកជាមួយលើច្រក 8080",
  ],
  version: "8.0",
  port: 8080,
  hcCmd: undefined,
  extras: [
    tx("project", "src/App/App.csproj", "Project file to publish.", "ឯកសារគម្រោងដែលត្រូវ publish។"),
    tx("assembly", "App.dll", "Assembly started by dotnet.", "assembly ដែលចាប់ផ្តើមដោយ dotnet។"),
  ],
  ignore: ign("common", "dotnet"),
  gen: (c) => {
    const proj = pathArg(c.str("project", "src/App/App.csproj"), "project");
    const asm = c.str("assembly", "App.dll");
    if (!/^[A-Za-z0-9_.-]+\.dll$/.test(asm)) invalid("assembly");
    const dir = proj.includes("/") ? proj.slice(0, proj.lastIndexOf("/") + 1) : "";
    return [
      `FROM mcr.microsoft.com/dotnet/sdk:${c.v} AS build`,
      "WORKDIR /src",
      `COPY ${proj} ${dir || "./"}`,
      `RUN --mount=type=cache,target=/root/.nuget/packages dotnet restore ${proj}`,
      "COPY . .",
      `RUN --mount=type=cache,target=/root/.nuget/packages dotnet publish ${proj} -c Release -o /out --no-restore /p:UseAppHost=false`,
      "",
      `FROM mcr.microsoft.com/dotnet/aspnet:${c.v}`,
      "WORKDIR /app",
      `ENV ASPNETCORE_URLS=http://+:${c.port} DOTNET_EnableDiagnostics=0`,
      "COPY --from=build /out .",
      "USER app",
      `EXPOSE ${c.port}`,
      `ENTRYPOINT ["dotnet", "${asm}"]`,
    ];
  },
  samples: [{}, { version: "9.0", project: "Api/Api.csproj", assembly: "Api.dll", port: 8081 }],
  related: ["worker-service-dockerfile-generator", "nginx-dockerfile-generator", "java-dockerfile-generator"],
  note: [
    "The user app exists in the .NET 8 and newer images. The aspnet image has no curl or wget, so no HEALTHCHECK is added.",
    "អ្នកប្រើ app មានក្នុង image .NET 8 និងថ្មីជាង។ image aspnet គ្មាន curl ឬ wget ដូច្នេះមិនបន្ថែម HEALTHCHECK ទេ។",
  ],
};
const rails: AppDef = {
  slug: "ruby-on-rails-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Ruby on Rails",
  label: "Ruby on Rails",
  khLabel: "Ruby on Rails",
  what: [
    "a Rails application with gems installed in a build stage, assets precompiled with a dummy key and a slim non-root runtime",
    "កម្មវិធី Rails ជាមួយ gems ដែលដំឡើងក្នុងដំណាក់កាល build assets ដែល precompile ជាមួយសោសាកល្បង និង runtime slim មិនមែន root",
  ],
  version: "3.3",
  port: 3000,
  hcCmd: ({ port, path }) =>
    `ruby -rnet/http -e "exit(Net::HTTP.get_response(URI('http://127.0.0.1:${port}${path}')).code.to_i < 400 ? 0 : 1)"`,
  extras: [bo("postgres", true, "Include the PostgreSQL client library (libpq).", "រួមបញ្ចូលបណ្ណាល័យ client PostgreSQL (libpq)។")],
  ignore: ign("common", "ruby"),
  gen: (c) => {
    const pg = c.flag("postgres", true);
    return [
      `FROM ruby:${c.v}-slim AS build`,
      `RUN apt-get update -qq && apt-get install --no-install-recommends -y build-essential git pkg-config${pg ? " libpq-dev" : ""} && rm -rf /var/lib/apt/lists/*`,
      "WORKDIR /rails",
      'ENV RAILS_ENV=production BUNDLE_DEPLOYMENT=1 BUNDLE_WITHOUT="development:test"',
      "COPY Gemfile Gemfile.lock ./",
      "RUN bundle install && rm -rf ~/.bundle/ /usr/local/bundle/ruby/*/cache",
      "COPY . .",
      "RUN SECRET_KEY_BASE_DUMMY=1 ./bin/rails assets:precompile",
      "",
      `FROM ruby:${c.v}-slim`,
      `RUN apt-get update -qq && apt-get install --no-install-recommends -y${pg ? " libpq5" : " libjemalloc2"} && rm -rf /var/lib/apt/lists/*`,
      "RUN groupadd --system --gid 10001 rails && useradd --system --uid 10001 --gid rails --create-home rails",
      "WORKDIR /rails",
      'ENV RAILS_ENV=production BUNDLE_DEPLOYMENT=1 BUNDLE_WITHOUT="development:test"',
      "COPY --from=build /usr/local/bundle /usr/local/bundle",
      "COPY --from=build --chown=rails:rails /rails /rails",
      "USER 10001:10001",
      `EXPOSE ${c.port}`,
      `CMD ["./bin/rails", "server", "-b", "0.0.0.0", "-p", "${c.port}"]`,
    ];
  },
  samples: [{}, { postgres: false, version: "3.4", port: 8080 }],
  related: ["nodejs-dockerfile-generator", "nginx-dockerfile-generator", "worker-service-dockerfile-generator"],
  note: [
    "RAILS_MASTER_KEY and DATABASE_URL come from the environment at run time.",
    "RAILS_MASTER_KEY និង DATABASE_URL មកពីបរិស្ថានពេលដំណើរការ។",
  ],
};

const nginx: AppDef = {
  slug: "nginx-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Nginx",
  label: "Nginx",
  khLabel: "Nginx",
  what: [
    "unprivileged nginx on port 8080 with your configuration and static files",
    "nginx គ្មានសិទ្ធិលើច្រក 8080 ជាមួយការកំណត់ និងឯកសារឋិតិវន្តរបស់អ្នក",
  ],
  version: "1.27",
  port: 8080,
  hcCmd: spaHc,
  extras: [
    tx("conf", "nginx/default.conf", "Your server configuration file.", "ឯកសារការកំណត់ server របស់អ្នក។"),
    tx("html", "html", "Folder with the static files.", "ថតដែលមានឯកសារឋិតិវន្ត។"),
  ],
  ignore: ign("common"),
  gen: (c) => [
    `FROM nginxinc/nginx-unprivileged:${c.v}-alpine`,
    `COPY --chown=nginx:nginx ${pathArg(c.str("conf", "nginx/default.conf"), "conf")} /etc/nginx/conf.d/default.conf`,
    `COPY --chown=nginx:nginx ${pathArg(c.str("html", "html"), "html")}/ /usr/share/nginx/html/`,
    "USER nginx",
    "EXPOSE 8080",
    'CMD ["nginx", "-g", "daemon off;"]',
  ],
  samples: [{}, { conf: "deploy/site.conf", html: "dist", version: "1.26" }],
  related: ["static-website-dockerfile-generator", "apache-http-server-dockerfile-generator", "react-dockerfile-generator"],
  note: ["Your configuration must listen on 8080.", "ការកំណត់របស់អ្នកត្រូវស្តាប់លើ 8080។"],
};
const apache: AppDef = {
  slug: "apache-http-server-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Apache HTTP Server",
  label: "Apache HTTP Server",
  khLabel: "Apache HTTP Server",
  what: ["Apache httpd on port 8080 as www-data serving your static files", "Apache httpd លើច្រក 8080 ជា www-data ដែលបម្រើឯកសារឋិតិវន្តរបស់អ្នក"],
  version: "2.4",
  port: 8080,
  hcCmd: wget,
  extras: [tx("html", "public-html", "Folder with the static files.", "ថតដែលមានឯកសារឋិតិវន្ត។")],
  ignore: ign("common"),
  gen: (c) => [
    `FROM httpd:${c.v}-alpine`,
    "RUN sed -ri -e 's/^Listen 80$/Listen 8080/' /usr/local/apache2/conf/httpd.conf \\",
    " && chown -R www-data:www-data /usr/local/apache2/logs",
    `COPY --chown=www-data:www-data ${pathArg(c.str("html", "public-html"), "html")}/ /usr/local/apache2/htdocs/`,
    "USER www-data",
    "EXPOSE 8080",
    'CMD ["httpd-foreground"]',
  ],
  samples: [{}, { html: "dist" }],
  related: ["nginx-dockerfile-generator", "php-dockerfile-generator", "static-website-dockerfile-generator"],
  note: ["The container always listens on 8080.", "container ស្តាប់លើ 8080 ជានិច្ច។"],
};
const site: AppDef = {
  slug: "static-website-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់គេហទំព័រឋិតិវន្ត",
  label: "static website",
  khLabel: "គេហទំព័រឋិតិវន្ត",
  what: [
    "a static website on unprivileged nginx with gzip, long-lived asset caching and security headers, optionally built first with Node",
    "គេហទំព័រឋិតិវន្តលើ nginx គ្មានសិទ្ធិជាមួយ gzip caching asset រយៈពេលវែង និង header សុវត្ថិភាព ដោយ build ជាមុនជាមួយ Node ស្រេចចិត្ត",
  ],
  version: "22",
  port: 8080,
  hcCmd: spaHc,
  extras: [
    se(
      "build",
      ["none", "npm"],
      "none",
      "Build the site with npm first, or copy ready files.",
      "build គេហទំព័រជាមួយ npm ជាមុន ឬចម្លងឯកសារដែលរួចរាល់។",
    ),
    tx("siteDir", "dist", "Folder with the ready files, or the build output folder.", "ថតដែលមានឯកសាររួចរាល់ ឬថតលទ្ធផល build។"),
    bo("spa", false, "Route unknown paths to index.html (single-page app).", "ដាក់ផ្លូវមិនស្គាល់ទៅ index.html (កម្មវិធីទំព័រតែមួយ)។"),
  ],
  ignore: ign("common", "node"),
  gen: (c) => {
    const dir = pathArg(c.str("siteDir", "dist"), "siteDir");
    const build = c.sel("build", ["none", "npm"], "none") === "npm";
    return [
      ...(build
        ? [
            `FROM node:${c.v}-alpine AS build`,
            "WORKDIR /app",
            "COPY package.json package-lock.json ./",
            "RUN --mount=type=cache,target=/root/.npm npm ci",
            "COPY . .",
            "RUN npm run build",
            "",
          ]
        : []),
      "FROM nginxinc/nginx-unprivileged:1.27-alpine",
      ...NGINX_CONF(c.flag("spa", false)),
      build
        ? `COPY --from=build --chown=nginx:nginx /app/${dir}/ /usr/share/nginx/html/`
        : `COPY --chown=nginx:nginx ${dir}/ /usr/share/nginx/html/`,
      "USER nginx",
      "EXPOSE 8080",
      'CMD ["nginx", "-g", "daemon off;"]',
    ];
  },
  samples: [{}, { build: "npm", siteDir: "public", spa: true }],
  related: ["nginx-dockerfile-generator", "react-dockerfile-generator", "apache-http-server-dockerfile-generator"],
  note: ["The container always listens on 8080.", "container ស្តាប់លើ 8080 ជានិច្ច។"],
};

const RUNTIMES = ["node", "python", "go"] as const;
function daemonLike(c: Ctx, entrypoint: boolean): string[] {
  const rt = c.sel("runtime", RUNTIMES, "node");
  const cmd = wordsArg(c.str("command", rt === "node" ? "node worker.js" : rt === "python" ? "python worker.py" : "/app"), "command");
  const instr = entrypoint ? "ENTRYPOINT" : "CMD";
  if (rt === "go")
    return [
      `FROM golang:${c.v}-alpine AS build`,
      "WORKDIR /src",
      "COPY go.mod go.sum ./",
      "RUN --mount=type=cache,target=/go/pkg/mod go mod download",
      "COPY . .",
      'RUN --mount=type=cache,target=/go/pkg/mod CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/app .',
      "",
      "FROM gcr.io/distroless/static-debian12:nonroot",
      "COPY --from=build /out/app /app",
      "USER nonroot:nonroot",
      "STOPSIGNAL SIGTERM",
      `${instr} ["/app"]`,
    ];
  if (rt === "python")
    return [
      `FROM python:${c.v}-slim AS build`,
      "WORKDIR /app",
      "RUN python -m venv /opt/venv",
      "ENV PATH=/opt/venv/bin:$PATH",
      "COPY requirements.txt ./",
      "RUN --mount=type=cache,target=/root/.cache/pip pip install --no-cache-dir -r requirements.txt",
      "",
      `FROM python:${c.v}-slim`,
      "RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app",
      "WORKDIR /app",
      "COPY --from=build /opt/venv /opt/venv",
      "ENV PATH=/opt/venv/bin:$PATH PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1",
      "COPY --chown=app:app . .",
      "USER 10001:10001",
      "STOPSIGNAL SIGTERM",
      `${instr} ${json(cmd)}`,
    ];
  return [
    `FROM node:${c.v}-alpine AS deps`,
    "WORKDIR /app",
    "COPY package.json package-lock.json ./",
    "RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev",
    "",
    `FROM node:${c.v}-alpine`,
    "WORKDIR /app",
    "ENV NODE_ENV=production",
    "COPY --from=deps --chown=node:node /app/node_modules ./node_modules",
    "COPY --chown=node:node . .",
    "USER node",
    "STOPSIGNAL SIGTERM",
    `${instr} ${json(cmd)}`,
  ];
}
const runtimeOpt = se("runtime", RUNTIMES, "node", "Language runtime of the process.", "runtime ភាសានៃដំណើរការ។");
const worker: AppDef = {
  slug: "worker-service-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Worker Service",
  label: "worker service",
  khLabel: "worker service",
  what: [
    "a background worker with no listening port: exec-form CMD so it receives SIGTERM, non-root, multi-stage",
    "worker ផ្ទៃខាងក្រោយដែលគ្មានច្រកស្តាប់៖ CMD exec form ដើម្បីទទួល SIGTERM មិនមែន root multi-stage",
  ],
  version: "22",
  port: 0,
  net: false,
  extras: [
    runtimeOpt,
    tx(
      "command",
      "",
      "Start command (plain words); empty uses a default for the runtime.",
      "ពាក្យបញ្ជាចាប់ផ្តើម (ពាក្យធម្មតា)៖ ទទេប្រើលំនាំដើមសម្រាប់ runtime។",
    ),
  ],
  ignore: ign("common", "node", "python"),
  gen: (c) => daemonLike(c, false),
  samples: [{}, { runtime: "python", version: "3.12", command: "python -m jobs.consumer" }],
  related: ["scheduled-job-dockerfile-generator", "nodejs-dockerfile-generator", "python-dockerfile-generator"],
  note: [
    "Set the version to match the runtime (22 for node, 3.12 for python, 1.23 for go). No port, so no HEALTHCHECK: use a heartbeat file or the queue's own monitoring.",
    "កំណត់កំណែឱ្យត្រូវនឹង runtime (22 សម្រាប់ node, 3.12 សម្រាប់ python, 1.23 សម្រាប់ go)។ គ្មានច្រក ដូច្នេះគ្មាន HEALTHCHECK៖ ប្រើឯកសារ heartbeat ឬការត្រួតពិនិត្យរបស់ queue។",
  ],
};
const job: AppDef = {
  ...worker,
  slug: "scheduled-job-dockerfile-generator",
  kh: "ឧបករណ៍បង្កើត Dockerfile សម្រាប់ Scheduled Job",
  label: "scheduled job",
  khLabel: "scheduled job",
  what: [
    "a run-to-completion job image with ENTRYPOINT, meant for cron, a Kubernetes CronJob or docker run --rm, non-root",
    "image ការងារដែលដំណើរការរហូតចប់ជាមួយ ENTRYPOINT សម្រាប់ cron Kubernetes CronJob ឬ docker run --rm មិនមែន root",
  ],
  gen: (c) => [
    ...daemonLike(c, true),
    "# Run once:  docker run --rm --init IMAGE [arguments]",
    "# Schedule:  cron  0 3 * * *  docker run --rm IMAGE   (or a Kubernetes CronJob / systemd timer)",
  ],
  samples: [{}, { runtime: "go", version: "1.23" }],
  related: ["worker-service-dockerfile-generator", "docker-cron-job-generator", "python-dockerfile-generator"],
};

export const OTHER_APPS: AppDef[] = [
  python,
  fastapi,
  flask,
  django,
  ai,
  phpApp,
  laravel,
  go,
  rust,
  dotnet,
  rails,
  nginx,
  apache,
  site,
  worker,
  job,
];
