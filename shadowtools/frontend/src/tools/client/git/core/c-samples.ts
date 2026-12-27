/* Shared, obviously fake sample inputs for the review and security tools (reproducible, no real clock, no real secret). */
export const FAKE_GH_TOKEN = `ghp_${"a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8".slice(0, 36)}`;
export const FAKE_AWS_KEY = "AKIAZ7XQ2LMN4PKR8VTB";

export const SAMPLE_DIFF = `diff --git a/src/api/users.ts b/src/api/users.ts
index 3f2a1b0..9c8d7e6 100644
--- a/src/api/users.ts
+++ b/src/api/users.ts
@@ -10,9 +10,8 @@ import { db } from "../db";
 
-export function getUser(id: string) {
-  return db.users.find(id);
-}
+export function getUserById(id: string, includeDeleted = false) {
+  return db.users.find(id, { includeDeleted });
+}
 
 export const API_BASE = "https://api.example.com";
diff --git a/config/app.env b/config/app.env
new file mode 100644
index 0000000..a1b2c3d
--- /dev/null
+++ b/config/app.env
@@ -0,0 +1,3 @@
+DB_HOST=localhost
+GITHUB_TOKEN=${FAKE_GH_TOKEN}
+AWS_ACCESS_KEY_ID=${FAKE_AWS_KEY}
diff --git a/db/migrations/0042_drop_nickname.sql b/db/migrations/0042_drop_nickname.sql
new file mode 100644
index 0000000..d4e5f6a
--- /dev/null
+++ b/db/migrations/0042_drop_nickname.sql
@@ -0,0 +1,2 @@
+ALTER TABLE users DROP COLUMN nickname;
+ALTER TABLE users ADD COLUMN locale text NOT NULL;
diff --git a/package.json b/package.json
index 1111111..2222222 100644
--- a/package.json
+++ b/package.json
@@ -1,5 +1,5 @@
 {
   "name": "demo",
-  "version": "1.9.0",
+  "version": "2.0.0",
   "private": true
 }
`;

export const SAMPLE_DIFF_SMALL = `diff --git a/README.md b/README.md
index 1234567..89abcde 100644
--- a/README.md
+++ b/README.md
@@ -1,3 +1,4 @@
 # Demo
 
 A small demo project.
+See docs/ for details.
diff --git a/src/util/format.test.ts b/src/util/format.test.ts
index 7777777..8888888 100644
--- a/src/util/format.test.ts
+++ b/src/util/format.test.ts
@@ -4,3 +4,6 @@ describe("format", () => {
   it("pads", () => {
     expect(pad(1)).toBe("01");
   });
+  it("pads larger numbers", () => {
+    expect(pad(12)).toBe("12");
+  });
 });
`;

export const SAMPLE_PATHS = [
  "src/api/users.ts",
  "src/api/users.test.ts",
  "docs/guide.md",
  "package.json",
  "package-lock.json",
  ".github/workflows/ci.yml",
  "db/migrations/0042_add_locale.sql",
  "assets/logo.png",
].join("\n");

export const SAMPLE_LOG = [
  "a1b2c3d feat(api): add user search endpoint",
  "b2c3d4e fix(auth): refresh token expiry check",
  "c3d4e5f docs: update install guide",
  "d4e5f6a feat!: drop support for Node 16",
  "e5f6a7b chore(deps): bump vite to 5.4",
  "f6a7b8c Fix typo in readme",
].join("\n");
