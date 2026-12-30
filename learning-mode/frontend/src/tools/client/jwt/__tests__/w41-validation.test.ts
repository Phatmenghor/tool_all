import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { JWT_TOOLS } from "..";

async function generate(slug: string, algorithm = "HS512") {
  const options = { algorithm, issuer: "https://auth.example", audience: "orders", clockSkew: 17, envVariable: "TEST_KEY" };
  const result = await JWT_TOOLS[slug].run({ options, text: "", files: [] } as never);
  return (result as { text: string }).text;
}

it.each(["asp-net-core-jwt-configuration-generator", "csharp-jwt-code-generator"])("%s pins validation parameters", async (slug) => {
  const code = await generate(slug);
  for (const flag of ["ValidateIssuer", "ValidateAudience", "ValidateLifetime", "RequireExpirationTime", "ValidateIssuerSigningKey"]) {
    expect(code).toContain(flag + " = true");
  }
  expect(code).toMatch(/ValidAlgorithms\s*=\s*new\[\]\s*\{\s*SecurityAlgorithms\.HmacSha512\s*\}/);
  expect(code).toContain("ClockSkew = TimeSpan.FromSeconds(17)");
});

it("go-jwt-code-generator restricts parser and rejects audience mismatch", async () => {
  const code = await generate("go-jwt-code-generator");
  expect(code).toContain('jwt.WithValidMethods([]string{"HS512"})');
  expect(code).toContain("jwt.WithExpirationRequired()");
  expect(code).toContain("jwt.WithLeeway(17*time.Second)");
  expect(code).toMatch(/!slices\.ContainsFunc\(aud,.*slices\.Contains\(audiences, a\).*\s+return nil, errors.New\("invalid audience"\)/);
});

it("FastAPI passes the supplied bearer and exact policy to PyJWT", async () => {
  const code = await generate("fastapi-jwt-configuration-generator");
  execFileSync(
    "python3",
    [
      "-I",
      "-c",
      `
import os, sys
from unittest.mock import MagicMock
from types import SimpleNamespace
for name in ("fastapi", "fastapi.security", "jwt"):
    sys.modules[name] = MagicMock()
source = sys.stdin.read()
os.environ["TEST_KEY"] = "x" * 63
try:
    exec(source)
except RuntimeError as error:
    assert "64 bytes" in str(error)
else:
    raise AssertionError("accepted short HS512 key")
os.environ["TEST_KEY"] = "x" * 64
exec(source)
jwt.decode.return_value = {"sub": "abc"}
assert current_claims(SimpleNamespace(credentials="sample")) == {"sub": "abc"}
jwt.decode.assert_called_once_with("sample", "x"*64, algorithms=["HS512"],
    issuer="https://auth.example", audience=["orders"], leeway=17,
    options={"require": ["exp", "iat", "iss", "aud", "sub"]})
`,
    ],
    { input: code },
  );
});

it.each([
  ["HS256", 32],
  ["HS384", 48],
  ["HS512", 64],
] as const)("RFC 7518 section 3.2 minimum for %s", async (alg, bytes) => {
  expect(await generate("go-jwt-code-generator", alg)).toContain(`if len(secret) < ${bytes} {`);
  expect(await generate("fastapi-jwt-configuration-generator", alg)).toContain(`if len(_SECRET.encode()) < ${bytes}:`);
});
