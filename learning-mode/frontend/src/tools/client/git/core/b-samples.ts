/* Sample inputs shared by agent B tools. Plain strings, deterministic. */

export const SAMPLE_DIFF = `diff --git a/src/app.js b/src/app.js
index 3f2a1b0..8c4d9e7 100644
--- a/src/app.js
+++ b/src/app.js
@@ -1,6 +1,7 @@
 const express = require("express");
-const port = 3000;
+const port = process.env.PORT || 3000;
 const app = express();
+app.use(express.json());
 
 app.get("/", (req, res) => {
   res.send("hello");
@@ -20,4 +21,4 @@ app.get("/health", (req, res) => {
   res.json({ ok: true });
 });
 
-app.listen(port);
+app.listen(port, () => console.log("up"));
diff --git a/docs/notes.md b/docs/notes.md
new file mode 100644
index 0000000..e69de1f
--- /dev/null
+++ b/docs/notes.md
@@ -0,0 +1,3 @@
+# Notes
+
+Run with PORT=8080.
diff --git a/old.txt b/old.txt
deleted file mode 100644
index 5716ca5..0000000
--- a/old.txt
+++ /dev/null
@@ -1 +0,0 @@
-obsolete
`;

export const SAMPLE_DIFF_RENAME = `diff --git a/lib/util.py b/lib/helpers.py
similarity index 88%
rename from lib/util.py
rename to lib/helpers.py
index 1a2b3c4..5d6e7f8 100644
--- a/lib/util.py
+++ b/lib/helpers.py
@@ -1,5 +1,5 @@
 def add(a, b):
-    return a+b
+    return a + b
 
 def sub(a, b):
     return a - b
diff --git a/logo.png b/logo.png
index 1111111..2222222 100644
Binary files a/logo.png and b/logo.png differ
diff --git a/run.sh b/run.sh
old mode 100644
new mode 100755
`;

export const SAMPLE_PATCH_MAIL = `From 4f9d2c1a7b8e0f3a5c6d7e8f9a0b1c2d3e4f5a6b Mon Sep 17 00:00:00 2001
From: Dara Sok <dara@example.com>
Date: Thu, 15 Jan 2026 09:30:00 +0000
Subject: [PATCH 1/1] Fix port handling in app

Read the port from the environment and fall back to 3000.
---
 src/app.js | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)

diff --git a/src/app.js b/src/app.js
index 3f2a1b0..8c4d9e7 100644
--- a/src/app.js
+++ b/src/app.js
@@ -1,3 +1,3 @@
 const express = require("express");
-const port = 3000;
+const port = process.env.PORT || 3000;
 const app = express();
-- 
2.43.0

`;

export const SAMPLE_LOG = `a1b2c3d (HEAD -> main, origin/main) Merge branch 'feature/login'
e4f5a6b Add login form validation
c7d8e9f Fix typo in README
0a1b2c3 Initial commit`;

export const SAMPLE_GRAPH_LOG = `m1 a2 b2 | (HEAD -> main) | Merge branch 'feature'
a2 a1 | | Main work
b2 a1 | (feature) | Feature work
a1 | | Initial commit`;

export const SAMPLE_CONFLICT = `line before
<<<<<<< HEAD
const timeout = 30;
=======
const timeout = 60;
>>>>>>> feature/timeout
line after
`;

export const SAMPLE_CONFLICT_DIFF3 = `title
<<<<<<< HEAD
color: blue
||||||| 3f2a1b0
color: red
=======
color: green
>>>>>>> feature
footer
`;

export const DEMO_DIVERGED = `write a.txt base
git add .
git commit -m "base"
git switch -c feature
write b.txt feature work
git add .
git commit -m "feature work"
git switch main
write c.txt main work
git add .
git commit -m "main work"`;
export const DEMO_CONFLICT = `write a.txt line one
git add .
git commit -m "base"
git switch -c feature
write a.txt line from feature
git commit -am "feature edit"
git switch main
write a.txt line from main
git commit -am "main edit"`;

