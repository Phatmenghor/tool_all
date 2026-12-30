/* The 20 System Administration Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/system-admin-tools.json); this file only classifies slugs. */

export type SysadminGroup = "config" | "analyze" | "calc";

const SYSADMIN_GROUPS: Record<SysadminGroup, readonly string[]> = {
  config: [
    "nginx-server-block-generator",
    "apache-htaccess-rule-generator",
    "systemd-service-timer-generator",
    "kubernetes-yaml-manifest-generator",
    "linux-cli-command-builder",
    "tls-ssl-cipher-config-generator",
    "hosts-file-formatter-deduplicator",
    "ssh-config-file-generator",
    "gitignore-template-generator",
    "github-actions-ci-workflow-generator",
  ],
  analyze: [
    "dockerfile-linter-best-practices",
    "docker-compose-validator-mapper",
    "env-diff-example-sanitizer",
    "nginx-apache-access-log-analyzer",
    "log-level-stacktrace-filter",
    "well-known-port-protocol-lookup",
  ],
  calc: [
    "cron-next-runs-systemd-converter",
    "raid-disk-capacity-iops-calculator",
    "server-bandwidth-transfer-calculator",
    "jvm-heap-memory-swap-calculator",
  ],
};

const GROUP_BY_SLUG = new Map<string, SysadminGroup>(
  (Object.entries(SYSADMIN_GROUPS) as [SysadminGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export function sysadminGroupOf(slug: string): SysadminGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}
