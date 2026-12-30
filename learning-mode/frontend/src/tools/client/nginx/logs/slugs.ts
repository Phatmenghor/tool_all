/* The log analyzers. Their screen gets the log file picker, and their pasted input never goes into a share link. */
export const NGINX_LOG_SLUGS: ReadonlySet<string> = new Set([
  "nginx-access-log-analyzer",
  "nginx-error-log-analyzer",
  "nginx-http-status-code-analyzer",
  "nginx-request-traffic-analyzer",
  "nginx-response-time-analyzer",
  "nginx-ip-traffic-analyzer",
  "nginx-upstream-response-analyzer",
  "nginx-suspicious-request-analyzer",
]);
