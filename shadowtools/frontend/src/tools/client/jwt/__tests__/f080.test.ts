import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { jwtVerify } from "jose";
import { expect, it } from "vitest";
import { JWT_TOOLS } from "..";

const jar = join(homedir(), ".m2/repository/com/nimbusds/nimbus-jose-jwt/9.37.3/nimbus-jose-jwt-9.37.3.jar");
it.skipIf(process.platform !== "darwin" || hostname().split(".")[0] !== "Shadows-MacBook-Pro" || !existsSync(jar))(
  "java-jwt-code-generator interoperates with jose",
  async () => {
    const options = {
      algorithm: "HS256",
      issuer: "https://issuer.example",
      audience: "example",
      mode: "both",
      envVariable: "JWT_SECRET",
      lifetime: "10m",
    };
    const result = (await JWT_TOOLS["java-jwt-code-generator"].run({ options, text: "", files: [] } as never)) as { text: string };
    const cwd = mkdtempSync(join(tmpdir(), "f080-"));
    const secret = "x".repeat(32);
    try {
      writeFileSync(join(cwd, "JwtSupport.java"), result.text);
      writeFileSync(
        join(cwd, "Main.java"),
        `class Main {
      public static void main(String[] args) throws Exception {
        String token = JwtSupport.sign("example-user");
        if (!JwtSupport.verify(token).getSubject().equals("example-user")) throw new AssertionError();
        System.out.print(token);
      }
    }`,
      );
      execFileSync("javac", ["-cp", jar, "Main.java", "JwtSupport.java"], { cwd });
      const token = execFileSync("java", ["-cp", jar + ":.", "Main"], {
        cwd,
        encoding: "utf8",
        env: { ...process.env, JWT_SECRET: secret },
      });
      const { payload } = await jwtVerify(token, new Uint8Array(Buffer.from(secret)), {
        algorithms: ["HS256"],
        issuer: options.issuer,
        audience: options.audience,
      });
      expect(payload.sub).toBe("example-user");
      expect(payload.exp! - payload.iat!).toBe(600);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  },
  20000,
);