export const SAMPLE_REFLOG = `a1b2c3d (HEAD -> main) HEAD@{0}: reset: moving to HEAD~3
9f8e7d6 HEAD@{1}: commit: Add payment retry
5c4b3a2 HEAD@{2}: commit: Fix totals rounding
3d2c1b0 HEAD@{3}: commit (amend): Add invoice export
7e6d5c4 HEAD@{4}: commit: Add invoice export
a1b2c3d HEAD@{5}: checkout: moving from feature/invoices to main
7e6d5c4 HEAD@{6}: rebase (finish): returning to refs/heads/feature/invoices
2b1a0f9 HEAD@{7}: rebase (start): checkout main
0c9d8e7 HEAD@{8}: commit: WIP invoices
a1b2c3d HEAD@{9}: checkout: moving from main to feature/invoices
`;

export const DEMO_REBASE = `write app.txt base
git add .
git commit -m "base"
git switch -c feature
write f1.txt one
git add .
git commit -m "add f1"
write f2.txt two
git add .
git commit -m "add f2"
write f1.txt one fixed
git add .
git commit -m "fixup! add f1"
git switch main
write m.txt main
git add .
git commit -m "main moves on"
git switch feature`;

export const SAMPLE_REBASE_STATUS = `interactive rebase in progress; onto 8f3a2c1
Last commands done (2 commands done):
   pick 1a2b3c4 add f1
   pick 5d6e7f8 add f2
Next commands to do (1 remaining command):
   pick 9a8b7c6 add f3
  (use "git rebase --edit-todo" to view and edit)
You are currently rebasing branch 'feature/login' on '8f3a2c1'.
  (fix conflicts and then run "git rebase --continue")
  (use "git rebase --skip" to skip this patch)
  (use "git rebase --abort" to check out the original branch)

Unmerged paths:
  (use "git restore --staged <file>..." to unstage)
  (use "git add <file>..." to mark resolution)
	both modified:   src/app.js
	deleted by them: docs/old.md
	both added:      config/db.yml

Changes to be committed:
	new file:   src/new.js
`;

export const SAMPLE_ONELINE = `f3a9c01 WIP
e2b8d00 fixup! add parser
d1c7e9f add parser tests
c0b6a8e fix typo
b9a5f7d add parser
a8f4e6c Merge branch 'main' into feature
97e3d5b typo
86d2c4a add parser tests
`;

export const SAMPLE_IGNORE = `# build output
build/
dist/
*.log
!important.log

# secrets
.env
.env.*
!.env.example

/node_modules
*.tmp   
`;

export const SAMPLE_PATHS = `src/app.js
build/out.js
dist/
logs/app.log
important.log
.env
.env.example
node_modules/left-pad/index.js
notes.tmp
`;

export const SAMPLE_ATTRS = `# normalise line endings
* text=auto
*.sh text eol=lf
*.bat text eol=crlf
*.png binary
*.jpg binary
*.psd filter=lfs diff=lfs merge=lfs -text
package-lock.json -diff linguist-generated
docs/** linguist-documentation
`;

export const SAMPLE_LSFILES = `.gitignore
README.md
package.json
src/index.js
src/util.js
node_modules/left-pad/index.js
dist/bundle.js
.env
logs/app.log
config/id_rsa
`;

export const SAMPLE_GITCONFIG = `[user]
	name = Sok Dara
	email = dara@example.com
[core]
	autocrlf = input
	editor = code --wait
[alias]
	st = status -sb
	lg = log --oneline --graph
[remote "origin"]
	url = https://dara:hunter2secret@github.com/org/repo.git
[http]
	sslVerify = false
`;

export const SAMPLE_EOL = `i/lf    w/lf    attr/text=auto eol=lf   	src/app.js
i/crlf  w/crlf  attr/                   	docs/readme.txt
i/mixed w/crlf  attr/text=auto          	legacy/old.bat
i/lf    w/crlf  attr/                   	src/util.js
i/-text w/-text attr/binary             	img/logo.png
`;

export const SAMPLE_PUBKEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl dara@laptop";
export const SAMPLE_KNOWN_HOSTS = `github.com,140.82.112.3 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl
|1|c2FsdHNhbHRzYWx0|aGFzaGhhc2hoYXNo ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl
[git.corp.example]:2222 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl
github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl
`;
export const SAMPLE_SSH_CONFIG = `Host *
    ForwardAgent yes
    StrictHostKeyChecking no

Host github.com-work
    HostName github.com
    User git
    IdentityFile ~/.ssh/id_work
    IdentityFile ~/.ssh/id_personal

Host github.com-work
    HostName github.com
    Port 22
    IdentitiesOnly yes
    AddKeysToAgnet yes
`;
