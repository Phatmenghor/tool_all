import { expect, it } from "vitest";
import { GIT_ENGINES } from "..";
import { TextOut } from "../../shared/report";

const errors: [string, string, RegExp][] = [
  ["error-analyzer", "fatal: not a git repository (or any of the parent directories): .git", /not inside a Git repository/i],
  ["authentication-error-analyzer", "fatal: Authentication failed for 'https://example.test/a.git'", /HTTPS authentication failed/i],
  ["permission-denied-error-analyzer", "git@example.test: Permission denied (publickey).", /SSH key was not accepted/i],
  ["repository-not-found-error-analyzer", "fatal: repository 'https://example.test/missing.git' not found", /repository not found/i],
  ["remote-origin-error-analyzer", "fatal: 'backup' does not appear to be a git repository", /remote.*missing|repository not found/i],
  ["push-rejected-error-analyzer", "error: src refspec trial does not match any", /nothing to push/i],
  ["non-fast-forward-error-analyzer", "! [rejected] trial -> trial (non-fast-forward)", /non-fast-forward/i],
  ["pull-conflict-analyzer", "fatal: Need to specify how to reconcile divergent branches.", /diverg/i],
  ["merge-conflict-error-analyzer", "CONFLICT (content): Merge conflict in k1.txt", /merge conflict/i],
  [
    "rebase-conflict-error-analyzer",
    "error: could not apply 321abcd... Restore parser\nhint: run git rebase --continue",
    /rebase.*conflict/i,
  ],
  ["detached-head-analyzer", "You are in 'detached HEAD' state.", /detached HEAD/i],
  ["unrelated-histories-error-analyzer", "fatal: refusing to merge unrelated histories", /unrelated histories/i],
  ["dubious-ownership-error-analyzer", "fatal: detected dubious ownership in repository at '/srv/k1'", /dubious ownership/i],
  ["ssl-certificate-error-analyzer", "SSL certificate problem: unable to get local issuer certificate", /certificate/i],
  ["self-signed-certificate-error-analyzer", "SSL certificate problem: self-signed certificate in certificate chain", /certificate/i],
  ["ssh-connection-error-analyzer", "ssh: connect to host ci.example.test port 22: Connection timed out", /SSH/i],
  ["host-key-verification-error-analyzer", "Host key verification failed.", /host key/i],
  ["proxy-connection-error-analyzer", "fatal: Received HTTP code 407 from proxy after CONNECT", /proxy/i],
  [
    "connection-timeout-error-analyzer",
    "Failed to connect to ci.example.test port 443 after 5000 ms: Couldn't connect to server",
    /timeout|connection/i,
  ],
  ["large-file-push-error-analyzer", "remote: error: GH001: Large files detected.", /file or push is too large/i],
  ["http-413-error-analyzer", "error: RPC failed; HTTP 413 curl 22", /413/],
  ["rpc-failed-error-analyzer", "error: RPC failed; curl 56 Recv failure: Connection reset by peer", /RPC/i],
  ["index-lock-error-analyzer", "fatal: Unable to create '/tmp/trial/.git/index.lock': File exists.", /index\.lock/i],
  ["corrupted-index-error-analyzer", "fatal: index file corrupt", /index.*(corrupt|damaged)|corrupt.*index/i],
  ["corrupted-object-error-analyzer", "error: object file .git/objects/aa/123456 is empty", /object/i],
  ["submodule-error-analyzer", "fatal: No url found for submodule path 'third-party/lib' in .gitmodules", /submodule/i],
  ["lfs-error-analyzer", "Smudge error: Error downloading assets/design.psd", /LFS/i],
  ["hook-error-analyzer", "husky - pre-commit hook exited with code 1 (error)", /hook/i],
  ["line-ending-error-analyzer", "warning: in the working copy of 'k1.txt', LF will be replaced by CRLF", /line ending|CRLF/i],
  ["file-permission-error-analyzer", "old mode 100644\nnew mode 100755", /file mode|permission|executable/i],
  ["case-sensitive-file-conflict-analyzer", "warning: the following paths have collided (e.g. case-sensitive paths", /case/i],
  ["long-file-path-error-analyzer", "error: unable to create file k1.txt: Filename too long", /filename|path.*long|long.*path/i],
  ["shallow-clone-error-analyzer", "fatal: --unshallow on a complete repository does not make sense", /shallow/i],
];

it.each(errors.map(([slug, input, cause]) => [`git-${slug}`, input, cause] as const))("%s", async (slug, text, cause) => {
  const output = await GIT_ENGINES[slug]({ text, options: {} });
  if (!(output instanceof TextOut)) throw new Error("Expected diagnostic output");
  expect(Number(output.meta.matched)).toBeGreaterThan(0);
  const headings = output.text.split("\n").filter((line) => /^\d+\. /.test(line));
  expect(headings.join("\n")).toMatch(cause);
  const unrelated = await GIT_ENGINES[slug]({ options: {}, text: `the kettle has boiled` });
  expect(unrelated).toMatchObject({ meta: { matched: 0 } });
});
