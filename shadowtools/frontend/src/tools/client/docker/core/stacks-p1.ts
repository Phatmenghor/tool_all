/* Service catalog and stack builder for the Compose stack generators and the environment configuration generators. Images are pinned to specific tags known at the time of writing: newer tags may exist. Secrets are never written: passwords are ${VAR:?} references (or Docker secrets files) and .env.example gets placeholders. (part 1 of 3) */
import type { Json } from "./docker-common";

export type Publish = "loopback" | "all" | "none";
export type SecretsMode = "env" | "file";
export interface StackOpts {
  project: string;
  publish: Publish;
  healthchecks: boolean;
  restart: string;
  limits: boolean;
  secrets: SecretsMode;
  dbName: string;
  dbUser: string;
  appPort: number;
  /** Tuning profile for the same services. */
  mode: "default" | "dev" | "prod" | "test";
}
export const DEFAULT_STACK: StackOpts = {
  project: "myapp",
  publish: "loopback",
  healthchecks: true,
  restart: "unless-stopped",
  limits: false,
  secrets: "env",
  dbName: "app",
  dbUser: "app",
  appPort: 8080,
  mode: "default",
};

export interface Built {
  services: Record<string, Json>;
  volumes: string[];
  vars: Record<string, string>;
  secrets: string[];
  notes: string[];
}

export class Ctx {
  services: Record<string, Json> = {};
  volumes: string[] = [];
  vars: Record<string, string> = {};
  secretNames: string[] = [];
  svcSecrets: Record<string, string[]> = {};
  notes: string[] = [];
  constructor(
    readonly o: StackOpts,
    readonly parts: readonly string[],
  ) {}
  has = (p: string): boolean => this.parts.includes(p);
  /** Host port mapping respecting the publish mode. */
  port(host: number | string, container: number | string): string[] {
    if (this.o.publish === "none") return [];
    return [this.o.publish === "loopback" ? `127.0.0.1:${host}:${container}` : `${host}:${container}`];
  }
  /** A required environment variable (name + placeholder for .env.example). */
  v(name: string, placeholder = ""): string {
    this.vars[name] = placeholder;
    return `\${${name}:?set ${name} in .env}`;
  }
  /** Password entry for a service: env var or a Docker secrets file when the image supports *_FILE. */
  pw(svc: string, envVar: string, fileVar: string | null): [string, string] {
    if (this.o.secrets === "file" && fileVar) {
      const sn = envVar.toLowerCase();
      if (!this.secretNames.includes(sn)) this.secretNames.push(sn);
      (this.svcSecrets[svc] ??= []).push(sn);
      return [fileVar, `/run/secrets/${sn}`];
    }
    return [envVar, this.v(envVar, "change-me")];
  }
  add(name: string, svc: Json, volumes: string[] = []): void {
    this.services[name] = svc;
    for (const v of volumes) if (!this.volumes.includes(v)) this.volumes.push(v);
  }
  hc(test: string, o: { interval?: string; start?: string; retries?: number } = {}): Json | undefined {
    return this.o.healthchecks
      ? { test: ["CMD-SHELL", test], interval: o.interval ?? "10s", timeout: "5s", retries: o.retries ?? 5, start_period: o.start ?? "20s" }
      : undefined;
  }
  /** Depends-on entry that waits for the target's healthcheck when it has one. */
  dep(name: string): Json {
    return { [name]: { condition: this.o.healthchecks ? "service_healthy" : "service_started" } };
  }
}
export const clean = (o: Json): Json =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));

export type Part = (c: Ctx) => void;
export const dbEnvApp = (c: Ctx): Json => {
  const e: Json = {};
  const u = c.o.dbUser;
  const n = c.o.dbName;
  if (c.has("postgres")) {
    e.DB_HOST = "postgres";
    e.DB_PORT = "5432";
    e.DB_NAME = n;
    e.DB_USER = u;
    e.DB_PASSWORD = c.v("POSTGRES_PASSWORD", "change-me");
    e.DATABASE_URL = `postgresql://${u}:\${POSTGRES_PASSWORD}@postgres:5432/${n}`;
  }
  if (c.has("mysql") || c.has("mariadb")) {
    const h = c.has("mysql") ? "mysql" : "mariadb";
    e.DB_HOST = h;
    e.DB_PORT = "3306";
    e.DB_NAME = n;
    e.DB_USER = u;
    e.DB_PASSWORD = c.v("MYSQL_PASSWORD", "change-me");
  }
  if (c.has("mongodb")) e.MONGO_URL = `mongodb://root:\${MONGO_ROOT_PASSWORD}@mongodb:27017/${n}?authSource=admin`;
  if (c.has("redis")) {
    e.REDIS_HOST = "redis";
    e.REDIS_PORT = "6379";
  }
  if (c.has("kafka") || c.has("kafka-kraft")) e.KAFKA_BOOTSTRAP_SERVERS = "kafka:9092";
  if (c.has("rabbitmq")) e.RABBITMQ_URL = "amqp://rabbitmq:5672";
  if (c.has("mongodb")) c.v("MONGO_ROOT_PASSWORD", "change-me");
  return e;
};
export const appDeps = (c: Ctx): Json => {
  const d: Json = {};
  for (const [p, n] of [
    ["postgres", "postgres"],
    ["mysql", "mysql"],
    ["mariadb", "mariadb"],
    ["mongodb", "mongodb"],
    ["redis", "redis"],
    ["kafka", "kafka"],
    ["kafka-kraft", "kafka"],
    ["rabbitmq", "rabbitmq"],
  ] as const)
    if (c.has(p)) Object.assign(d, c.dep(n));
  return d;
};
export const appBase = (c: Ctx, dir: string, extra: Json = {}): Json =>
  clean({
    build: { context: `./${dir}` },
    ports: c.port(c.o.appPort, c.o.appPort),
    environment: { ...dbEnvApp(c), ...extra },
    depends_on: appDeps(c),
  });
