/* GitLab helpers of agent D: API request text (token always read from the environment), host and project validation. */
import { noCredUrl, oneLine } from "./d-kit";
import { invalid, psq, sq, tx, bo, se, type GitOption, type Opts } from "./c-kit";

export const GL_REFS = ["gitlab-docs", "gitlab-ci-yaml", "gitlab-ci"];
export const hostOpt = (): GitOption =>
  tx("host", "https://gitlab.example.com", "GitLab base URL (no credentials).", "URL មូលដ្ឋាន GitLab (គ្មានព័ត៌មានសម្ងាត់)។");
export const projectOpt = (def = "group/project"): GitOption =>
  tx(
    "project",
    def,
    "Project path with namespace, for example group/subgroup/project, or a numeric id.",
    "ផ្លូវគម្រោងជាមួយ namespace ឧទាហរណ៍ group/subgroup/project ឬលេខ id។",
  );
export const shellOpt = (): GitOption =>
  se(
    "shell",
    ["bash", "powershell"],
    "bash",
    "Shell: bash (curl) or PowerShell (Invoke-RestMethod).",
    "សែល៖ bash (curl) ឬ PowerShell (Invoke-RestMethod)។",
  );
export const confirmOpt = (): GitOption =>
  bo("confirm", false, "I understand: show the destructive command too.", "ខ្ញុំយល់ហើយ៖ បង្ហាញពាក្យបញ្ជាបំផ្លាញផងដែរ។");

export function readHost(o: Opts): string {
  const h = noCredUrl(o.str("host", "https://gitlab.example.com") ?? "", "host").replace(/\/+$/, "");
  if (!/^https?:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:\d{1,5})?(\/[A-Za-z0-9._-]+)*$/.test(h))
    invalid("host must look like https://gitlab.example.com");
  return h;
}
/** The project id segment of the API: a number or the URL-encoded path. */
export function readProject(o: Opts, name = "project"): { raw: string; enc: string } {
  const raw = oneLine(o.str(name, "group/project") ?? "", name, 200).replace(/^\/+|\/+$/g, "");
  if (!/^(\d+|[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)+)$/.test(raw)) invalid(`${name} must be a numeric id or group/project`);
  return { raw, enc: raw.replace(/\//g, "%2F") };
}
export const shellOf = (o: Opts): "bash" | "powershell" => o.choice("shell", ["bash", "powershell"] as const, "bash");

/** One API call. The token is read from $GITLAB_TOKEN, never written. */
export function apiCall(
  shell: "bash" | "powershell",
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  fields: readonly (readonly [string, string])[] = [],
): string {
  if (shell === "bash") {
    const L = [`curl --fail-with-body --request ${method} \\`, '  --header "PRIVATE-TOKEN: $GITLAB_TOKEN" \\'];
    for (const [k, v] of fields) L.push(`  --data-urlencode ${sq(`${k}=${v}`)} \\`);
    L.push(`  ${sq(url)}`);
    return L.join("\n");
  }
  const L = [
    `Invoke-RestMethod -Method ${method.charAt(0) + method.slice(1).toLowerCase()} \``,
    '  -Headers @{ "PRIVATE-TOKEN" = $env:GITLAB_TOKEN } `',
  ];
  if (fields.length) L.push(`  -Body @{ ${fields.map(([k, v]) => `${k} = ${psq(v)}`).join("; ")} } \``);
  L.push(`  -Uri ${psq(url)}`);
  return L.join("\n");
}
export const tokenNote = (shell: "bash" | "powershell"): string =>
  shell === "bash"
    ? "# Set the token in your shell first (not in this file): read -rs GITLAB_TOKEN && export GITLAB_TOKEN\n# Use a project/personal access token with the least scope needed (api for writes)."
    : "# Set the token in your session first (not in this file): $env:GITLAB_TOKEN = Read-Host -AsSecureString | ConvertFrom-SecureString -AsPlainText\n# Use a project/personal access token with the least scope needed (api for writes).";
