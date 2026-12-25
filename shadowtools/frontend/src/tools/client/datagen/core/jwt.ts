/* Mock JWTs signed with HMAC-SHA256 and a throwaway key that is printed in the output; they grant access to nothing. */
export const MOCK_SECRET = "mock-secret-for-tests-only";

const b64url = (bytes: Uint8Array): string => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));

export async function mockJwt(payload: Record<string, unknown>, alg: "HS256" | "none" = "HS256"): Promise<string> {
  const head = enc({ alg, typ: "JWT" });
  const body = enc(payload);
  if (alg === "none") return `${head}.${body}.`;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(MOCK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}
