/* Docker Tools: Dockerfile analysis tools (format, validate, lint, analyse, optimise, compare, extract). Static text analysis only. (part 1 of 3) */
import { requireText, type Json } from "../core/docker-common";
import { parseDockerfile, type Dockerfile } from "../core/dockerfile";
import { SEVERITY_RANK, type Issue, type Severity } from "../core/dockerfile-lint";
import { se } from "../core/kit";

export const REFS = ["dockerfile-reference", "dockerfile-best-practices"];
export const SAMPLE = `FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
ENV NODE_ENV=production
CMD ["node", "server.js"]`;
export const SAMPLE_BAD = `FROM ubuntu
MAINTAINER me@example.test
ENV DB_PASSWORD=hunter2
RUN apt-get update
RUN apt-get install -y curl git
ADD https://example.test/app.tar.gz /opt/
EXPOSE 22 8080
CMD node server.js`;
export const SAMPLE_MULTI = `ARG GO_VERSION=1.23
FROM golang:\${GO_VERSION}-alpine AS build
WORKDIR /src
COPY . .
RUN go build -o /out/app ./cmd/app

FROM alpine:3.20
RUN apk add --no-cache ca-certificates && adduser -D -u 10001 app
COPY --from=build /out/app /usr/local/bin/app
USER app
EXPOSE 8080/tcp
HEALTHCHECK --interval=30s CMD wget -qO- http://localhost:8080/health || exit 1
ENTRYPOINT ["app"]`;

export const parse = (text: string): Dockerfile => parseDockerfile(requireText(text, "Dockerfile"));
export const issueRow = (i: Issue): Json => ({
  line: i.line,
  severity: i.severity,
  rule: i.rule,
  category: i.category,
  message: i.message,
  ...(i.fix ? { fix: i.fix } : {}),
});
export const counts = (xs: readonly Issue[]): Json => ({
  errors: xs.filter((x) => x.severity === "error").length,
  warnings: xs.filter((x) => x.severity === "warning").length,
  info: xs.filter((x) => x.severity === "info").length,
});
export const minSev = se(
  "minSeverity",
  ["info", "warning", "error"],
  "info",
  "Lowest severity to report: info shows everything, error only the blocking problems.",
  "កម្រិតទាបបំផុតនៃភាពធ្ងន់ធ្ងរដែលត្រូវរាយការណ៍៖ info បង្ហាញទាំងអស់ error បង្ហាញតែបញ្ហាដែលរារាំង។",
);
export const filterSev = (xs: Issue[], min: string): Issue[] =>
  xs.filter((x) => SEVERITY_RANK[x.severity] <= SEVERITY_RANK[min as Severity]);
export const LAYER = new Set(["RUN", "COPY", "ADD"]);
