node <<'NODE'
const { spawn } = require("child_process");
const readline = require("readline");
const os = require("os");
const path = require("path");

function checkAccount(number) {
  return new Promise((resolve) => {
    const home = path.join(os.homedir(), `.codex-account-${number}`);

    const child = spawn("codex", ["app-server"], {
      env: { ...process.env, CODEX_HOME: home },
      stdio: ["pipe", "pipe", "ignore"]
    });

    const rl = readline.createInterface({ input: child.stdout });
    let finished = false;

    function finish(email, plan, status) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      rl.close();
      child.kill();
      resolve({
        Account: `codex${number}`,
        Email: email,
        Plan: plan,
        Status: status
      });
    }

    function send(message) {
      child.stdin.write(JSON.stringify(message) + "\n");
    }

    const timer = setTimeout(() => {
      finish("-", "-", "Timeout");
    }, 15000);

    child.on("error", () => finish("-", "-", "CLI error"));
    child.stdin.on("error", () => finish("-", "-", "Connection error"));
    child.on("close", () => finish("-", "-", "CLI closed"));

    rl.on("line", (line) => {
      try {
        const msg = JSON.parse(line);

        if (msg.error) {
          finish("-", "-", "Request failed");
          return;
        }

        if (msg.id === 1) {
          send({ method: "initialized", params: {} });
          send({
            id: 2,
            method: "account/read",
            params: { refreshToken: false }
          });
        }

        if (msg.id === 2) {
          const account = msg.result?.account;

          if (!account) {
            finish("-", "-", "Not logged in");
          } else {
            finish(
              account.email || "Unavailable",
              account.planType || account.type || "Unknown",
              "Logged in"
            );
          }
        }
      } catch {}
    });

    send({
      id: 1,
      method: "initialize",
      params: {
        clientInfo: {
          name: "codex_account_checker",
          title: "Codex Account Checker",
          version: "1.0.0"
        }
      }
    });
  });
}

(async () => {
  console.log("\n========== CODEX ACCOUNT CHECK ==========\n");

  const accounts = await Promise.all(
    [1, 2, 3].map(checkAccount)
  );

  console.table(accounts);

  const emails = accounts
    .map(a => a.Email)
    .filter(e => e.includes("@"));

  console.log("Logged in:", accounts.filter(a =>
    a.Status === "Logged in").length);
  console.log("Unique emails:", new Set(emails).size);
  console.log("\n=========================================\n");
})();
NODE