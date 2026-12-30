/* Dockerfile generation building blocks: language templates (single and multi-stage), non-root user, HEALTHCHECK, LABEL, COPY and RUN builders. Everything produced is re-parsed in the tests and must lint without errors. */

export const LANGS = ["node", "python", "java", "go", "rust", "php", "dotnet", "ruby", "static"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_VERSION: Record<Lang, string> = {
  node: "22",
  python: "3.12",
  java: "21",
  go: "1.23",
  rust: "1.82",
  php: "8.3",
  dotnet: "8.0",
  ruby: "3.3",
  static: "1.27",
};
export const DEFAULT_PORT: Record<Lang, number> = {
  node: 3000,
  python: 8000,
  java: 8080,
  go: 8080,
  rust: 8080,
  php: 80,
  dotnet: 8080,
  ruby: 3000,
  static: 80,
};
export type Family = "alpine" | "debian";

/** RUN line that creates an unprivileged user and group with a fixed numeric id. */
export function userLines(family: Family, user = "app", uid = 10001, home = false): string[] {
  return family === "alpine"
    ? [`RUN addgroup -S -g ${uid} ${user} && adduser -S -u ${uid} -G ${user}${home ? "" : " -H"} ${user}`]
    : [
        `RUN groupadd --system --gid ${uid} ${user} && useradd --system --uid ${uid} --gid ${user}${home ? " --create-home" : " --no-create-home"} ${user}`,
      ];
}

export type HcKind = "http-wget" | "http-curl" | "http-python" | "http-ruby" | "tcp" | "cmd" | "pg" | "mysql" | "redis";
export const HC_KINDS: readonly HcKind[] = ["http-wget", "http-curl", "http-python", "http-ruby", "tcp", "cmd", "pg", "mysql", "redis"];
export interface Hc {
  kind: HcKind;
  port: number;
  path: string;
  command: string;
  interval: string;
  timeout: string;
  startPeriod: string;
  retries: number;
}
/** The HEALTHCHECK instruction. Exit code 0 healthy, 1 unhealthy (the shell forms below always exit 0 or 1). */
export function healthcheckLine(h: Hc): string {
  const flags = `--interval=${h.interval} --timeout=${h.timeout} --start-period=${h.startPeriod} --retries=${h.retries}`;
  const url = `http://127.0.0.1:${h.port}${h.path.startsWith("/") ? h.path : `/${h.path}`}`;
  const body: Record<HcKind, string> = {
    "http-wget": `CMD wget -q --spider ${url} || exit 1`,
    "http-curl": `CMD curl -fsS -o /dev/null ${url} || exit 1`,
    "http-python": `CMD ["python", "-c", "import sys,urllib.request as u; sys.exit(0 if u.urlopen('${url}', timeout=3).status < 400 else 1)"]`,
    "http-ruby": `CMD ["ruby", "-rnet/http", "-e", "exit(Net::HTTP.get_response(URI('${url}')).code.to_i < 400 ? 0 : 1)"]`,
    tcp: `CMD nc -z 127.0.0.1 ${h.port} || exit 1`,
    cmd: `CMD ${h.command || "true"}`,
    pg: 'CMD pg_isready -U "${POSTGRES_USER:-postgres}" || exit 1',
    mysql: "CMD mysqladmin ping -h 127.0.0.1 --silent || exit 1",
    redis: "CMD redis-cli ping | grep -q PONG || exit 1",
  };
  return `HEALTHCHECK ${flags} ${body[h.kind]}`;
}
export const HC_TOOL: Record<HcKind, string> = {
  "http-wget": "wget (included in Alpine and busybox images)",
  "http-curl": "curl (install it in slim or distroless-free images)",
  "http-python": "python (no extra tool)",
  "http-ruby": "ruby (no extra tool)",
  tcp: "nc (netcat: busybox has it, Debian needs netcat-openbsd)",
  cmd: "your own command",
  pg: "pg_isready (PostgreSQL client tools)",
  mysql: "mysqladmin (MySQL or MariaDB client)",
  redis: "redis-cli",
};

export interface GenOptions {
  lang: Lang;
  version: string;
  port: number;
  multistage: boolean;
  nonRoot: boolean;
  healthcheck: boolean;
  workdir: string;
  start: string;
}

const cmdJson = (s: string): string =>
  `[${s
    .trim()
    .split(/\s+/)
    .map((w) => JSON.stringify(w))
    .join(", ")}]`;

/** A complete Dockerfile for a language. `start` overrides the default start command. */
export function genDockerfile(o: GenOptions): string {
  const v = o.version || DEFAULT_VERSION[o.lang];
  const wd = o.workdir || "/app";
  const L: string[] = ["# syntax=docker/dockerfile:1"];
  const hc = (kind: HcKind): string =>
    o.healthcheck
      ? healthcheckLine({ kind, port: o.port, path: "/", command: "", interval: "30s", timeout: "3s", startPeriod: "20s", retries: 3 })
      : "";
  const add = (...xs: string[]): void => {
    for (const x of xs) if (x !== "") L.push(x);
  };
  const user = (fam: Family, chown = ""): string[] =>
    o.nonRoot ? [...userLines(fam, "app", 10001, false), ...(chown ? [chown] : [])] : [];
  const u = (): string[] => (o.nonRoot ? ["USER app"] : []);
  const own = o.nonRoot ? "--chown=app:app " : "";
  const dock = `EXPOSE ${o.port}`;
  switch (o.lang) {
    case "node": {
      const start = cmdJson(o.start || "node server.js");
      if (o.multistage) {
        add(
          `FROM node:${v}-alpine AS deps`,
          `WORKDIR ${wd}`,
          "COPY package*.json ./",
          "RUN npm ci --omit=dev",
          "",
          `FROM node:${v}-alpine AS build`,
          `WORKDIR ${wd}`,
          "COPY package*.json ./",
          "RUN npm ci",
          "COPY . .",
          "RUN npm run build --if-present",
          "",
          `FROM node:${v}-alpine`,
          `WORKDIR ${wd}`,
          "ENV NODE_ENV=production",
          ...user("alpine"),
          `COPY ${own}--from=deps ${wd}/node_modules ./node_modules`,
          `COPY ${own}--from=build ${wd} ./`,
          ...u(),
          dock,
          hc("http-wget"),
          `CMD ${start}`,
        );
      } else
        add(
          `FROM node:${v}-alpine`,
          `WORKDIR ${wd}`,
          "ENV NODE_ENV=production",
          ...user("alpine"),
          `COPY ${own}package*.json ./`,
          "RUN npm ci --omit=dev",
          `COPY ${own}. .`,
          ...u(),
          dock,
          hc("http-wget"),
          `CMD ${start}`,
        );
      break;
    }
    case "python": {
      const start = cmdJson(o.start || "python app.py");
      if (o.multistage) {
        add(
          `FROM python:${v}-slim AS build`,
          "ENV PIP_NO_CACHE_DIR=1",
          "RUN python -m venv /opt/venv",
          "ENV PATH=/opt/venv/bin:$PATH",
          "COPY requirements.txt ./",
          "RUN pip install -r requirements.txt",
          "",
          `FROM python:${v}-slim`,
          "ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PATH=/opt/venv/bin:$PATH",
          `WORKDIR ${wd}`,
          ...user("debian"),
          "COPY --from=build /opt/venv /opt/venv",
          `COPY ${own}. .`,
          ...u(),
          dock,
          hc("http-python"),
          `CMD ${start}`,
        );
      } else
        add(
          `FROM python:${v}-slim`,
          "ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1",
          `WORKDIR ${wd}`,
          ...user("debian"),
          "COPY requirements.txt ./",
          "RUN pip install -r requirements.txt",
          `COPY ${own}. .`,
          ...u(),
          dock,
          hc("http-python"),
          `CMD ${start}`,
        );
      break;
    }
    case "java": {
      const start = cmdJson(o.start || "java -jar /app/app.jar");
      if (o.multistage) {
        add(
          `FROM maven:3.9-eclipse-temurin-${v} AS build`,
          "WORKDIR /src",
          "COPY pom.xml ./",
          "RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline",
          "COPY src ./src",
          "RUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests",
          "",
          `FROM eclipse-temurin:${v}-jre-alpine`,
          `WORKDIR ${wd}`,
          ...user("alpine"),
          `COPY ${own}--from=build /src/target/*.jar /app/app.jar`,
          ...u(),
          dock,
          hc("http-wget"),
          `ENTRYPOINT ${start}`,
        );
      } else
        add(
          `FROM maven:3.9-eclipse-temurin-${v}`,
          "WORKDIR /src",
          "COPY pom.xml ./",
          "RUN mvn -B -q dependency:go-offline",
          "COPY src ./src",
          "RUN mvn -B -q package -DskipTests && cp target/*.jar /app.jar",
          ...user("debian"),
          ...u(),
          dock,
          `ENTRYPOINT ${cmdJson(o.start || "java -jar /app.jar")}`,
        );
      break;
    }
    case "go": {
      const start = cmdJson(o.start || "/app");
      if (o.multistage) {
        add(
          `FROM golang:${v}-alpine AS build`,
          "WORKDIR /src",
          "COPY go.mod go.sum ./",
          "RUN --mount=type=cache,target=/go/pkg/mod go mod download",
          "COPY . .",
          "RUN --mount=type=cache,target=/go/pkg/mod CGO_ENABLED=0 go build -trimpath -o /out/app .",
          "",
          "FROM alpine:3.20",
          ...user("alpine"),
          "COPY --from=build /out/app /app",
          ...u(),
          dock,
          hc("http-wget"),
          `ENTRYPOINT ${start}`,
        );
      } else
        add(
          `FROM golang:${v}-alpine`,
          "WORKDIR /src",
          "COPY go.mod go.sum ./",
          "RUN go mod download",
          "COPY . .",
          "RUN CGO_ENABLED=0 go build -trimpath -o /app .",
          ...user("alpine"),
          ...u(),
          dock,
          `ENTRYPOINT ${start}`,
        );
      break;
    }
    case "rust": {
      const start = cmdJson(o.start || "/usr/local/bin/app");
      if (o.multistage) {
        add(
          `FROM rust:${v}-slim AS build`,
          "WORKDIR /src",
          "COPY Cargo.toml Cargo.lock ./",
          "COPY src ./src",
          "RUN cargo build --release --locked && cp target/release/app /out-app",
          "",
          "FROM debian:bookworm-slim",
          ...user("debian"),
          "COPY --from=build /out-app /usr/local/bin/app",
          ...u(),
          dock,
          `ENTRYPOINT ${start}`,
        );
      } else
        add(
          `FROM rust:${v}-slim`,
          "WORKDIR /src",
          "COPY Cargo.toml Cargo.lock ./",
          "COPY src ./src",
          "RUN cargo build --release --locked && cp target/release/app /usr/local/bin/app",
          ...user("debian"),
          ...u(),
          dock,
          `ENTRYPOINT ${start}`,
        );
      break;
    }
    case "php": {
      if (o.multistage) {
        add(
          "FROM composer:2 AS vendor",
          "WORKDIR /app",
          "COPY composer.json composer.lock ./",
          "RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist",
          "COPY . .",
          "RUN composer dump-autoload --optimize --no-dev",
          "",
          `FROM php:${v}-apache`,
          "WORKDIR /var/www/html",
          `COPY ${own}--from=vendor /app ./`,
          dock,
          hc("http-curl"),
        );
      } else add(`FROM php:${v}-apache`, "WORKDIR /var/www/html", `COPY ${own}. .`, dock, hc("http-curl"));
      if (o.nonRoot)
        L.push(
          "# note: the official php apache image starts as root to bind port 80; run php-fpm or set APACHE_RUN_USER and a port above 1024 to drop root",
        );
      break;
    }
    case "dotnet": {
      const start = cmdJson(o.start || "dotnet App.dll");
      add(
        `FROM mcr.microsoft.com/dotnet/sdk:${v} AS build`,
        "WORKDIR /src",
        "COPY *.csproj ./",
        "RUN dotnet restore",
        "COPY . .",
        "RUN dotnet publish -c Release -o /out --no-restore",
        "",
        `FROM mcr.microsoft.com/dotnet/aspnet:${v}`,
        "WORKDIR /app",
        "ENV ASPNETCORE_URLS=http://+:" + o.port,
        ...user("debian"),
        `COPY ${own}--from=build /out ./`,
        ...u(),
        dock,
        `ENTRYPOINT ${start}`,
      );
      if (o.healthcheck)
        L.push("# healthcheck: the aspnet image has no curl or wget; define healthcheck in the compose file with a tool you add");
      break;
    }
    case "ruby": {
      const start = cmdJson(o.start || "bundle exec ruby app.rb");
      if (o.multistage)
        add(
          `FROM ruby:${v} AS build`,
          "ENV BUNDLE_WITHOUT=development:test BUNDLE_PATH=/usr/local/bundle",
          "WORKDIR /src",
          "COPY Gemfile Gemfile.lock ./",
          "RUN bundle install",
          "",
          `FROM ruby:${v}-slim`,
          "ENV BUNDLE_WITHOUT=development:test BUNDLE_PATH=/usr/local/bundle",
          `WORKDIR ${wd}`,
          ...user("debian"),
          `COPY ${own}--from=build /usr/local/bundle /usr/local/bundle`,
          `COPY ${own}. .`,
          ...u(),
          dock,
          hc("http-ruby"),
          `CMD ${start}`,
        );
      else
        add(
          `FROM ruby:${v}-slim`,
          "ENV BUNDLE_WITHOUT=development:test",
          `WORKDIR ${wd}`,
          ...user("debian"),
          "COPY Gemfile Gemfile.lock ./",
          "RUN bundle install",
          `COPY ${own}. .`,
          ...u(),
          dock,
          hc("http-ruby"),
          `CMD ${start}`,
        );
      break;
    }
    case "static": {
      if (o.multistage)
        add(
          "FROM node:22-alpine AS build",
          "WORKDIR /src",
          "COPY package*.json ./",
          "RUN npm ci",
          "COPY . .",
          "RUN npm run build",
          "",
          `FROM nginx:${v}-alpine`,
          "COPY --from=build /src/dist /usr/share/nginx/html",
          dock,
          hc("http-wget"),
        );
      else add(`FROM nginx:${v}-alpine`, "COPY . /usr/share/nginx/html", dock, hc("http-wget"));
      if (o.nonRoot) L.push("# note: use nginxinc/nginx-unprivileged to run nginx without root (it listens on 8080)");
      break;
    }
  }
  return `${L.join("\n")}\n`;
}

// ------------------------------------------------------------------------------------------------- small instruction builders
export const OCI_LABELS: Record<string, string> = {
  title: "org.opencontainers.image.title",
  description: "org.opencontainers.image.description",
  version: "org.opencontainers.image.version",
  authors: "org.opencontainers.image.authors",
  vendor: "org.opencontainers.image.vendor",
  licenses: "org.opencontainers.image.licenses",
  source: "org.opencontainers.image.source",
  url: "org.opencontainers.image.url",
  documentation: "org.opencontainers.image.documentation",
  revision: "org.opencontainers.image.revision",
  created: "org.opencontainers.image.created",
};
/** LABEL instruction with every key quoted safely. */
export function labelLine(pairs: readonly [string, string][]): string {
  const q = (s: string): string => JSON.stringify(s);
  return pairs.length === 0
    ? ""
    : `LABEL ${pairs.map(([k, v]) => `${/^[A-Za-z0-9._-]+$/.test(k) ? k : q(k)}=${q(v)}`).join(" \\\n      ")}`;
}
export const copyLine = (o: {
  sources: string[];
  dest: string;
  from?: string;
  chown?: string;
  chmod?: string;
  add?: boolean;
  link?: boolean;
  exclude?: string;
}): string => {
  const f = [
    o.from ? `--from=${o.from}` : "",
    o.chown ? `--chown=${o.chown}` : "",
    o.chmod ? `--chmod=${o.chmod}` : "",
    o.link ? "--link" : "",
  ].filter(Boolean);
  const words = [...o.sources, o.dest];
  const json = words.some((w) => /\s/.test(w));
  return [o.add ? "ADD" : "COPY", ...f, json ? JSON.stringify(words) : words.join(" ")].join(" ");
};
