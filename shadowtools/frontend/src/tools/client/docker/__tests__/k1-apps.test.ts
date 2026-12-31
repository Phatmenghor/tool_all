import { expect, it } from "vitest";
import { DOCKER_ENGINES } from "..";
import { TextOut } from "../../shared/report";

// These image families independently identify the intended runtime of each template.
const runtimes: [string, string, ("custom" | "8080" | "none")?][] = [
  ["java", "eclipse-temurin"],
  ["spring-boot", "eclipse-temurin"],
  ["spring-boot-jar", "eclipse-temurin"],
  ["spring-boot-war", "tomcat", "8080"],
  ["spring-boot-native-image", "debian"],
  ["maven", "eclipse-temurin"],
  ["gradle", "eclipse-temurin"],
  ["nextjs", "node"],
  ["react", "nginxinc/nginx-unprivileged", "8080"],
  ["vue-js", "nginxinc/nginx-unprivileged", "8080"],
  ["angular", "nginxinc/nginx-unprivileged", "8080"],
  ["nuxt-js", "node"],
  ["sveltekit", "node"],
  ["nodejs", "node"],
  ["express", "node"],
  ["nestjs", "node"],
  ["python", "python"],
  ["fastapi", "python"],
  ["flask", "python"],
  ["django", "python"],
  ["php", "php", "8080"],
  ["laravel", "php", "8080"],
  ["go", "gcr.io/distroless/static-debian12"],
  ["rust", "gcr.io/distroless/cc-debian12"],
  ["asp-net-core", "mcr.microsoft.com/dotnet/aspnet"],
  ["ruby-on-rails", "ruby"],
  ["kotlin", "eclipse-temurin"],
  ["quarkus", "eclipse-temurin"],
  ["micronaut", "eclipse-temurin"],
  ["bun", "oven/bun"],
  ["deno", "denoland/deno"],
  ["nginx", "nginxinc/nginx-unprivileged", "8080"],
  ["apache-http-server", "httpd", "8080"],
  ["tomcat", "tomcat", "8080"],
  ["static-website", "nginxinc/nginx-unprivileged", "8080"],
  ["worker-service", "python", "none"],
  ["scheduled-job", "python", "none"],
  ["ai-model-service", "python"],
];

it.each(runtimes.map(([name, image, port], index) => [`${name}-dockerfile-generator`, image, port ?? "custom", 9100 + index] as const))(
  "%s",
  async (slug, image, mode, uniquePort) => {
    const options = { runtime: "python", healthcheck: false, ...(mode === "custom" ? { port: uniquePort } : {}) };
    const output = await DOCKER_ENGINES[slug]({ text: "", options });
    if (!(output instanceof TextOut)) throw new Error("Expected Dockerfile text");
    const finalFrom = [...output.text.matchAll(/^FROM (\S+)/gm)].at(-1)?.[1];
    expect(finalFrom?.split(":")[0]).toBe(image);
    const exposed = [...output.text.matchAll(/^EXPOSE (\d+)$/gm)].map((match) => Number(match[1]));
    expect(exposed).toEqual(mode === "none" ? [] : [mode === "8080" ? 8080 : uniquePort]);
    expect(output.text).not.toMatch(/^HEALTHCHECK /m);
    const command = output.text.match(/^(?:CMD|ENTRYPOINT) (\[.*\])$/m)?.[1];
    expect(JSON.parse(command ?? "null")).toEqual(expect.arrayContaining([expect.any(String)]));
  },
);
