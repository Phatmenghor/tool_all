/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from "vitest";
import { protocolTools } from "../tools/protocols";
import { toEngine } from "../core/spec";
import type { TextOut } from "../../shared/report";

const run = async (slug: string, input: string, o: Record<string, unknown> = {}): Promise<any> => {
  const r = await toEngine(protocolTools[slug])({ text: input, options: { input, ...o } });
  return (r as TextOut).text !== undefined ? (r as TextOut).text : r;
};
const AWS = { accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" };

describe("S3 presigned URL", () => {
  it("matches the AWS documentation vector", async () => {
    const r = await run("s3-presigned-url-generator", "", {
      ...AWS,
      bucket: "examplebucket",
      key: "test.txt",
      expires: 86400,
      datetime: "20130524T000000Z",
      style: "virtual-global",
    });
    expect(r.signature).toBe("aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
    expect(r.url).toBe(
      "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
    );
  });
  it("never leaks the secret", async () => {
    const r = await run("s3-presigned-url-generator", "", { ...AWS, bucket: "b-ucket", key: "k", datetime: "20240101T000000Z" });
    expect(JSON.stringify(r)).not.toContain(AWS.secretAccessKey);
    expect(JSON.stringify(r)).not.toContain("wJalrXUtn");
  });
  it("rejects bad input", async () => {
    await expect(run("s3-presigned-url-generator", "", { ...AWS, bucket: "Bad_Bucket", key: "k" })).rejects.toThrow();
    await expect(run("s3-presigned-url-generator", "", { ...AWS, bucket: "okbucket", key: "k", expires: 999999 })).rejects.toThrow();
  });
});

describe("connection builders", () => {
  it("encode credentials and mask the password by default", async () => {
    const r = await run("postgresql-connection-url-builder", "", {
      host: "h",
      port: 5432,
      database: "d",
      username: "u@x",
      password: "p@ss:w/rd#1",
    });
    expect(r.url).toBe("postgresql://u%40x:***@h:5432/d");
    expect(r.warnings.length).toBeGreaterThan(0);
    const real = await run("postgresql-connection-url-builder", "", {
      host: "h",
      port: 5432,
      database: "d",
      username: "u@x",
      password: "p@ss:w/rd#1",
      reveal: true,
    });
    expect(real.url).toBe("postgresql://u%40x:p%40ss%3Aw%2Frd%231@h:5432/d");
    expect(new URL(real.url).password).toBe("p%40ss%3Aw%2Frd%231");
    expect(decodeURIComponent(new URL(real.url).password)).toBe("p@ss:w/rd#1");
  });
  it("jdbc forms and libpq quoting", async () => {
    const j = await run("postgresql-connection-url-builder", "", {
      host: "a,b:5433",
      database: "d",
      username: "u",
      password: "x y",
      format: "jdbc",
      reveal: true,
    });
    expect(j.url).toBe("jdbc:postgresql://a,b:5433/d?user=u&password=x%20y");
    const l = await run("postgresql-connection-url-builder", "", {
      host: "h",
      port: 5432,
      database: "d",
      username: "u",
      password: "it's",
      format: "libpq",
      reveal: true,
    });
    expect(l.url).toContain("password='it\\'s'");
  });
  it("sql server quoting and oracle forms", async () => {
    const s = await run("sql-server-connection-url-builder", "", {
      host: "h",
      port: 1433,
      database: "d",
      username: "u",
      password: "a;b}",
      reveal: true,
    });
    expect(s.url).toContain("password={a;b}}}");
    const o1 = await run("oracle-jdbc-url-builder", "", { host: "h", port: 1521, database: "SVC", style: "service" });
    expect(o1.url).toBe("jdbc:oracle:thin:@//h:1521/SVC");
    const o2 = await run("oracle-jdbc-url-builder", "", { host: "h", port: 1521, database: "XE", style: "sid" });
    expect(o2.url).toBe("jdbc:oracle:thin:@h:1521:XE");
  });
  it("mongodb srv rules, redis and amqp vhost", async () => {
    await expect(run("mongodb-connection-uri-builder", "", { host: "a.example.com:27017", scheme: "mongodb+srv" })).rejects.toThrow();
    const r = await run("redis-connection-url-builder", "", { host: "c", port: 6379, database: 3, password: "p", reveal: true });
    expect(r.url).toBe("redis://:p@c:6379/3");
    await expect(run("redis-connection-url-builder", "", { host: "c", username: "u", password: "" })).rejects.toThrow();
    const a = await run("amqp-connection-url-builder", "", { host: "mq", vhost: "/", username: "guest", password: "guest", reveal: true });
    expect(a.url).toBe("amqp://guest:guest@mq:5672/%2F");
  });
  it("rejects hostile hosts", async () => {
    for (const h of ["a/b", "a b", "a@b", "a?b", ""]) await expect(run("redis-connection-url-builder", "", { host: h })).rejects.toThrow();
  });
  it("jdbc parser masks passwords", async () => {
    const r = await run(
      "jdbc-url-parser",
      "jdbc:postgresql://db1:5432,db2:5433/appdb?user=app&password=secret&ssl=true\njdbc:sqlserver://db:1433;databaseName=Sales;user=sa;password=abc\njdbc:oracle:thin:scott/tiger@db:1521:XE",
    );
    expect(JSON.stringify(r)).not.toContain("secret");
    expect(JSON.stringify(r)).not.toContain("tiger");
    expect(r.results[0].hosts).toHaveLength(2);
    expect(r.results[0].database).toBe("appdb");
    expect(r.results[1].properties.databaseName).toBe("Sales");
    expect(r.results[2].database).toBe("XE");
  });
});

describe("file, data, git, docker, maven, s3", () => {
  it("file URIs round trip", async () => {
    const b = await run("file-uri-builder", "C:\\Users\\me\\a b.txt\n\\\\srv\\share\\x.pdf\n/home/me/ខ្មែរ.txt\nrelative.txt");
    expect(b.results[0].uri).toBe("file:///C:/Users/me/a%20b.txt");
    expect(b.results[1].uri).toBe("file://srv/share/x.pdf");
    expect(b.results[2].uri).toBe("file:///home/me/%E1%9E%81%E1%9F%92%E1%9E%98%E1%9F%82%E1%9E%9A.txt");
    expect(b.results[3].uri).toBeNull();
    const p = await run("file-uri-parser", `${b.results[0].uri}\n${b.results[1].uri}\nfile:///etc/%2e%2e/passwd\nfile:///C|/x`);
    expect(p.results[0].windowsPath).toBe("C:\\Users\\me\\a b.txt");
    expect(p.results[1].windowsPath).toBe("\\\\srv\\share\\x.pdf");
    expect(p.results[2].warnings.join()).toMatch(/\.\./);
    expect(p.results[3].windowsPath).toBe("C:\\x");
  });
  it("data URI", async () => {
    const r = await run("data-uri-builder", "Hello", { mediaType: "text/plain", charset: "utf-8", base64: true });
    expect(r.uri).toBe("data:text/plain;charset=utf-8;base64,SGVsbG8=");
    expect((await run("data-uri-builder", "a b", { base64: false, charset: "" })).uri).toBe("data:text/plain,a%20b");
    await expect(run("data-uri-builder", "x", { mediaType: "bad" })).rejects.toThrow();
    await expect(run("data-uri-builder", "x".repeat(1_000_001))).rejects.toThrow();
  });
  it("git conversions", async () => {
    const r = await run(
      "git-repository-url-converter",
      "git@github.com:octocat/Hello-World.git\nhttps://user:pw@github.com/o/r\nssh://git@gitlab.example.com:2222/team/app.git",
    );
    expect(r.results[0].https).toBe("https://github.com/octocat/Hello-World.git");
    expect(JSON.stringify(r)).not.toContain("pw@");
    expect(r.results[1].sshScp).toBe("git@github.com:o/r.git");
    expect(r.results[2].https).toBe("https://gitlab.example.com/team/app.git");
    const az = await run("git-https-to-ssh-url-converter", "https://dev.azure.com/acme/web/_git/site");
    expect(az.results[0].sshScp).toBe("git@ssh.dev.azure.com:v3/acme/web/site");
    await expect(run("git-repository-url-converter", "not a remote")).rejects.toThrow();
  });
  it("docker references", async () => {
    const r = await run(
      "docker-registry-url-parser",
      `nginx\nghcr.io/owner/app:1.2.3\nlocalhost:5000/a/b@sha256:${"a".repeat(64)}\nBAD/Upper\nredis:7-alpine`,
    );
    expect(r.results[0].normalized).toBe("docker.io/library/nginx:latest");
    expect(r.results[1].registry).toBe("ghcr.io");
    expect(r.results[2].registry).toBe("localhost:5000");
    expect(r.results[3].valid).toBe(false);
    expect(r.results[4].manifestUrl).toBe("https://registry-1.docker.io/v2/library/redis/manifests/7-alpine");
  });
  it("maven and s3 object", async () => {
    const m = await run("maven-repository-url-builder", "", {
      groupId: "org.apache.commons",
      artifactId: "commons-lang3",
      version: "3.14.0",
    });
    expect(m.main).toBe("https://repo.maven.apache.org/maven2/org/apache/commons/commons-lang3/3.14.0/commons-lang3-3.14.0.jar");
    expect((await run("maven-repository-url-builder", "", { groupId: "a", artifactId: "b", version: "1-SNAPSHOT" })).main).toBeNull();
    const s = await run("s3-object-url-builder", "", { bucket: "my-bucket", key: "a b/c+d.txt", region: "eu-west-1" });
    expect(s.virtualHosted).toBe("https://my-bucket.s3.eu-west-1.amazonaws.com/a%20b/c%2Bd.txt");
    await expect(run("s3-object-url-builder", "", { bucket: "UPPER", key: "k" })).rejects.toThrow();
  });
  it("ldap, ssh, ftp, websocket", async () => {
    expect(
      (
        await run("ldap-url-builder", "", {
          host: "l",
          dn: "ou=people,dc=example,dc=com",
          attributes: "cn,mail",
          scope: "sub",
          filter: "(uid=jdoe)",
        })
      ).url,
    ).toBe("ldap://l/ou=people,dc=example,dc=com?cn,mail?sub?(uid=jdoe)");
    expect((await run("ssh-connection-uri-builder", "", { host: "s", port: 2222, username: "d", path: "/a b" })).uri).toBe(
      "ssh://d@s:2222/a%20b",
    );
    const f = await run("ftp-url-builder", "", {
      host: "f",
      username: "u",
      password: "p",
      path: "/etc/x",
      absolute: true,
      type: "i",
      reveal: true,
    });
    expect(f.url).toBe("ftp://u:p@f/%2Fetc/x;type=i");
    expect((await run("websocket-url-builder", "", { scheme: "wss", host: "h", path: "/s", params: "a=b" })).url).toBe("wss://h/s?a=b");
    await expect(run("websocket-url-builder", "", { host: "h", path: "/s#frag" })).rejects.toThrow();
  });
});
