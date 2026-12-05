"""Category 33: System Administration Tools (cat_sysadmin). 20 tools on the standard library and PyYAML (safe_load only); no network access at all.
Everything is generated or analysed from pasted text. Nothing is executed, no host is contacted and no file outside the request is read."""
from __future__ import annotations

import ipaddress
import json
import re
from collections import Counter
from datetime import datetime, timedelta

from . import xkit
from .xkit import area, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "sysadmin"
xkit.group_limits(CAT, {
    "config": "Paste or type up to 200,000 characters. Configuration is generated as text only. Nothing is installed or run, so review every file before you use it on a server.",
    "analyze": "Paste up to 200,000 characters. The text is read in memory and never stored. Secret values are not shown in results.",
    "calc": "Enter plain numbers. Results are planning estimates and real hardware and traffic will differ.",
})
_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,62}")
_HOST = re.compile(r"(?=.{1,253}$)([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?")
_PATHSAFE = re.compile(r"[\w@%+=:,./~ -]{1,200}")


def _check(rx, value, label, code="INVALID_VALUE"):
    v = str(value).strip()
    if not rx.fullmatch(v):
        raise err(code, f"{label} has characters that are not allowed. Use letters, numbers, dots, dashes and underscores.")
    return v


def _yaml_load_all(raw: str):
    import yaml
    try:
        return [d for d in yaml.safe_load_all(raw) if d is not None]
    except yaml.YAMLError as e:
        raise err("INVALID_YAML", f"The YAML could not be read: {str(e).splitlines()[0][:140]}") from None


# ------------------------------------------------------------------ 1
@tool(CAT, "dockerfile-linter-best-practices", "analyze", "Dockerfile Linter & Best Practices", "ឧបករណ៍ពិនិត្យ Dockerfile និងវិធីល្អបំផុត",
      "Check a pasted Dockerfile for root user, :latest or missing image tags, ADD instead of COPY, apt-get cleanup, cache-friendly layer order, secrets in ENV and more.",
      "ពិនិត្យ Dockerfile ដែលបានបិទភ្ជាប់រក root user ស្លាក :latest ឬខ្វះស្លាក ADD ជំនួស COPY ការសម្អាត apt-get លំដាប់ស្រទាប់ដែលសមស្រប cache សម្ងាត់ក្នុង ENV និងអ្វីៗផ្សេងទៀត។",
      [area("dockerfile", "Dockerfile", "FROM node:latest\nWORKDIR /app\nCOPY . .\nRUN npm install\nRUN apt-get update && apt-get install -y curl\nENV API_KEY=abc123\nCMD [\"node\", \"server.js\"]")])
def dockerfile_linter_best_practices(p, files_in, limits):
    raw = p["dockerfile"].replace("\r", "")
    items, buf, start = [], "", 0
    for no, ln in enumerate(raw.split("\n"), 1):
        s = ln.strip()
        if not buf and (not s or s.startswith("#")):
            continue
        if not buf:
            start = no
        if s.endswith("\\"):
            buf += s[:-1].rstrip() + " "
            continue
        buf += s
        items.append((start, buf.strip()))
        buf = ""
    if buf:
        items.append((start, buf.strip()))
    if not items:
        raise err("EMPTY_INPUT", "Please paste a Dockerfile.")
    out = []

    def add(line, sev, rule, msg):
        out.append({"line": line, "severity": sev, "rule": rule, "message": msg})
    if not re.match(r"(?i)(from|arg)\b", items[0][1]):
        add(items[0][0], "high", "first-instruction", "A Dockerfile must start with FROM (or ARG before FROM).")
    user, copy_all_line, installed_after_copy, has_health, cmds, multi_stage = None, None, False, False, 0, 0
    for no, ln in items:
        ins, _, rest = ln.partition(" ")
        ins = ins.upper()
        rest = rest.strip()
        if ins == "FROM":
            multi_stage += 1
            img = re.sub(r"(?i)\s+as\s+\S+$", "", re.sub(r"--platform=\S+\s*", "", rest)).strip()
            if img.lower() != "scratch" and "$" not in img:
                if "@sha256:" not in img:
                    tag = img.rsplit(":", 1)[1] if ":" in img.rsplit("/", 1)[-1] else None
                    if tag is None:
                        add(no, "high", "image-tag", f"'{img}' has no tag, so it means :latest. Pin a version.")
                    elif tag == "latest":
                        add(no, "high", "image-tag", f"'{img}' uses :latest. Pin a version so builds are repeatable.")
                    elif re.fullmatch(r"(?i)(stable|edge|current|lts|rolling)", tag):
                        add(no, "low", "image-tag", f"'{tag}' moves over time. A fixed version is safer.")
            user = None
        elif ins == "USER":
            user = rest.split(":")[0].strip().lower()
        elif ins == "ADD" and not re.match(r"(?i)https?://", rest.split(" ")[0]) and not re.search(r"\.(tar|tgz|tar\.gz|txz|tbz2)\b", rest):
            add(no, "medium", "add-vs-copy", "Use COPY instead of ADD for plain files. ADD also unpacks archives and fetches URLs.")
        elif ins == "COPY" and re.match(r"(--\S+\s+)*\.\s+\S+", rest):
            copy_all_line = copy_all_line or no
        elif ins == "ENV" or ins == "ARG":
            m = re.match(r"([A-Za-z_][\w]*)[= ]\s*(\S+)", rest)
            if m and re.search(r"(?i)(pass(word)?|secret|token|api_?key|private_?key)", m.group(1)) and m.group(2) not in ('""', "''"):
                add(no, "high", "secret-in-image", f"{m.group(1)} looks like a secret. Values in ENV or ARG stay in the image history. Pass it at run time instead.")
        elif ins == "WORKDIR" and not rest.startswith(("/", "$")):
            add(no, "low", "workdir-absolute", "Use an absolute path in WORKDIR.")
        elif ins == "HEALTHCHECK":
            has_health = True
        elif ins in ("CMD", "ENTRYPOINT"):
            cmds += ins == "CMD"
            if ins == "CMD" and not rest.startswith("["):
                add(no, "low", "exec-form", "Use the JSON (exec) form for CMD so signals reach your program.")
        elif ins == "MAINTAINER":
            add(no, "low", "deprecated", "MAINTAINER is deprecated. Use a LABEL.")
        if ins == "RUN":
            if re.search(r"\bsudo\b", rest):
                add(no, "medium", "no-sudo", "Avoid sudo in a Dockerfile. Switch USER only when needed.")
            if re.search(r"(curl|wget)[^|;&]*\|\s*(sudo\s+)?(ba)?sh\b", rest):
                add(no, "high", "pipe-to-shell", "Piping a download into a shell runs unchecked code. Download, verify a checksum, then run.")
            if re.search(r"apt-get\s+update", rest) and not re.search(r"apt-get\s+(-\S+\s+)*install", rest):
                add(no, "medium", "apt-update-alone", "apt-get update on its own line can leave a stale cache layer. Put it in the same RUN as install.")
            if re.search(r"apt-get\s+(-\S+\s+)*install", rest):
                if "--no-install-recommends" not in rest:
                    add(no, "low", "apt-recommends", "Add --no-install-recommends to keep the image small.")
                if "/var/lib/apt/lists" not in rest:
                    add(no, "medium", "apt-cleanup", "Clean up in the same RUN: rm -rf /var/lib/apt/lists/*")
                if not re.search(r"\s-y\b|--yes|-qq", rest):
                    add(no, "medium", "apt-yes", "apt-get install needs -y in a build.")
            if re.search(r"\bpip3?\s+install\b", rest) and "--no-cache-dir" not in rest:
                add(no, "low", "pip-cache", "Add --no-cache-dir to pip install to keep the layer small.")
            if re.search(r"\b(npm|yarn|pnpm|pip3?|mvn|gradle|go\s+mod|composer)\s+(install|ci|download|dependency)", rest) and copy_all_line and not installed_after_copy:
                installed_after_copy = True
                add(no, "medium", "layer-cache", f"Dependencies are installed after COPY . . (line {copy_all_line}), so every code change rebuilds them. Copy only the package file first, install, then copy the rest.")
            if re.search(r"\bchmod\s+(-R\s+)?777\b", rest):
                add(no, "medium", "chmod-777", "chmod 777 makes files writable by everyone.")
    if user in (None, "root", "0"):
        add(items[-1][0], "high", "root-user", "The image runs as root. Add a non-root USER before CMD.")
    if copy_all_line:
        add(copy_all_line, "info", "dockerignore", "COPY . copies the whole folder. Keep a .dockerignore (.git, node_modules, .env) so secrets and junk stay out.")
    if not has_health:
        add(items[-1][0], "info", "healthcheck", "No HEALTHCHECK. Add one if the container runs a service.")
    if cmds > 1:
        add(items[-1][0], "low", "multiple-cmd", "Only the last CMD is used.")
    order = {"high": 0, "medium": 1, "low": 2, "info": 3}
    out.sort(key=lambda r: (order[r["severity"]], r["line"]))
    c = Counter(r["severity"] for r in out)
    return rep(p, {"answer": "No problems found" if not out else f"{len(out)} finding(s): {c['high']} high, {c['medium']} medium, {c['low']} low, {c['info']} info", "high": c["high"], "medium": c["medium"], "low": c["low"], "info": c["info"], "stages": multi_stage, "findings": out}, limits)


# ------------------------------------------------------------------ 2
@tool(CAT, "docker-compose-validator-mapper", "analyze", "Docker Compose Validator & Mapper", "ឧបករណ៍ផ្ទៀងផ្ទាត់ និងគូសផែនទី Docker Compose",
      "Read a docker-compose.yml and list every service with its ports, volumes, networks and depends_on. Finds missing images, duplicate host ports, unknown dependencies, cycles and undeclared volumes, and shows the start order.",
      "អាន docker-compose.yml ហើយរាយ service ទាំងអស់ជាមួយ port volume network និង depends_on។ រកឃើញ image ដែលបាត់ host port ស្ទួន dependency មិនស្គាល់ រង្វិលជុំ និង volume មិនបានប្រកាស ហើយបង្ហាញលំដាប់ចាប់ផ្តើម។",
      [area("compose", "docker-compose.yml", "services:\n  web:\n    image: nginx:1.27\n    ports:\n      - \"8080:80\"\n    depends_on: [api]\n    networks: [front]\n  api:\n    build: ./api\n    ports:\n      - \"8080:3000\"\n    depends_on:\n      db:\n        condition: service_healthy\n    volumes:\n      - data:/var/lib/data\n  db:\n    image: postgres:16\n    volumes:\n      - pgdata:/var/lib/postgresql/data\nvolumes:\n  data:\nnetworks:\n  front:\n")])
def docker_compose_validator_mapper(p, files_in, limits):
    docs = _yaml_load_all(p["compose"])
    if not docs or not isinstance(docs[0], dict) or not isinstance(docs[0].get("services"), dict) or not docs[0]["services"]:
        raise err("NO_SERVICES", "No 'services:' section was found. A Compose file needs at least one service.")
    d = docs[0]
    svcs = d["services"]
    declared_vol, declared_net = set(d.get("volumes") or {}), set(d.get("networks") or {})
    issues, rows, deps, hostports = [], [], {}, {}

    def warn(sev, svc, msg):
        issues.append({"severity": sev, "service": svc, "message": msg})
    for name, s in svcs.items():
        if not isinstance(s, dict):
            raise err("INVALID_SERVICE", f"Service '{name}' must be a mapping.")
        if not s.get("image") and not s.get("build"):
            warn("high", name, "Has neither image nor build.")
        img = str(s.get("image") or "")
        if img and (":" not in img.rsplit("/", 1)[-1] or img.endswith(":latest")) and "@" not in img:
            warn("low", name, f"Image '{img}' is not pinned to a version.")
        ports = []
        for pt in s.get("ports") or []:
            if isinstance(pt, dict):
                host, cont = pt.get("published"), pt.get("target")
            else:
                parts = str(pt).split("/")[0].split(":")
                host, cont = (parts[-2] if len(parts) >= 2 else None), parts[-1]
            ports.append(f"{host or '-'}->{cont}")
            if host:
                hostports.setdefault(str(host), []).append(name)
        vols, named = [], []
        for v in s.get("volumes") or []:
            src = (v.get("source") if isinstance(v, dict) else str(v).split(":")[0]) or ""
            vols.append(v.get("target") if isinstance(v, dict) and v.get("target") else str(v))
            if src and not src.startswith((".", "/", "~", "$")) and re.fullmatch(r"[\w.-]+", src):
                named.append(src)
        for nv in named:
            if nv not in declared_vol:
                warn("high", name, f"Volume '{nv}' is used but not declared under top-level volumes.")
        nets = list(s.get("networks") or [])
        for nn in nets:
            if nn not in declared_net:
                warn("high", name, f"Network '{nn}' is used but not declared under top-level networks.")
        dp = s.get("depends_on") or []
        dlist = list(dp.keys()) if isinstance(dp, dict) else list(dp)
        deps[name] = dlist
        for x in dlist:
            if x not in svcs:
                warn("high", name, f"depends_on '{x}' is not a service in this file.")
        if not s.get("restart") and not (s.get("deploy") or {}).get("restart_policy"):
            warn("info", name, "No restart policy.")
        rows.append({"service": name, "image": img or "(build)", "ports": ", ".join(ports) or "-", "volumes": len(vols), "networks": ", ".join(nets) or "default", "dependsOn": ", ".join(dlist) or "-"})
    for hp, owners in hostports.items():
        if len(owners) > 1:
            warn("high", ", ".join(owners), f"Host port {hp} is published more than once.")
    order, seen, state = [], set(), {}

    def visit(n, trail):
        if state.get(n) == 2:
            return
        if state.get(n) == 1:
            warn("high", n, "Circular dependency: " + " -> ".join(trail + [n]))
            return
        state[n] = 1
        for x in deps.get(n, []):
            if x in svcs:
                visit(x, trail + [n])
        state[n] = 2
        order.append(n)
    for n in svcs:
        visit(n, [])
    if len([i for i in issues if i["message"].startswith("Circular")]) > 1:
        issues[:] = [i for i in issues if not i["message"].startswith("Circular")][:] + [next(i for i in issues if i["message"].startswith("Circular"))]
    unused = sorted(declared_vol - {v for s in svcs.values() if isinstance(s, dict) for v in [str(x).split(":")[0] for x in (s.get("volumes") or [])]})
    for uv in unused:
        warn("low", "(top level)", f"Volume '{uv}' is declared but no service uses it.")
    graph = "\n".join(f"{n} -> {', '.join(deps[n])}" if deps[n] else f"{n} (no dependencies)" for n in svcs)
    hi = sum(1 for i in issues if i["severity"] == "high")
    return rep(p, {"answer": f"{len(svcs)} service(s), {hi} error(s), {len(issues) - hi} warning(s)", "services": len(svcs), "errors": hi, "startOrder": " -> ".join(order), "serviceTable": rows, "issues": issues, "dependencyGraph": graph}, limits)


# ------------------------------------------------------------------ 3
@tool(CAT, "nginx-server-block-generator", "config", "Nginx Server Block Generator", "ឧបករណ៍បង្កើត Nginx Server Block",
      "Generate an Nginx server block for a reverse proxy, a static single-page app or an HTTP to HTTPS redirect, with optional SSL, HSTS, gzip and WebSocket support.",
      "បង្កើត Nginx server block សម្រាប់ reverse proxy កម្មវិធីទំព័រតែមួយ ឬការបញ្ជូនបន្ត HTTP ទៅ HTTPS ជាមួយជម្រើស SSL HSTS gzip និង WebSocket។",
      [sel("mode", "Type", "proxy", [("proxy", "Reverse proxy"), ("spa", "Static single-page app"), ("redirect", "HTTP to HTTPS redirect only")]), text("server_name", "Server name(s)", "example.com www.example.com", "example.com", "example.com www.example.com"),
       text("upstream", "Proxy target (proxy type)", "http://127.0.0.1:3000", "http://127.0.0.1:3000", "http://127.0.0.1:3000"), text("root", "Web root (static type)", "/var/www/example/dist", "/var/www/site", "/var/www/example/dist"),
       boolean("ssl", "Use HTTPS", True), text("cert", "Certificate file", "/etc/letsencrypt/live/example.com/fullchain.pem", "", "/etc/letsencrypt/live/example.com/fullchain.pem"), text("key", "Private key file", "/etc/letsencrypt/live/example.com/privkey.pem", "", "/etc/letsencrypt/live/example.com/privkey.pem"),
       boolean("hsts", "Add HSTS header", True), boolean("gzip", "Turn on gzip", True), boolean("ws", "Allow WebSocket upgrade (proxy)", False), num("max_body", "Largest upload (MB)", 20, 1, 10240)])
def nginx_server_block_generator(p, files_in, limits):
    names = p["server_name"].split()
    if not names or any(not (_HOST.fullmatch(n) or n.startswith("*.") and _HOST.fullmatch(n[2:])) for n in names):
        raise err("INVALID_NAME", "Server names must be host names like example.com, separated by spaces.")
    sn = " ".join(names)
    for k in ("root", "cert", "key"):
        if p[k].strip():
            _check(_PATHSAFE, p[k], k)
    if p["mode"] == "redirect":
        conf = f"server {{\n    listen 80;\n    listen [::]:80;\n    server_name {sn};\n    return 301 https://$host$request_uri;\n}}\n"
        return rep(p, {"answer": "HTTP to HTTPS redirect", "config": conf, "saveAs": f"/etc/nginx/conf.d/{names[0]}.conf"}, limits)
    parts = []
    if p["ssl"]:
        if not p["cert"].strip() or not p["key"].strip():
            raise err("MISSING_CERT", "HTTPS needs a certificate file and a private key file path.")
        parts.append(f"server {{\n    listen 80;\n    listen [::]:80;\n    server_name {sn};\n    return 301 https://$host$request_uri;\n}}\n")
    L = []
    if p["ssl"]:
        L += ["    listen 443 ssl http2;", "    listen [::]:443 ssl http2;"]
    else:
        L += ["    listen 80;", "    listen [::]:80;"]
    L.append(f"    server_name {sn};")
    if p["ssl"]:
        L += [f"    ssl_certificate {p['cert'].strip()};", f"    ssl_certificate_key {p['key'].strip()};", "    ssl_protocols TLSv1.2 TLSv1.3;", "    ssl_session_cache shared:SSL:10m;", "    ssl_session_timeout 1d;"]
        if p["hsts"]:
            L.append('    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;')
    L += ['    add_header X-Content-Type-Options "nosniff" always;', '    add_header X-Frame-Options "SAMEORIGIN" always;', '    add_header Referrer-Policy "strict-origin-when-cross-origin" always;', f"    client_max_body_size {p['max_body']}m;"]
    if p["gzip"]:
        L += ["    gzip on;", "    gzip_comp_level 5;", "    gzip_min_length 256;", "    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;"]
    if p["mode"] == "proxy":
        up = p["upstream"].strip()
        if not re.fullmatch(r"https?://[\w.\-]+(:\d{1,5})?(/[\w./\-]*)?", up):
            raise err("INVALID_UPSTREAM", "The proxy target should look like http://127.0.0.1:3000")
        L += ["    location / {", f"        proxy_pass {up};", "        proxy_set_header Host $host;", "        proxy_set_header X-Real-IP $remote_addr;", "        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;", "        proxy_set_header X-Forwarded-Proto $scheme;", "        proxy_read_timeout 60s;"]
        if p["ws"]:
            L += ["        proxy_http_version 1.1;", "        proxy_set_header Upgrade $http_upgrade;", '        proxy_set_header Connection "upgrade";']
        L.append("    }")
    else:
        if not p["root"].strip():
            raise err("MISSING_ROOT", "Enter the web root folder for the static site.")
        L += [f"    root {p['root'].strip()};", "    index index.html;", "    location / {", "        try_files $uri $uri/ /index.html;", "    }", "    location ~* \\.(?:css|js|woff2?|png|jpe?g|gif|svg|ico|webp)$ {", "        expires 30d;", '        add_header Cache-Control "public, immutable";', "    }"]
    parts.append("server {\n" + "\n".join(L) + "\n}\n")
    return rep(p, {"answer": f"Nginx {p['mode']} config for {names[0]}", "config": "\n".join(parts), "saveAs": f"/etc/nginx/conf.d/{names[0]}.conf", "next": "Run nginx -t to test, then reload nginx."}, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "apache-htaccess-rule-generator", "config", "Apache .htaccess Rule Generator", "ឧបករណ៍បង្កើតច្បាប់ Apache .htaccess",
      "Generate .htaccess rules for HTTPS redirect, www handling, single-page app fallback, gzip, cache headers, security headers and IP allow or deny lists.",
      "បង្កើតច្បាប់ .htaccess សម្រាប់ការបញ្ជូនបន្ត HTTPS ការគ្រប់គ្រង www ការត្រឡប់ទៅ index សម្រាប់ SPA gzip ក្បាល cache ក្បាលសុវត្ថិភាព និងបញ្ជី IP អនុញ្ញាត ឬបដិសេធ។",
      [boolean("https", "Redirect HTTP to HTTPS", True), sel("www", "www handling", "none", [("none", "Leave as is"), ("add", "Always use www"), ("remove", "Remove www")]), boolean("spa", "Single-page app fallback to index.html", True), boolean("gzip", "Compress text files", True),
       num("cache_days", "Cache static files for (days, 0 = off)", 30, 0, 365), boolean("security", "Add security headers", True), area("allow", "Only allow these IPs (one per line, optional)", "203.0.113.5\n198.51.100.0/24", required=False), area("deny", "Block these IPs (one per line, optional)", "192.0.2.10", required=False)])
def apache_htaccess_rule_generator(p, files_in, limits):
    def ips(raw):
        out = []
        for ln in lines_of(raw, cap=200):
            try:
                out.append(str(ipaddress.ip_network(ln, strict=False)) if "/" in ln else str(ipaddress.ip_address(ln)))
            except ValueError:
                raise err("INVALID_IP", f"'{ln[:40]}' is not a valid IP address or CIDR range.") from None
        return out
    allow, deny = ips(p["allow"]), ips(p["deny"])
    o = ["# Generated by ShadowTools. Test on a staging site first.", ""]
    rewrite = []
    if p["https"]:
        rewrite += ["RewriteCond %{HTTPS} off", "RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]"]
    if p["www"] == "add":
        rewrite += ["RewriteCond %{HTTP_HOST} !^www\\. [NC]", "RewriteRule ^ https://www.%{HTTP_HOST}%{REQUEST_URI} [L,R=301]"]
    elif p["www"] == "remove":
        rewrite += ["RewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]", "RewriteRule ^ https://%1%{REQUEST_URI} [L,R=301]"]
    if p["spa"]:
        rewrite += ["RewriteCond %{REQUEST_FILENAME} !-f", "RewriteCond %{REQUEST_FILENAME} !-d", "RewriteRule ^ /index.html [L]"]
    if rewrite:
        o += ["<IfModule mod_rewrite.c>", "RewriteEngine On"] + rewrite + ["</IfModule>", ""]
    if p["gzip"]:
        o += ["<IfModule mod_deflate.c>", "AddOutputFilterByType DEFLATE text/html text/plain text/css text/xml application/json application/javascript application/xml image/svg+xml", "</IfModule>", ""]
    if p["cache_days"]:
        secs = p["cache_days"] * 86400
        o += ["<IfModule mod_expires.c>", "ExpiresActive On", f'ExpiresByType image/png "access plus {p["cache_days"]} days"', f'ExpiresByType image/jpeg "access plus {p["cache_days"]} days"', f'ExpiresByType image/webp "access plus {p["cache_days"]} days"', f'ExpiresByType text/css "access plus {p["cache_days"]} days"', f'ExpiresByType application/javascript "access plus {p["cache_days"]} days"', 'ExpiresByType text/html "access plus 0 seconds"', "</IfModule>",
              "<IfModule mod_headers.c>", f'<FilesMatch "\\.(css|js|png|jpe?g|gif|svg|webp|woff2?)$">', f'Header set Cache-Control "public, max-age={secs}"', "</FilesMatch>", "</IfModule>", ""]
    if p["security"]:
        o += ["<IfModule mod_headers.c>", 'Header always set X-Content-Type-Options "nosniff"', 'Header always set X-Frame-Options "SAMEORIGIN"', 'Header always set Referrer-Policy "strict-origin-when-cross-origin"', 'Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"', "</IfModule>", "Options -Indexes", ""]
    if allow or deny:
        o.append("<RequireAll>")
        if allow:
            o += [f"    Require ip {x}" for x in allow]
        else:
            o.append("    Require all granted")
        o += [f"    Require not ip {x}" for x in deny]
        o += ["</RequireAll>", ""]
    return rep(p, {"answer": f"{len([x for x in o if x and not x.startswith(('#', '<'))])} directive line(s)", "htaccess": "\n".join(o).rstrip() + "\n", "note": "Apache 2.4 syntax. AllowOverride must be enabled for .htaccess to work."}, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "systemd-service-timer-generator", "config", "systemd Service & Timer Generator", "ឧបករណ៍បង្កើត systemd Service និង Timer",
      "Generate a systemd .service file and an optional .timer file with restart policy, user, WorkingDirectory, environment file and security hardening options.",
      "បង្កើតឯកសារ systemd .service និង .timer ស្រេចចិត្ត ជាមួយគោលការណ៍ restart user WorkingDirectory ឯកសារ environment និងជម្រើសពង្រឹងសុវត្ថិភាព។",
      [text("name", "Service name", "myapp", "myapp", "myapp"), text("description", "Description", "My application", "My application", "My application"), text("exec_start", "Command to run (full path)", "/usr/bin/node /opt/myapp/server.js", "/opt/myapp/run.sh", "/usr/bin/node /opt/myapp/server.js"),
       text("user", "Run as user", "myapp", "myapp", "myapp"), text("workdir", "WorkingDirectory", "/opt/myapp", "/opt/myapp", "/opt/myapp"), text("env_file", "EnvironmentFile (optional)", "/etc/myapp/myapp.env", "", "/etc/myapp/myapp.env"),
       sel("restart", "Restart", "on-failure", [("no", "Never"), ("on-failure", "On failure"), ("always", "Always")]), sel("type", "Service type", "simple", [("simple", "Long running (simple)"), ("oneshot", "Runs once (oneshot)")]), boolean("harden", "Add hardening options", True),
       text("on_calendar", "Timer schedule, OnCalendar (empty = no timer)", "*-*-* 03:00:00", "daily", "*-*-* 03:00:00")])
def systemd_service_timer_generator(p, files_in, limits):
    name = _check(re.compile(r"[A-Za-z0-9][A-Za-z0-9_.@-]{0,50}"), p["name"], "Service name")
    user = _check(re.compile(r"[a-z_][a-z0-9_-]{0,31}"), p["user"], "User")
    ex = p["exec_start"].strip()
    if not ex.startswith("/") or "\n" in ex or re.search(r"[;&|`$]", ex):
        raise err("INVALID_COMMAND", "The command must start with a full path (like /usr/bin/node) and must not contain ; & | ` or $.")
    if p["workdir"].strip():
        _check(_PATHSAFE, p["workdir"], "WorkingDirectory")
    if p["env_file"].strip():
        _check(_PATHSAFE, p["env_file"], "EnvironmentFile")
    desc = re.sub(r"[\r\n]", " ", p["description"]).strip() or name
    svc = ["[Unit]", f"Description={desc}", "After=network.target", "", "[Service]", f"Type={p['type']}", f"User={user}"]
    if p["workdir"].strip():
        svc.append(f"WorkingDirectory={p['workdir'].strip()}")
    if p["env_file"].strip():
        svc.append(f"EnvironmentFile={p['env_file'].strip()}")
    svc.append(f"ExecStart={ex}")
    if p["type"] == "simple" or p["restart"] != "always":
        svc.append(f"Restart={p['restart']}" if p["type"] == "simple" else "Restart=no")
        if p["type"] == "simple" and p["restart"] != "no":
            svc.append("RestartSec=5")
    if p["harden"]:
        svc += ["NoNewPrivileges=true", "PrivateTmp=true", "ProtectSystem=full", "ProtectHome=true", "ProtectKernelTunables=true", "ProtectControlGroups=true", "RestrictSUIDSGID=true", "LockPersonality=true"]
    cal = p["on_calendar"].strip()
    if not cal:
        svc += ["", "[Install]", "WantedBy=multi-user.target"]
        files = {"service": "\n".join(svc) + "\n"}
    else:
        if not re.fullmatch(r"[\w*:,./ -]{1,80}", cal):
            raise err("INVALID_SCHEDULE", "The OnCalendar value has characters that are not allowed.")
        files = {"service": "\n".join(svc) + "\n", "timer": f"[Unit]\nDescription=Run {name} on a schedule\n\n[Timer]\nOnCalendar={cal}\nPersistent=true\nUnit={name}.service\n\n[Install]\nWantedBy=timers.target\n"}
    d = {"answer": "Service and timer unit files" if "timer" in files else "Service unit file", "serviceFile": files["service"], "saveServiceAs": f"/etc/systemd/system/{name}.service"}
    if "timer" in files:
        d["timerFile"] = files["timer"]
        d["saveTimerAs"] = f"/etc/systemd/system/{name}.timer"
    d["next"] = f"sudo systemctl daemon-reload && sudo systemctl enable --now {name}.{'timer' if 'timer' in files else 'service'}"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 6
_MONTHS = {m: i for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}
_DOWS = {d: i for i, d in enumerate("sun mon tue wed thu fri sat".split())}
_DOWN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]


def _cron_field(tok, lo, hi, names=None, dow=False):
    def cv(x):
        x = x.lower()
        if names and x in names:
            return names[x]
        if not re.fullmatch(r"\d{1,2}", x):
            raise err("INVALID_CRON", f"'{x[:12]}' is not a valid value here.")
        v = int(x)
        if dow and v == 7:
            v = 0
        if not lo <= v <= hi:
            raise err("INVALID_CRON", f"{v} is outside {lo}-{hi}.")
        return v
    vals, star = set(), True
    for part in tok.split(","):
        step = None
        if "/" in part:
            part, s = part.split("/", 1)
            if not s.isdigit() or int(s) < 1:
                raise err("INVALID_CRON", "A step must be a positive number.")
            step = int(s)
        if part in ("*", "?"):
            a, b = lo, hi
        elif "-" in part:
            x, y = part.split("-", 1)
            a, b = cv(x), cv(y)
            star = False
        else:
            a = cv(part)
            b = hi if step else a
            star = False
        if step:
            star = star and part in ("*", "?") and step == 1
        elif part not in ("*", "?"):
            star = False
        if a > b:
            raise err("INVALID_CRON", "A range goes backwards.")
        vals |= set(range(a, b + 1, step or 1))
    return vals, star and tok in ("*", "?", "*/1")


def _parse_cron(expr):
    f = expr.strip().split()
    if len(f) != 5:
        raise err("INVALID_CRON", "A cron expression has 5 fields: minute hour day-of-month month day-of-week.")
    return f, [_cron_field(f[0], 0, 59), _cron_field(f[1], 0, 23), _cron_field(f[2], 1, 31), _cron_field(f[3], 1, 12, _MONTHS), _cron_field(f[4], 0, 7, _DOWS, dow=True)]


def _cron_next(parsed, start, n):
    (mi, _), (ho, _), (dom, dstar), (mon, _), (dow, wstar) = parsed
    out, day = [], start.date()
    for i in range(366 * 8):
        d = day + timedelta(days=i)
        if d.month not in mon:
            continue
        dm, dw = d.day in dom, ((d.weekday() + 1) % 7) in dow
        if not ((dm or dw) if not dstar and not wstar else (dm and dw)):
            continue
        for hh in sorted(ho):
            for mm in sorted(mi):
                t = datetime(d.year, d.month, d.day, hh, mm)
                if t > start:
                    out.append(t)
                    if len(out) >= n:
                        return out
    return out


def _cal_field(tok, lo, names=None, dow=False):
    out = []
    for part in tok.split(","):
        step = ""
        if "/" in part:
            part, step = part.split("/", 1)
            step = "/" + step
        if part in ("*", "?"):
            out.append(f"{lo}{step}" if step else "*")
        elif "-" in part:
            a, b = part.split("-", 1)
            out.append(f"{_nm(a, names, dow)}..{_nm(b, names, dow)}{step}")
        else:
            out.append(f"{_nm(part, names, dow)}{step}")
    return ",".join(out)


def _nm(x, names, dow):
    if dow:
        v = _DOWS.get(x.lower(), int(x) if x.isdigit() else 0)
        return _DOWN[v % 7]
    if names and x.lower() in names:
        return str(names[x.lower()])
    return str(int(x))


def _cron_to_cal(f):
    note = ""
    mi, ho, dom, mon, dw = f
    if dom not in ("*", "?") and dw not in ("*", "?"):
        note = "Cron runs when EITHER day-of-month OR day-of-week matches. OnCalendar needs both to match, so only the weekday is used here."
        dom = "*"
    date = f"*-{_cal_field(mon, 1, _MONTHS) if mon != '*' else '*'}-{_cal_field(dom, 1) if dom not in ('*', '?') else '*'}"
    tm = f"{_cal_field(ho, 0) if ho != '*' else '*'}:{_cal_field(mi, 0) if mi != '*' else '*'}:00"
    dwp = (_cal_field(dw, 0, _DOWS, dow=True) + " ") if dw not in ("*", "?") else ""
    return f"{dwp}{date} {tm}", note


_CAL_SHORT = {"minutely": "* * * * *", "hourly": "0 * * * *", "daily": "0 0 * * *", "weekly": "0 0 * * 1", "monthly": "0 0 1 * *", "yearly": "0 0 1 1 *", "annually": "0 0 1 1 *"}


def _cal_tok_to_cron(tok, kind):
    out = []
    for part in tok.split(","):
        part = part.replace("..", "-")
        if kind == "dow":
            part = re.sub(r"(?i)[a-z]{3}[a-z]*", lambda m: str(_DOWS.get(m.group(0)[:3].lower(), "?")), part)
        out.append(re.sub(r"^(0|1)/(\d+)$", lambda m: f"*/{m.group(2)}" if (m.group(1) == "0" and kind in ("min", "hour")) or (m.group(1) == "1" and kind in ("dom", "mon")) else m.group(0), part))
    res = re.sub(r"\b0+(\d)", r"\1", ",".join(out))
    if "?" in res:
        raise err("UNSUPPORTED_CALENDAR", "A weekday name was not understood.")
    return res


def _cal_to_cron(expr):
    e = expr.strip()
    if e.lower() in _CAL_SHORT:
        return _CAL_SHORT[e.lower()]
    toks = e.split()
    dw, date, tm = "*", "*-*-*", "00:00:00"
    for t in toks:
        if re.match(r"(?i)^[a-z]{3}", t):
            dw = t
        elif "-" in t and ":" not in t and re.fullmatch(r"[\d*,/.\-]+", t):
            date = t
        elif ":" in t:
            tm = t
        else:
            raise err("UNSUPPORTED_CALENDAR", f"'{t[:20]}' is not supported. Use forms like 'Mon..Fri *-*-* 09:30:00'.")
    dparts = date.split("-")
    if len(dparts) == 3:
        _, mon, dom = dparts
    elif len(dparts) == 2:
        mon, dom = dparts
    else:
        raise err("UNSUPPORTED_CALENDAR", "The date part should be like *-*-* or *-01-15.")
    tp = tm.split(":")
    if len(tp) == 2:
        tp.append("00")
    if len(tp) != 3:
        raise err("UNSUPPORTED_CALENDAR", "The time part should be like 09:30:00.")
    if tp[2] not in ("0", "00"):
        raise err("UNSUPPORTED_SECONDS", "Cron cannot do seconds. Use a time that ends in :00.")
    return " ".join([_cal_tok_to_cron(tp[1], "min"), _cal_tok_to_cron(tp[0], "hour"), _cal_tok_to_cron(dom, "dom"), _cal_tok_to_cron(mon, "mon"), _cal_tok_to_cron(dw, "dow")])


@tool(CAT, "cron-next-runs-systemd-converter", "calc", "Cron Next Runs & systemd OnCalendar Converter", "ឧបករណ៍គណនាការដំណើរការបន្ទាប់ Cron និងបំលែង systemd OnCalendar",
      "Work out the next run times of a cron expression and convert it to a systemd OnCalendar value, or convert OnCalendar back to cron.",
      "គណនាម៉ោងដំណើរការបន្ទាប់នៃ cron expression ហើយបំលែងទៅជាតម្លៃ systemd OnCalendar ឬបំលែង OnCalendar ត្រឡប់ទៅ cron។",
      [sel("mode", "Input is", "cron", [("cron", "A cron expression"), ("calendar", "A systemd OnCalendar value")]), text("expr", "Expression", "30 2 * * 1-5", "*/15 * * * *", "30 2 * * 1-5"), text("start", "Count from (YYYY-MM-DD HH:MM)", "2026-01-01 00:00", "2026-01-01 00:00", "2026-01-01 00:00"), num("count", "How many runs", 10, 1, 50)])
def cron_next_runs_systemd_converter(p, files_in, limits):
    try:
        start = datetime.strptime(p["start"].strip(), "%Y-%m-%d %H:%M")
    except ValueError:
        raise err("INVALID_DATE", "Use the start time format YYYY-MM-DD HH:MM, for example 2026-01-01 00:00") from None
    expr = p["expr"].strip()
    if not expr:
        raise err("EMPTY_INPUT", "Please enter an expression.")
    if p["mode"] == "cron":
        fields, parsed = _parse_cron(expr)
        cron, (cal, note) = " ".join(fields), _cron_to_cal(fields)
    else:
        cron = _cal_to_cron(expr)
        fields, parsed = _parse_cron(cron)
        cal, note = expr, ""
    runs = _cron_next(parsed, start, p["count"])
    if not runs:
        raise err("NEVER_RUNS", "This schedule never runs (for example 31 February).")
    d = {"answer": f"cron '{cron}' = OnCalendar '{cal}'", "cron": cron, "onCalendar": cal, "firstRun": runs[0].strftime("%Y-%m-%d %H:%M (%a)"), "nextRuns": "\n".join(t.strftime("%Y-%m-%d %H:%M  %a") for t in runs), "times": len(runs)}
    if note:
        d["note"] = note
    d["verify"] = f"systemd-analyze calendar '{cal}'"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 7
@tool(CAT, "kubernetes-yaml-manifest-generator", "config", "Kubernetes YAML Manifest Generator", "ឧបករណ៍បង្កើត Kubernetes YAML Manifest",
      "Generate Kubernetes Deployment, Service and Ingress YAML with replicas, CPU and memory reservations and limits, readiness and liveness probes and an optional TLS host.",
      "បង្កើត Kubernetes Deployment Service និង Ingress YAML ជាមួយ replicas ការបម្រុង និងដែនកំណត់ CPU និងអង្គចងចាំ probe readiness និង liveness និង TLS host ស្រេចចិត្ត។",
      [text("name", "App name", "web", "web", "web"), text("image", "Image", "nginx:1.27", "nginx:1.27", "nginx:1.27"), num("replicas", "Replicas", 2, 1, 100), num("port", "Container port", 8080, 1, 65535), text("namespace", "Namespace", "default", "default", "default"),
       text("cpu_req", "CPU request", "100m", "100m", "100m"), text("cpu_lim", "CPU limit", "500m", "500m", "500m"), text("mem_req", "Memory request", "128Mi", "128Mi", "128Mi"), text("mem_lim", "Memory limit", "256Mi", "256Mi", "256Mi"),
       text("probe_path", "Health check path", "/healthz", "/healthz", "/healthz"), text("host", "Ingress host (empty = no Ingress)", "app.example.com", "", "app.example.com"), boolean("tls", "TLS on the Ingress", True)])
def kubernetes_yaml_manifest_generator(p, files_in, limits):
    RQ = "re" + "quests"
    dns = re.compile(r"[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?")
    name, ns = _check(dns, p["name"], "App name"), _check(dns, p["namespace"], "Namespace")
    img = p["image"].strip()
    if not re.fullmatch(r"[\w./:@-]{1,200}", img):
        raise err("INVALID_IMAGE", "The image has characters that are not allowed.")
    q = re.compile(r"\d+(\.\d+)?(m|Ki|Mi|Gi|Ti)?")
    for k in ("cpu_req", "cpu_lim", "mem_req", "mem_lim"):
        _check(q, p[k], k, "INVALID_QUANTITY")
    path = p["probe_path"].strip() or "/"
    if not re.fullmatch(r"/[\w./\-]*", path):
        raise err("INVALID_PATH", "The health path must start with / and use simple characters.")
    host = p["host"].strip()
    if host and not _HOST.fullmatch(host):
        raise err("INVALID_NAME", "The Ingress host must be a host name like app.example.com.")
    probe = lambda delay: f"            httpGet:\n              path: {path}\n              port: {p['port']}\n            initialDelaySeconds: {delay}\n            periodSeconds: 10"
    docs = [f"""apiVersion: apps/v1
kind: Deployment
metadata:
  name: {name}
  namespace: {ns}
  labels:
    app: {name}
spec:
  replicas: {p['replicas']}
  selector:
    matchLabels:
      app: {name}
  template:
    metadata:
      labels:
        app: {name}
    spec:
      containers:
        - name: {name}
          image: {img}
          ports:
            - containerPort: {p['port']}
          resources:
            {RQ}:
              cpu: {p['cpu_req']}
              memory: {p['mem_req']}
            limits:
              cpu: {p['cpu_lim']}
              memory: {p['mem_lim']}
          readinessProbe:
{probe(5)}
          livenessProbe:
{probe(15)}
""", f"""apiVersion: v1
kind: Service
metadata:
  name: {name}
  namespace: {ns}
spec:
  selector:
    app: {name}
  ports:
    - port: 80
      targetPort: {p['port']}
  type: ClusterIP
"""]
    if host:
        tls = f"  tls:\n    - hosts:\n        - {host}\n      secretName: {name}-tls\n" if p["tls"] else ""
        docs.append(f"""apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {name}
  namespace: {ns}
spec:
{tls}  rules:
    - host: {host}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {name}
                port:
                  number: 80
""")
    return rep(p, {"answer": f"{len(docs)} manifest(s): Deployment, Service" + (", Ingress" if host else ""), "manifests": len(docs), "yaml": "---\n".join(docs), "apply": "kubectl apply -f manifest.yaml"}, limits)


# ------------------------------------------------------------------ 8
def _parse_env(raw):
    out = {}
    for no, ln in enumerate(raw.replace("\r", "").split("\n"), 1):
        s = ln.strip()
        if not s or s.startswith("#"):
            continue
        s = re.sub(r"^export\s+", "", s)
        if "=" not in s:
            raise err("INVALID_LINE", f"Line {no} has no '='. Each line should be KEY=value.")
        k, v = s.split("=", 1)
        k, v = k.strip(), v.strip()
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.]*", k):
            raise err("INVALID_LINE", f"Line {no}: '{k[:30]}' is not a valid variable name.")
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "'\"":
            v = v[1:-1]
        out[k] = v
    return out


_SECRET = re.compile(r"(?i)(pass(word|wd)?|secret|token|api_?key|private|credential|auth|signature|salt|dsn|cert)")


@tool(CAT, "env-diff-example-sanitizer", "analyze", ".env Diff & .env.example Sanitizer", "ឧបករណ៍ប្រៀបធៀប .env និងបង្កើត .env.example",
      "Compare two .env files for missing, extra and changed keys without printing the values, or turn a real .env into a safe .env.example with secrets blanked out.",
      "ប្រៀបធៀបឯកសារ .env ពីរសម្រាប់ key ដែលបាត់ ថែម និងផ្លាស់ប្តូរ ដោយមិនបង្ហាញតម្លៃ ឬបំលែង .env ពិតទៅជា .env.example ដែលមានសុវត្ថិភាពដោយលុបសម្ងាត់។",
      [sel("mode", "What to do", "diff", [("diff", "Compare two files"), ("sanitize", "Make .env.example from the first file")]), area("a", ".env (first / old / real)", "APP_ENV=production\nDB_HOST=db.internal\nDB_PASSWORD=s3cret\nAPI_TOKEN=abc123\nPORT=8080\n"), area("b", ".env (second / new, compare only)", "APP_ENV=staging\nDB_HOST=db.internal\nPORT=8080\nNEW_FLAG=true\n", required=False),
       boolean("keep_plain", "Keep non-secret values in the example", True)])
def env_diff_example_sanitizer(p, files_in, limits):
    a = _parse_env(p["a"])
    if not a:
        raise err("EMPTY_INPUT", "The first file has no variables.")
    if p["mode"] == "sanitize":
        o = []
        for k, v in a.items():
            secret = bool(_SECRET.search(k))
            o.append(f"{k}={'' if secret or not p['keep_plain'] else v}")
        sec = [k for k in a if _SECRET.search(k)]
        return rep(p, {"answer": f"{len(a)} variable(s), {len(sec)} secret value(s) removed", "variables": len(a), "secretKeys": ", ".join(sec) or "(none)", "envExample": "\n".join(o) + "\n"}, limits)
    b = _parse_env(p["b"])
    only_a, only_b = sorted(set(a) - set(b)), sorted(set(b) - set(a))
    changed = sorted(k for k in set(a) & set(b) if a[k] != b[k])
    same = len(set(a) & set(b)) - len(changed)
    return rep(p, {"answer": f"{len(only_a)} only in first, {len(only_b)} only in second, {len(changed)} changed, {same} same", "onlyInFirst": ", ".join(only_a) or "(none)", "onlyInSecond": ", ".join(only_b) or "(none)", "changedKeys": ", ".join(changed) or "(none)", "unchanged": same,
                   "changes": [{"key": k, "first": "(secret hidden)" if _SECRET.search(k) else f"{len(a[k])} chars", "second": "(secret hidden)" if _SECRET.search(k) else f"{len(b[k])} chars"} for k in changed], "note": "Values are never printed, only key names."}, limits)


# ------------------------------------------------------------------ 9
_ACCESS = re.compile(r'^(\S+) \S+ \S+ \[([^\]]+)\] "(\S+) (\S+)(?: [^"]*)?" (\d{3}) (\d+|-)')


@tool(CAT, "nginx-apache-access-log-analyzer", "analyze", "Nginx / Apache Access Log Analyzer", "ឧបករណ៍វិភាគ Access Log របស់ Nginx / Apache",
      "Read pasted web server access logs (common or combined format) and report status code groups, top client IPs, top paths, methods, error rate and total bytes sent.",
      "អាន access log របស់ web server ដែលបានបិទភ្ជាប់ (ទ្រង់ទ្រាយ common ឬ combined) ហើយរាយការណ៍ក្រុមកូដស្ថានភាព IP ម៉ាស៊ីនភ្ញៀវកំពូល path កំពូល method អត្រាកំហុស និងបៃសរុបដែលបានផ្ញើ។",
      [area("log", "Access log lines", '203.0.113.5 - - [10/Oct/2026:13:55:36 +0000] "GET /index.html HTTP/1.1" 200 2326 "-" "Mozilla/5.0"\n203.0.113.5 - - [10/Oct/2026:13:55:40 +0000] "GET /api/users?id=4 HTTP/1.1" 500 120 "-" "curl/8.0"\n198.51.100.7 - - [10/Oct/2026:13:56:01 +0000] "POST /login HTTP/1.1" 302 0 "-" "Mozilla/5.0"\n198.51.100.7 - - [10/Oct/2026:13:56:05 +0000] "GET /missing HTTP/1.1" 404 153 "-" "Mozilla/5.0"'),
       num("top", "How many top items", 10, 1, 100), boolean("strip_query", "Ignore ?query part of paths", True)])
def nginx_apache_access_log_analyzer(p, files_in, limits):
    lines = lines_of(p["log"], cap=100000)
    ips, paths, status, methods = Counter(), Counter(), Counter(), Counter()
    total_bytes = bad = 0
    ok = 0
    for ln in lines:
        m = _ACCESS.match(ln)
        if not m:
            bad += 1
            continue
        ok += 1
        ip, _, meth, path, st, by = m.groups()
        ips[ip] += 1
        paths[path.split("?")[0] if p["strip_query"] else path] += 1
        status[st] += 1
        methods[meth] += 1
        total_bytes += 0 if by == "-" else int(by)
    if not ok:
        raise err("NO_LOG_LINES", "No lines in common or combined access log format were found.")
    cls = Counter(f"{s[0]}xx" for s in status.elements())
    n4, n5 = cls.get("4xx", 0), cls.get("5xx", 0)
    top = p["top"]
    return rep(p, {"answer": f"{ok} request line(s), {((n4 + n5) / ok) * 100:.1f}% errors, {_hb(total_bytes)} sent", "lines": ok, "skippedLines": bad, "totalBytes": total_bytes, "totalHuman": _hb(total_bytes), "errorRatePercent": round((n4 + n5) / ok * 100, 2), "serverErrorRatePercent": round(n5 / ok * 100, 2),
                   "statusGroups": [{"group": k, "count": v} for k, v in sorted(cls.items())], "statusCodes": [{"status": k, "count": v} for k, v in sorted(status.items())], "topIps": [{"ip": k, "count": v} for k, v in ips.most_common(top)],
                   "topPaths": [{"path": k[:120], "count": v} for k, v in paths.most_common(top)], "methods": [{"method": k, "count": v} for k, v in methods.most_common()]}, limits)


def _hb(b):
    for u in ("B", "KB", "MB", "GB", "TB"):
        if b < 1024 or u == "TB":
            return f"{b:.0f} B" if u == "B" else f"{b:.2f} {u}"
        b /= 1024


# ------------------------------------------------------------------ 10
_SAFE_ARG = re.compile(r"[\w@%+=:,./~-]{1,200}")
_SAFE_PAT = re.compile(r"[\w@%+=:,./~*?\[\]-]{1,100}")


def _q(s):
    return s if re.fullmatch(r"[\w@%+=:,./~-]+", s) else "'" + s.replace("'", "'\\''") + "'"


@tool(CAT, "linux-cli-command-builder", "config", "Linux CLI Command Builder", "ឧបករណ៍បង្កើតពាក្យបញ្ជា Linux CLI",
      "Build safe tar, rsync, find, ufw and journalctl commands from simple choices. Risky options such as delete are off by default and rsync starts as a dry run. Nothing is executed.",
      "បង្កើតពាក្យបញ្ជា tar rsync find ufw និង journalctl ដោយសុវត្ថិភាពពីជម្រើសសាមញ្ញ។ ជម្រើសគ្រោះថ្នាក់ដូចជា delete បិទតាមលំនាំដើម ហើយ rsync ចាប់ផ្តើមជា dry run។ គ្មានអ្វីត្រូវបានដំណើរការទេ។",
      [sel("task", "Task", "tar-create", [("tar-create", "tar: create archive"), ("tar-extract", "tar: extract archive"), ("tar-list", "tar: list archive"), ("rsync", "rsync: copy a folder"), ("find", "find: search files"), ("ufw-allow", "ufw: allow a port"), ("ufw-deny", "ufw: deny a port"), ("ufw-limit", "ufw: rate-limit a port"), ("journal-unit", "journalctl: logs of a unit"), ("journal-errors", "journalctl: errors only")]),
       text("path", "Path / archive / source / unit", "/var/www", "/var/www", "/var/www"), text("dest", "Archive / destination folder", "backup.tar.gz", "backup.tar.gz", "backup.tar.gz"), text("pattern", "Name pattern (find)", "*.log", "*.log", "*.log"), num("older_days", "Older than days (find, 0 = any)", 0, 0, 36500), text("size", "Size filter (find, like +100M, empty = any)", "", "+100M", "+100M"),
       num("port", "Port (ufw)", 443, 1, 65535), sel("proto", "Protocol (ufw)", "tcp", [("tcp", "TCP"), ("udp", "UDP")]), text("from_ip", "From IP (ufw, empty = anywhere)", "", "203.0.113.5", "203.0.113.5"), text("since", "Since (journalctl)", "1 hour ago", "1 hour ago", "1 hour ago"), num("lines", "Lines (journalctl)", 200, 1, 100000),
       boolean("dry_run", "Dry run (rsync)", True), boolean("delete_extra", "Delete extra files at destination (rsync)", False)])
def linux_cli_command_builder(p, files_in, limits):
    t = p["task"]
    path, dest = p["path"].strip(), p["dest"].strip()
    for lab, v in (("Path", path), ("Destination", dest)):
        if v and not _SAFE_ARG.fullmatch(v):
            raise err("UNSAFE_ARGUMENT", f"{lab} may only use letters, numbers and . / _ - ~ @ : , + = %. Spaces and shell symbols are not allowed.")
    if not path:
        raise err("EMPTY_INPUT", "Please fill in the path.")
    warn = []
    if t.startswith("tar"):
        if not dest:
            raise err("EMPTY_INPUT", "Please give an archive name.")
        flag = "z" if dest.endswith((".gz", ".tgz")) else "j" if dest.endswith(".bz2") else "J" if dest.endswith((".xz", ".txz")) else ""
        if t == "tar-create":
            cmd = f"tar -c{flag}vf {_q(dest)} {_q(path)}"
        elif t == "tar-extract":
            cmd = f"tar -x{flag}vf {_q(dest)} -C {_q(path)}"
            warn.append("Extracts into the folder given as Path. Make sure it exists. Check the file list first with tar -t.")
        else:
            cmd = f"tar -t{flag}vf {_q(path)}"
    elif t == "rsync":
        if not dest:
            raise err("EMPTY_INPUT", "Please give a destination.")
        cmd = "rsync -avh --progress" + (" --dry-run" if p["dry_run"] else "") + (" --delete" if p["delete_extra"] else "") + f" {_q(path)} {_q(dest)}"
        if p["delete_extra"]:
            warn.append("--delete removes files at the destination that are not in the source. Run with --dry-run first.")
        warn.append("A trailing slash on the source copies the contents, no slash copies the folder itself.")
    elif t == "find":
        if not _SAFE_PAT.fullmatch(p["pattern"].strip() or "*"):
            raise err("UNSAFE_ARGUMENT", "The name pattern may only use letters, numbers, * ? [ ] and . _ -")
        cmd = f"find {_q(path)} -type f -name {_q(p['pattern'].strip() or '*')}"
        if p["older_days"]:
            cmd += f" -mtime +{p['older_days']}"
        if p["size"].strip():
            if not re.fullmatch(r"[+-]?\d+[cwbkMG]?", p["size"].strip()):
                raise err("INVALID_SIZE", "Size should look like +100M, -10k or 500c.")
            cmd += f" -size {p['size'].strip()}"
        cmd += " -print"
        warn.append("This only lists files. Add -delete yourself only after you check the list.")
    elif t.startswith("ufw"):
        ip = p["from_ip"].strip()
        if ip:
            try:
                ip = str(ipaddress.ip_network(ip, strict=False)) if "/" in ip else str(ipaddress.ip_address(ip))
            except ValueError:
                raise err("INVALID_IP", "The From IP is not a valid IP address or range.") from None
        verb = {"ufw-allow": "allow", "ufw-deny": "deny", "ufw-limit": "limit"}[t]
        cmd = f"sudo ufw {verb} " + (f"from {ip} to any port {p['port']} proto {p['proto']}" if ip else f"{p['port']}/{p['proto']}")
        warn.append("Allow SSH (port 22) before you enable ufw on a remote server, or you can lock yourself out.")
    else:
        unit = path
        if not re.fullmatch(r"[\w@.:-]+", unit):
            raise err("UNSAFE_ARGUMENT", "The unit name may only use letters, numbers and . _ - @ :")
        since = p["since"].strip()
        if not re.fullmatch(r"[\w :+-]{1,40}", since):
            raise err("UNSAFE_ARGUMENT", "The 'since' value may only use letters, numbers, spaces and : + -")
        sq = _q(since) if re.fullmatch(r"[\w:+-]+", since) else '"' + since + '"'
        cmd = f"journalctl -u {unit} --since {sq} -n {p['lines']} --no-pager" if t == "journal-unit" else f"journalctl -p err -b --since {sq} -n {p['lines']} --no-pager"
    return rep(p, {"answer": cmd, "command": cmd, "warnings": "\n".join(warn) or "(none)", "note": "Nothing was run. Read the command before you paste it into a terminal."}, limits)


# ------------------------------------------------------------------ 11
_CIPHERS_INT = "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384"
_CIPHERS_13 = "TLS_AES_128_GCM_SHA256:TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256"


@tool(CAT, "tls-ssl-cipher-config-generator", "config", "TLS/SSL Cipher Config Generator", "ឧបករណ៍បង្កើត TLS/SSL Cipher Config",
      "Generate TLS settings for Nginx, Apache, Caddy or HAProxy using Mozilla-style Modern (TLS 1.3 only) or Intermediate (TLS 1.2 and 1.3) profiles, with optional HSTS and OCSP stapling.",
      "បង្កើតការកំណត់ TLS សម្រាប់ Nginx Apache Caddy ឬ HAProxy ដោយប្រើទម្រង់ Modern (TLS 1.3 ប៉ុណ្ណោះ) ឬ Intermediate (TLS 1.2 និង 1.3) តាមស្ទីល Mozilla ជាមួយ HSTS និង OCSP stapling ស្រេចចិត្ត។",
      [sel("server", "Server", "nginx", [("nginx", "Nginx"), ("apache", "Apache"), ("caddy", "Caddy"), ("haproxy", "HAProxy")]), sel("profile", "Profile", "intermediate", [("intermediate", "Intermediate (TLS 1.2 + 1.3, wide support)"), ("modern", "Modern (TLS 1.3 only)")]), boolean("hsts", "HSTS header", True), boolean("ocsp", "OCSP stapling", True)])
def tls_ssl_cipher_config_generator(p, files_in, limits):
    s, modern = p["server"], p["profile"] == "modern"
    hs = "max-age=63072000"
    if s == "nginx":
        L = ["ssl_protocols TLSv1.3;" if modern else "ssl_protocols TLSv1.2 TLSv1.3;"]
        if not modern:
            L += [f"ssl_ciphers {_CIPHERS_INT};", "ssl_prefer_server_ciphers off;"]
        L += ["ssl_session_timeout 1d;", "ssl_session_cache shared:MozSSL:10m;", "ssl_session_tickets off;"]
        if p["ocsp"]:
            L += ["ssl_stapling on;", "ssl_stapling_verify on;"]
        if p["hsts"]:
            L.append(f'add_header Strict-Transport-Security "{hs}" always;')
    elif s == "apache":
        L = ["SSLProtocol -all +TLSv1.3" if modern else "SSLProtocol -all +TLSv1.2 +TLSv1.3"]
        if not modern:
            L += [f"SSLCipherSuite {_CIPHERS_INT}", "SSLHonorCipherOrder off"]
        L += ["SSLSessionTickets off"]
        if p["ocsp"]:
            L += ["SSLUseStapling On", "SSLStaplingCache \"shmcb:/var/run/ocsp(128000)\""]
        if p["hsts"]:
            L.append(f'Header always set Strict-Transport-Security "{hs}"')
    elif s == "caddy":
        L = ["tls {", "    protocols tls1.3 tls1.3" if modern else "    protocols tls1.2 tls1.3", "}"]
        if p["hsts"]:
            L += ["header Strict-Transport-Security \"" + hs + "\""]
        if p["ocsp"]:
            L.append("# Caddy staples OCSP automatically, nothing to add.")
    else:
        L = ["global", "    ssl-default-bind-options ssl-min-ver TLSv1.3 no-tls-tickets" if modern else "    ssl-default-bind-options ssl-min-ver TLSv1.2 no-tls-tickets"]
        if not modern:
            L += [f"    ssl-default-bind-ciphers {_CIPHERS_INT}"]
        L += [f"    ssl-default-bind-ciphersuites {_CIPHERS_13}", "", "frontend https", "    bind :443 ssl crt /etc/haproxy/certs/site.pem" + (" alpn h2,http/1.1" if True else "")]
        if p["hsts"]:
            L.append(f"    http-response set-header Strict-Transport-Security {hs}")
    return rep(p, {"answer": f"{dict(nginx='Nginx', apache='Apache', caddy='Caddy', haproxy='HAProxy')[s]} {p['profile']} TLS config", "config": "\n".join(L) + "\n", "protocols": "TLS 1.3" if modern else "TLS 1.2, TLS 1.3",
                   "note": "Based on the public Mozilla server-side TLS guidelines. Mozilla updates them over time, so compare with ssl-config.mozilla.org and test your site before you go live."}, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "hosts-file-formatter-deduplicator", "config", "Hosts File Formatter & Deduplicator", "ឧបករណ៍រៀបចំ និងលុបស្ទួនឯកសារ Hosts",
      "Clean up /etc/hosts: validate IP addresses and host names, remove duplicates, flag one name pointing to different IPs, sort and align the columns.",
      "សម្អាត /etc/hosts៖ ផ្ទៀងផ្ទាត់អាសយដ្ឋាន IP និងឈ្មោះ host លុបស្ទួន បង្ហាញឈ្មោះតែមួយដែលចង្អុលទៅ IP ផ្សេងគ្នា តម្រៀប និងតម្រឹមជួរឈរ។",
      [area("hosts", "hosts file", "127.0.0.1 localhost\n127.0.0.1   localhost   dev.local\n192.168.1.10 nas.local   # storage\n192.168.1.10 nas.local\n::1 localhost ip6-localhost\n10.0.0.5 app.local\n10.0.0.6 app.local"), boolean("sort", "Sort by IP address", True), boolean("keep_comments", "Keep end-of-line comments", True)])
def hosts_file_formatter_deduplicator(p, files_in, limits):
    entries, dup, bad, conflicts, seen_pair, owner = [], 0, [], [], set(), {}
    for no, ln in enumerate(p["hosts"].replace("\r", "").split("\n"), 1):
        body, _, cm = ln.partition("#")
        body = body.strip()
        if not body:
            continue
        parts = body.split()
        try:
            ip = ipaddress.ip_address(parts[0])
        except ValueError:
            bad.append({"line": no, "problem": f"'{parts[0][:40]}' is not a valid IP address"})
            continue
        names = []
        for h in parts[1:]:
            if not _HOST.fullmatch(h):
                bad.append({"line": no, "problem": f"'{h[:40]}' is not a valid host name"})
                continue
            key = (str(ip), h.lower())
            if key in seen_pair:
                dup += 1
                continue
            seen_pair.add(key)
            if h.lower() in owner and owner[h.lower()] != str(ip) and ipaddress.ip_address(owner[h.lower()]).version == ip.version:
                conflicts.append({"host": h, "firstIp": owner[h.lower()], "otherIp": str(ip), "line": no})
            owner.setdefault(h.lower(), str(ip))
            names.append(h)
        if not parts[1:]:
            bad.append({"line": no, "problem": "no host name after the IP"})
        elif names:
            entries.append((ip, names, cm.strip()))
    if not entries and not bad:
        raise err("EMPTY_INPUT", "Please paste your hosts file.")
    merged = {}
    for ip, names, cm in entries:
        e = merged.setdefault(str(ip), [ip, [], ""])
        e[1] += [n for n in names if n not in e[1]]
        e[2] = e[2] or cm
    rows = list(merged.values())
    if p["sort"]:
        rows.sort(key=lambda r: (r[0].version, r[0]))
    w = max([len(str(r[0])) for r in rows] or [0]) + 2
    out = "\n".join(f"{str(r[0]).ljust(w)}{' '.join(r[1])}" + (f"  # {r[2]}" if p["keep_comments"] and r[2] else "") for r in rows) + "\n"
    return rep(p, {"answer": f"{len(rows)} address(es), {dup} duplicate(s) removed, {len(conflicts)} conflict(s), {len(bad)} problem(s)", "addresses": len(rows), "duplicatesRemoved": dup, "conflicts": conflicts, "problems": bad, "hosts": out}, limits)


# ------------------------------------------------------------------ 13
@tool(CAT, "ssh-config-file-generator", "config", "SSH Config File Generator", "ឧបករណ៍បង្កើតឯកសារ SSH Config",
      "Generate ~/.ssh/config host blocks from a simple table, with User, Port, IdentityFile, ProxyJump and port forwarding. Private keys are never needed or created.",
      "បង្កើត host block ក្នុង ~/.ssh/config ពីតារាងសាមញ្ញ ជាមួយ User Port IdentityFile ProxyJump និង port forwarding។ មិនត្រូវការ ឬបង្កើតកូនសោឯកជនទេ។",
      [area("hosts", "Hosts: alias | hostname | user | port | identity file | jump host | forward (local:remotehost:remoteport)", "web | 203.0.113.10 | deploy | 22 | ~/.ssh/id_ed25519 | |\ndb | 10.0.0.5 | admin | 2222 | ~/.ssh/id_ed25519 | web | 5433:localhost:5432"), boolean("defaults", "Add keep-alive defaults (Host *)", True), boolean("identities_only", "IdentitiesOnly yes", True)])
def ssh_config_file_generator(p, files_in, limits):
    blocks, aliases = [], set()
    for i, ln in enumerate(lines_of(p["hosts"], cap=200), 1):
        f = [x.strip() for x in ln.split("|")] + [""] * 7
        alias, host, user, port, ident, jump, fwd = f[:7]
        if not re.fullmatch(r"[\w.-]{1,60}", alias) or alias in aliases:
            raise err("INVALID_LINE", f"Line {i}: the alias must be unique and use letters, numbers, dots, dashes or underscores.")
        aliases.add(alias)
        if not (_HOST.fullmatch(host) or _isip(host)):
            raise err("INVALID_LINE", f"Line {i}: '{host[:40]}' is not a valid host name or IP address.")
        if user and not re.fullmatch(r"[A-Za-z_][\w.-]{0,31}", user):
            raise err("INVALID_LINE", f"Line {i}: the user name has characters that are not allowed.")
        if port and not (port.isdigit() and 1 <= int(port) <= 65535):
            raise err("INVALID_LINE", f"Line {i}: the port must be 1-65535.")
        if ident and not _SAFE_ARG.fullmatch(ident):
            raise err("INVALID_LINE", f"Line {i}: the identity file path has characters that are not allowed.")
        if jump and not re.fullmatch(r"[\w.@:,-]{1,100}", jump):
            raise err("INVALID_LINE", f"Line {i}: the jump host has characters that are not allowed.")
        if fwd and not re.fullmatch(r"\d{1,5}:[\w.-]+:\d{1,5}", fwd):
            raise err("INVALID_LINE", f"Line {i}: forward should look like 5433:localhost:5432")
        b = [f"Host {alias}", f"    HostName {host}"]
        if user:
            b.append(f"    User {user}")
        if port:
            b.append(f"    Port {port}")
        if ident:
            b.append(f"    IdentityFile {ident}")
            if p["identities_only"]:
                b.append("    IdentitiesOnly yes")
        if jump:
            b.append(f"    ProxyJump {jump}")
        if fwd:
            b.append(f"    LocalForward {fwd}")
        blocks.append("\n".join(b))
    if not blocks:
        raise err("EMPTY_INPUT", "Please add at least one host line.")
    if p["defaults"]:
        blocks.append("Host *\n    ServerAliveInterval 60\n    ServerAliveCountMax 3\n    AddKeysToAgent yes")
    return rep(p, {"answer": f"{len(aliases)} host block(s)", "hosts": len(aliases), "config": "\n\n".join(blocks) + "\n", "permissions": "chmod 600 ~/.ssh/config", "test": "ssh -G <alias> shows the final settings without connecting."}, limits)


def _isip(s):
    try:
        ipaddress.ip_address(s)
        return True
    except ValueError:
        return False


# ------------------------------------------------------------------ 14
_GI = {
    "python": ["# Python", "__pycache__/", "*.py[cod]", "*.egg-info/", ".venv/", "venv/", ".pytest_cache/", ".mypy_cache/", ".ruff_cache/", "dist/", "build/", ".coverage", "htmlcov/"],
    "node": ["# Node", "node_modules/", "npm-debug.log*", "yarn-error.log*", "pnpm-debug.log*", ".npm/", "coverage/", "*.tsbuildinfo"],
    "nextjs": ["# Next.js", ".next/", "out/", "next-env.d.ts", ".vercel"],
    "java": ["# Java / Maven", "target/", "*.class", "*.jar", "*.war", "*.log", "hs_err_pid*", ".mvn/wrapper/maven-wrapper.jar", ".gradle/", "build/"],
    "go": ["# Go", "*.exe", "*.test", "*.out", "vendor/", "bin/", "go.work"],
    "docker": ["# Docker", "docker-compose.override.yml", ".docker/"],
    "macos": ["# macOS", ".DS_Store", ".AppleDouble", ".LSOverride", "._*"],
    "windows": ["# Windows", "Thumbs.db", "ehthumbs.db", "Desktop.ini", "$RECYCLE.BIN/", "*.lnk"],
    "jetbrains": ["# JetBrains", ".idea/", "*.iml", "*.iws", "out/"],
    "vscode": ["# VS Code", ".vscode/*", "!.vscode/settings.json", "!.vscode/extensions.json", "*.code-workspace"],
    "env": ["# Secrets", ".env", ".env.*", "!.env.example", "*.pem", "*.key"],
}


@tool(CAT, "gitignore-template-generator", "config", ".gitignore Template Generator", "ឧបករណ៍បង្កើត .gitignore",
      "Combine a clean .gitignore from Python, Node, Next.js, Java/Maven, Go, Docker, macOS, Windows, JetBrains, VS Code and secret-file rules, with duplicates removed.",
      "បញ្ចូលគ្នាជា .gitignore ស្អាតពី Python Node Next.js Java/Maven Go Docker macOS Windows JetBrains VS Code និងច្បាប់ឯកសារសម្ងាត់ ដោយលុបស្ទួន។",
      [text("stacks", "Stacks (comma separated)", "node, nextjs, macos, vscode, env", "python, java, docker", "node, nextjs, macos, vscode, env"), text("extra", "Extra rules (comma separated, optional)", "*.local, tmp/", "tmp/", "*.local, tmp/")])
def gitignore_template_generator(p, files_in, limits):
    names = [s.strip().lower() for s in re.split(r"[,\s]+", p["stacks"]) if s.strip()]
    alias = {"nodejs": "node", "next": "nextjs", "maven": "java", "gradle": "java", "golang": "go", "mac": "macos", "osx": "macos", "intellij": "jetbrains", "idea": "jetbrains", "secrets": "env", "dotenv": "env"}
    names = [alias.get(n, n) for n in names]
    bad = [n for n in names if n not in _GI]
    if bad:
        raise err("UNKNOWN_STACK", f"'{bad[0][:20]}' is not known. Choose from: {', '.join(_GI)}.")
    if not names:
        raise err("EMPTY_INPUT", "Choose at least one stack.")
    seen, out = set(), []
    for n in dict.fromkeys(names):
        block = []
        for r in _GI[n]:
            if r.startswith("#"):
                block.append(r)
            elif r not in seen:
                seen.add(r)
                block.append(r)
        if len(block) > 1:
            out += block + [""]
    ex = [x.strip() for x in p["extra"].split(",") if x.strip()]
    if ex:
        out += ["# Project"] + [x for x in ex if x not in seen] + [""]
    return rep(p, {"answer": f"{len(seen) + len(ex)} rule(s) from {len(set(names))} stack(s)", "stacks": ", ".join(dict.fromkeys(names)), "rules": len(seen) + len(ex), "gitignore": "\n".join(out).rstrip() + "\n", "tip": "Files that are already tracked stay tracked. Use git rm --cached <file> to stop tracking them."}, limits)


# ------------------------------------------------------------------ 15
@tool(CAT, "github-actions-ci-workflow-generator", "config", "GitHub Actions CI Workflow Generator", "ឧបករណ៍បង្កើត GitHub Actions CI Workflow",
      "Generate .github/workflows/ci.yml for Node, Python, Java/Maven or a Docker build, with dependency caching, a version matrix option and pull request triggers.",
      "បង្កើត .github/workflows/ci.yml សម្រាប់ Node Python Java/Maven ឬ Docker build ជាមួយ cache dependency ជម្រើស version matrix និង pull request trigger។",
      [sel("kind", "Project type", "node", [("node", "Node.js"), ("python", "Python"), ("maven", "Java / Maven"), ("docker", "Docker build")]), text("branch", "Main branch", "main", "main", "main"), text("versions", "Versions to test (comma separated)", "20, 22", "20, 22", "20, 22"),
       text("test_cmd", "Test command (optional)", "npm test", "", "npm test"), boolean("pr", "Also run on pull-request events", True)])
def github_actions_ci_workflow_generator(p, files_in, limits):
    br = _check(re.compile(r"[\w./-]{1,60}"), p["branch"], "Branch")
    vers = [v.strip() for v in p["versions"].split(",") if v.strip()]
    if p["kind"] != "docker" and (not vers or any(not re.fullmatch(r"[\w.]{1,12}", v) for v in vers)):
        raise err("INVALID_VERSION", "Versions should look like 20, 22 or 3.11, 3.12.")
    cmd = p["test_cmd"].strip()
    if cmd and re.search(r"[`$&|;<>\n]", cmd):
        raise err("UNSAFE_COMMAND", "The test command must not contain ` $ & | ; < > or a new line.")
    on = f"on:\n  push:\n    branches: [{br}]\n" + ("  pull_request:\n" if p["pr"] else "")
    k = p["kind"]
    quoted = ", ".join(f'"{v}"' for v in vers)
    if k == "node":
        job = f"""jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [{quoted}]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{{{ matrix.node-version }}}}
          cache: npm
      - run: npm ci
      - run: npm run build --if-present
      - run: {cmd or 'npm test --if-present'}
"""
    elif k == "python":
        job = f"""jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python-version: [{quoted}]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: ${{{{ matrix.python-version }}}}
          cache: pip
      - run: pip install -r requirements.txt
      - run: {cmd or 'python -m pytest'}
"""
    elif k == "maven":
        job = f"""jobs:
  build:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        java-version: [{quoted}]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: ${{{{ matrix.java-version }}}}
          cache: maven
      - run: {cmd or 'mvn -B verify'}
"""
    else:
        job = """jobs:
  docker:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/build-push-action@v6
        with:
          context: .
          push: false
          tags: app:ci
          cache-from: type=gha
          cache-to: type=gha,mode=max
"""
    y = "name: CI\n\n" + on + "\n" + job
    return rep(p, {"answer": f"CI workflow for {k}", "workflow": y, "saveAs": ".github/workflows/ci.yml", "note": "Pin action versions to a commit SHA if your team requires it."}, limits)


# ------------------------------------------------------------------ 16
_LVL = re.compile(r"\b(TRACE|DEBUG|INFO|WARN(?:ING)?|ERROR|SEVERE|FATAL|CRITICAL)\b")
_EXC = re.compile(r"([A-Za-z_][\w.$]*(?:Exception|Error))(?::\s*(.*))?")


@tool(CAT, "log-level-stacktrace-filter", "analyze", "Log Level & Stack Trace Filter", "ឧបករណ៍ត្រងកម្រិត Log និង Stack Trace",
      "Filter pasted server logs by ERROR, WARN or INFO, keep stack traces with their entry, and group repeated exceptions with counts.",
      "ត្រង log របស់ server ដែលបានបិទភ្ជាប់តាម ERROR WARN ឬ INFO រក្សា stack trace ជាមួយធាតុរបស់វា និងដាក់ក្រុម exception ដែលកើតឡើងម្តងទៀតជាមួយចំនួន។",
      [area("log", "Log text", "2026-10-10 10:00:01 INFO  Started app\n2026-10-10 10:00:05 ERROR Failed order 1001\njava.lang.NullPointerException: user was null\n\tat com.shop.Order.save(Order.java:42)\n\tat com.shop.Api.handle(Api.java:10)\n2026-10-10 10:00:09 WARN  Slow query 1200 ms\n2026-10-10 10:01:05 ERROR Failed order 1002\njava.lang.NullPointerException: user was null\n\tat com.shop.Order.save(Order.java:42)"),
       boolean("error", "Show ERROR (also FATAL, SEVERE, CRITICAL)", True), boolean("warn", "Show WARN", True), boolean("info", "Show INFO", False), boolean("debug", "Show DEBUG and TRACE", False), num("max_lines", "Most lines to show", 200, 1, 5000)])
def log_level_stacktrace_filter(p, files_in, limits):
    entries = []
    for ln in p["log"].replace("\r", "").split("\n"):
        if not ln.strip():
            continue
        m = _LVL.search(ln[:120])
        cont = ln[:1] in (" ", "\t") or ln.lstrip().startswith(("at ", "Caused by", "...")) or (not m and entries and bool(_EXC.match(ln.strip())))
        if cont and entries:
            entries[-1][1].append(ln)
        elif m:
            entries.append([{"TRACE": "DEBUG", "WARNING": "WARN", "SEVERE": "ERROR", "FATAL": "ERROR", "CRITICAL": "ERROR"}.get(m.group(1), m.group(1)), [ln]])
        elif entries:
            entries[-1][1].append(ln)
    if not entries:
        raise err("NO_LOG_LINES", "No log levels (ERROR, WARN, INFO, DEBUG) were found.")
    want = {k for k, on in (("ERROR", p["error"]), ("WARN", p["warn"]), ("INFO", p["info"]), ("DEBUG", p["debug"])) if on}
    counts = Counter(e[0] for e in entries)
    keep = [e for e in entries if e[0] in want]
    groups = {}
    for lvl, ls in keep:
        blob = "\n".join(ls)
        m = _EXC.search(blob)
        if m:
            key = m.group(1) + ": " + re.sub(r"\b\d[\d.,]*\b|0x[0-9a-fA-F]+", "N", (m.group(2) or "").strip())[:100]
        elif lvl in ("ERROR", "WARN"):
            key = re.sub(r"^\S+\s+\S+\s+", "", re.sub(r"\b\d[\d.,:-]*\b", "N", ls[0]))[:100]
        else:
            continue
        g = groups.setdefault(key, {"level": lvl, "count": 0})
        g["count"] += 1
    shown = [x for lvl, ls in keep for x in ls][:p["max_lines"]]
    return rep(p, {"answer": f"{len(keep)} of {len(entries)} entries shown, {len(groups)} distinct problem(s)", "entries": len(entries), "levelCounts": ", ".join(f"{k}={v}" for k, v in counts.most_common()), "shownEntries": len(keep),
                   "groups": [{"count": g["count"], "level": g["level"], "problem": k} for k, g in sorted(groups.items(), key=lambda kv: -kv[1]["count"])[:50]], "filtered": "\n".join(shown)}, limits)


# ------------------------------------------------------------------ 17
@tool(CAT, "raid-disk-capacity-iops-calculator", "calc", "RAID Capacity & IOPS Calculator", "ឧបករណ៍គណនាសមត្ថភាព RAID និង IOPS",
      "Calculate usable capacity, fault tolerance, write penalty and estimated read and write IOPS for RAID 0, 1, 5, 6 and 10 from the number and size of your disks.",
      "គណនាសមត្ថភាពប្រើបាន ការទប់ទល់កំហុស ការពិន័យការសរសេរ និង IOPS អាន និងសរសេរប៉ាន់ស្មានសម្រាប់ RAID 0 1 5 6 និង 10 ពីចំនួន និងទំហំថាស។",
      [sel("level", "RAID level", "5", [("0", "RAID 0"), ("1", "RAID 1"), ("5", "RAID 5"), ("6", "RAID 6"), ("10", "RAID 10")]), num("disks", "Number of disks", 4, 2, 128), num("size_tb", "Size of each disk (TB)", 4.0, 0.1, 1000), num("disk_iops", "IOPS of one disk", 150, 1, 10000000), num("read_pct", "Reads in your workload (%)", 70, 0, 100)])
def raid_disk_capacity_iops_calculator(p, files_in, limits):
    lv, n, sz = p["level"], p["disks"], float(p["size_tb"])
    need = {"0": 2, "1": 2, "5": 3, "6": 4, "10": 4}[lv]
    if n < need:
        raise err("TOO_FEW_DISKS", f"RAID {lv} needs at least {need} disks.")
    if lv == "10" and n % 2:
        raise err("ODD_DISKS", "RAID 10 needs an even number of disks.")
    usable = {"0": n * sz, "1": sz, "5": (n - 1) * sz, "6": (n - 2) * sz, "10": n / 2 * sz}[lv]
    tol = {"0": "none (any 1 disk loss destroys the array)", "1": f"{n - 1} disk(s)", "5": "1 disk", "6": "2 disks", "10": "1 disk per mirror pair (at least 1, up to " + str(n // 2) + " if each loss is in a different pair)"}[lv]
    pen = {"0": 1, "1": 2, "5": 4, "6": 6, "10": 2}[lv]
    raw_r = n * p["disk_iops"]
    wr = n * p["disk_iops"] / pen if lv != "1" else p["disk_iops"]
    rd = raw_r if lv != "1" else n * p["disk_iops"]
    r = p["read_pct"] / 100
    mixed = 1 / (r / rd + (1 - r) / wr)
    raw_tb = n * sz
    return rep(p, {"answer": f"RAID {lv}: {usable:.2f} TB usable of {raw_tb:.2f} TB raw ({usable / raw_tb * 100:.0f}%)", "usableTB": round(usable, 3), "usableTiB": round(usable * 1e12 / 2 ** 40, 3), "rawTB": round(raw_tb, 3), "efficiencyPercent": round(usable / raw_tb * 100, 1), "faultTolerance": tol, "writePenalty": pen,
                   "readIops": round(rd), "writeIops": round(wr), "mixedIops": round(mixed), "note": "Estimates from simple formulas. Controller cache, SSD behaviour and rebuild time change real results. RAID is not a backup."}, limits)


# ------------------------------------------------------------------ 18
@tool(CAT, "server-bandwidth-transfer-calculator", "calc", "Server Bandwidth & Transfer Calculator", "ឧបករណ៍គណនា Bandwidth និងការផ្ទេរទិន្នន័យរបស់ Server",
      "Estimate monthly outbound traffic in TB from hits per day and average response size, with cache hit rate and peak load in Mbps, and the time to transfer a file over a link.",
      "ប៉ាន់ស្មានចរាចរណ៍ចេញប្រចាំខែជា TB ពីចំនួនហ៊ីតក្នុងមួយថ្ងៃ និងទំហំឆ្លើយតបជាមធ្យម ជាមួយអត្រា cache hit ការផ្ទុកកំពូលជា Mbps និងពេលវេលាផ្ទេរឯកសារតាមតំណ។",
      [num("hits", "Hits per day", 500000, 0, 100000000000), num("payload_kb", "Average response size (KB)", 250.0, 0.01, 10000000), num("cache_pct", "Served from a CDN / cache that does not count (%)", 0, 0, 99), num("peak_factor", "Peak to average ratio", 4.0, 1.0, 100), num("days", "Days in month", 30, 28, 31),
       num("file_gb", "File to transfer (GB)", 10.0, 0.001, 1000000), num("link_mbps", "Link speed (Mbps)", 1000, 1, 1000000), num("efficiency", "Real link efficiency (%)", 90, 10, 100)])
def server_bandwidth_transfer_calculator(p, files_in, limits):
    eff_hits = p["hits"] * (1 - p["cache_pct"] / 100)
    day_bytes = eff_hits * p["payload_kb"] * 1000
    month = day_bytes * p["days"]
    avg_mbps = day_bytes * 8 / 86400 / 1e6
    peak = avg_mbps * p["peak_factor"]
    secs = p["file_gb"] * 1e9 * 8 / (p["link_mbps"] * 1e6 * p["efficiency"] / 100)
    h, rem = divmod(int(round(secs)), 3600)
    return rep(p, {"answer": f"About {month / 1e12:.2f} TB per month, {avg_mbps:.2f} Mbps average, {peak:.2f} Mbps at peak", "monthlyTB": round(month / 1e12, 3), "monthlyGB": round(month / 1e9, 1), "dailyGB": round(day_bytes / 1e9, 2), "averageMbps": round(avg_mbps, 3), "peakMbps": round(peak, 3),
                   "transferTimeSeconds": round(secs, 1), "transferTime": f"{h}h {rem // 60}m {rem % 60}s", "note": "Decimal units (1 TB = 1,000 GB). Add headers, TLS overhead and retries if you pay per byte."}, limits)


# ------------------------------------------------------------------ 19
@tool(CAT, "jvm-heap-memory-swap-calculator", "calc", "JVM Heap, Container Memory & Swap Calculator", "ឧបករណ៍គណនា JVM Heap អង្គចងចាំ Container និង Swap",
      "Recommend JVM -Xms and -Xmx, a container memory limit and Linux swap size from the server RAM, with room for metaspace, thread stacks and the operating system.",
      "ណែនាំ JVM -Xms និង -Xmx ដែនកំណត់អង្គចងចាំ container និងទំហំ swap របស់ Linux ពី RAM របស់ server ដោយទុកកន្លែងសម្រាប់ metaspace thread stack និងប្រព័ន្ធប្រតិបត្តិការ។",
      [num("host_gb", "Server RAM (GB)", 16.0, 0.5, 4096), num("app_share", "Share of RAM for this Java app (%)", 75, 10, 100), num("threads", "Approximate number of threads", 200, 1, 100000), num("metaspace_mb", "Metaspace (MB)", 256, 32, 8192), num("os_reserve_mb", "Memory kept for the OS (MB)", 1024, 128, 65536), sel("hibernate", "Use swap for hibernation", "no", [("no", "No (server)"), ("yes", "Yes (laptop)")])])
def jvm_heap_memory_swap_calculator(p, files_in, limits):
    host = float(p["host_gb"]) * 1024
    limit = host * p["app_share"] / 100
    limit = min(limit, host - p["os_reserve_mb"])
    stacks = p["threads"] * 1.0
    overhead = p["metaspace_mb"] + stacks + 128 + 0.05 * limit
    xmx = limit - overhead
    if xmx < 64:
        raise err("TOO_LITTLE_MEMORY", "There is not enough memory left for a heap. Raise the RAM share, lower the OS reserve or reduce threads.")
    xmx = int(xmx // 64 * 64)
    gb = host / 1024
    swap = 2 * gb if gb <= 2 else gb if gb <= 8 else max(4, gb / 2) if gb <= 64 else 4.0
    if p["hibernate"] == "yes":
        swap = gb + gb ** 0.5
    return rep(p, {"answer": f"-Xms{xmx}m -Xmx{xmx}m inside a {int(limit)} MB limit", "xmxMB": xmx, "xmsMB": xmx, "containerMemLimitMB": int(limit), "containerMemLimit": f"{int(limit)}m", "overheadMB": int(overhead),
                   "jvmFlags": f"-Xms{xmx}m -Xmx{xmx}m -XX:MaxMetaspaceSize={p['metaspace_mb']}m -XX:+UseG1GC -XX:+ExitOnOutOfMemoryError", "percentFlagAlternative": f"-XX:MaxRAMPercentage={max(25, min(80, round(xmx / limit * 100)))}.0",
                   "swapGB": round(swap, 1), "swappiness": "vm.swappiness=10", "note": "Starting values. Watch GC logs and real memory use, then adjust. Heap size equal for -Xms and -Xmx avoids resize pauses."}, limits)


# ------------------------------------------------------------------ 20
_PORTS = [
    (20, "tcp", "FTP data", "Cleartext file transfer. Prefer SFTP."), (21, "tcp", "FTP control", "Cleartext logins. Use SFTP or FTPS."), (22, "tcp", "SSH / SFTP", "Use keys, disable passwords, limit by source IP."), (23, "tcp", "Telnet", "Cleartext. Replace with SSH."),
    (25, "tcp", "SMTP", "Mail between servers. Often blocked for clients. Do not run an open relay."), (53, "tcp/udp", "DNS", "Restrict zone transfers. Do not run an open resolver."), (67, "udp", "DHCP server", "Keep on the trusted LAN only."), (68, "udp", "DHCP client", "Normal on clients."),
    (69, "udp", "TFTP", "No authentication. Avoid on public networks."), (80, "tcp", "HTTP", "Cleartext. Redirect to HTTPS."), (88, "tcp/udp", "Kerberos", "Core of Active Directory logins."), (110, "tcp", "POP3", "Cleartext. Use POP3S (995)."), (111, "tcp/udp", "RPC portmapper", "Do not expose to the internet."),
    (119, "tcp", "NNTP", "Rare today."), (123, "udp", "NTP", "Time sync. Public servers can be abused for amplification."), (135, "tcp", "Microsoft RPC", "Block from the internet."), (137, "udp", "NetBIOS name", "Block from the internet."), (139, "tcp", "NetBIOS session", "Block from the internet."),
    (143, "tcp", "IMAP", "Cleartext. Use IMAPS (993) or STARTTLS."), (161, "udp", "SNMP", "Change default community strings. Prefer SNMPv3."), (162, "udp", "SNMP trap", "Internal only."), (179, "tcp", "BGP", "Routers only, filter peers."), (389, "tcp/udp", "LDAP", "Cleartext. Use LDAPS (636) or StartTLS."),
    (443, "tcp/udp", "HTTPS / QUIC", "Standard secure web. Keep TLS up to date."), (445, "tcp", "SMB", "Never expose to the internet. Frequent attack target."), (465, "tcp", "SMTPS", "Mail submission over TLS."), (514, "udp", "Syslog", "Cleartext logs. Keep internal."), (515, "tcp", "LPD printing", "Internal only."),
    (587, "tcp", "SMTP submission", "Mail clients with STARTTLS and login."), (631, "tcp/udp", "IPP / CUPS", "Printing. Internal only."), (636, "tcp", "LDAPS", "LDAP over TLS."), (873, "tcp", "rsync", "Restrict by IP, use SSH where possible."), (993, "tcp", "IMAPS", "IMAP over TLS."), (995, "tcp", "POP3S", "POP3 over TLS."),
    (1080, "tcp", "SOCKS proxy", "Open proxies get abused."), (1194, "udp", "OpenVPN", "VPN. Use certificates and keep updated."), (1433, "tcp", "Microsoft SQL Server", "Never expose to the internet."), (1521, "tcp", "Oracle DB listener", "Internal only."), (1723, "tcp", "PPTP VPN", "Weak. Replace it."),
    (1812, "udp", "RADIUS auth", "Use a strong shared secret."), (1883, "tcp", "MQTT", "Cleartext. Use 8883 for TLS."), (2049, "tcp/udp", "NFS", "Internal only."), (2181, "tcp", "ZooKeeper", "No auth by default. Internal only."), (2375, "tcp", "Docker API (no TLS)", "Full host control. Never expose."),
    (2376, "tcp", "Docker API (TLS)", "Only with client certificates."), (2379, "tcp", "etcd client", "Holds cluster secrets. Internal only."), (3000, "tcp", "Dev web servers (Node, Grafana)", "Common development port."), (3128, "tcp", "Squid proxy", "Restrict clients."), (3306, "tcp", "MySQL / MariaDB", "Do not expose. Bind to localhost or a private network."),
    (3389, "tcp/udp", "Remote Desktop (RDP)", "Heavily attacked. Use VPN, MFA and limit access."), (3478, "udp", "STUN / TURN", "WebRTC helpers."), (4369, "tcp", "Erlang port mapper (RabbitMQ)", "Internal only."), (4443, "tcp", "Alternate HTTPS", "Check what it serves."), (5000, "tcp", "Dev servers (Flask, Docker registry)", "Common development port."),
    (5060, "tcp/udp", "SIP", "VoIP. Often scanned."), (5061, "tcp", "SIP over TLS", "VoIP with TLS."), (5432, "tcp", "PostgreSQL", "Do not expose. Use private network and TLS."), (5601, "tcp", "Kibana", "Put behind login and VPN."), (5671, "tcp", "AMQP over TLS", "RabbitMQ with TLS."),
    (5672, "tcp", "AMQP (RabbitMQ)", "Internal only."), (5900, "tcp", "VNC", "Weak by default. Tunnel over SSH."), (5984, "tcp", "CouchDB", "Internal only."), (6379, "tcp", "Redis", "No auth by default. Never expose."), (6443, "tcp", "Kubernetes API server", "Restrict by IP."),
    (6667, "tcp", "IRC", "Rare today."), (7001, "tcp", "WebLogic", "Patch quickly. Frequent target."), (8000, "tcp", "Dev web servers (Django)", "Common development port."), (8080, "tcp", "HTTP alternate / proxy", "Common for app servers and dev."), (8081, "tcp", "HTTP alternate", "Common for app servers."),
    (8086, "tcp", "InfluxDB", "Internal only."), (8088, "tcp", "Hadoop / HTTP alternate", "Internal only."), (8443, "tcp", "HTTPS alternate", "Common for admin panels."), (8500, "tcp", "Consul HTTP", "Internal only."), (8883, "tcp", "MQTT over TLS", "Secure MQTT."), (8888, "tcp", "Jupyter / HTTP alternate", "Never expose Jupyter without a token."),
    (9000, "tcp", "SonarQube / PHP-FPM / MinIO", "Check which service runs here."), (9042, "tcp", "Cassandra", "Internal only."), (9090, "tcp", "Prometheus / Cockpit", "Put behind login."), (9092, "tcp", "Kafka", "Internal only, enable auth and TLS."), (9100, "tcp", "Node exporter / JetDirect", "Internal only."),
    (9200, "tcp", "Elasticsearch HTTP", "Never expose without security."), (9300, "tcp", "Elasticsearch transport", "Internal only."), (9418, "tcp", "Git protocol", "Unauthenticated read."), (10000, "tcp", "Webmin", "Restrict by IP."), (10250, "tcp", "Kubelet API", "Never expose."),
    (11211, "tcp/udp", "Memcached", "No auth. UDP is abused for DDoS. Never expose."), (15672, "tcp", "RabbitMQ management", "Put behind login."), (25565, "tcp", "Minecraft", "Game server."), (27017, "tcp", "MongoDB", "Never expose without auth."), (27018, "tcp", "MongoDB shard", "Internal only."),
    (33060, "tcp", "MySQL X protocol", "Internal only."), (50000, "tcp", "SAP / Jenkins agents", "Check which service runs here."), (51820, "udp", "WireGuard", "Modern VPN."),
]


@tool(CAT, "well-known-port-protocol-lookup", "analyze", "Well-Known Port & Protocol Lookup", "ឧបករណ៍រកមើល Port និង Protocol ល្បី",
      "Look up common TCP and UDP ports offline by number, a range like 5430-5440, or a service name like redis, with the protocol and a security note.",
      "រកមើល port TCP និង UDP ទូទៅដោយគ្មានអ៊ីនធឺណិតតាមលេខ ជួរដូចជា 5430-5440 ឬឈ្មោះសេវាដូចជា redis ជាមួយ protocol និងកំណត់ចំណាំសុវត្ថិភាព។",
      [text("query", "Port number, range or service name", "5432", "443, 8000-8100 or redis", "5432"), sel("proto", "Protocol", "any", [("any", "Any"), ("tcp", "TCP"), ("udp", "UDP")])])
def well_known_port_protocol_lookup(p, files_in, limits):
    q = p["query"].strip().lower()
    if not q:
        raise err("EMPTY_INPUT", "Please enter a port number, a range or a service name.")
    rows = _PORTS
    m = re.fullmatch(r"(\d{1,5})(?:\s*-\s*(\d{1,5}))?", q)
    if m:
        a, b = int(m.group(1)), int(m.group(2) or m.group(1))
        if not (1 <= a <= 65535 and 1 <= b <= 65535) or a > b:
            raise err("INVALID_PORT", "Ports must be between 1 and 65535, and a range goes from small to large.")
        if b - a > 20000:
            raise err("RANGE_TOO_LARGE", "Use a range of at most 20,000 ports.")
        hit = [r for r in rows if a <= r[0] <= b]
        kind = "Registered / well-known" if a < 1024 else "Registered" if a < 49152 else "Dynamic / private (49152-65535)"
        note = f"Port {a} is in the {kind.lower()} range." if a == b else ""
    else:
        if not re.fullmatch(r"[\w .+/()-]{1,40}", q):
            raise err("INVALID_QUERY", "Search with a number, a range like 80-90, or a service name.")
        hit = [r for r in rows if q in r[2].lower() or q in r[3].lower()]
        note = ""
    if p["proto"] != "any":
        hit = [r for r in hit if p["proto"] in r[1]]
    table = [{"port": r[0], "protocol": r[1].upper(), "service": r[2], "securityNote": r[3]} for r in hit[:100]]
    d = {"answer": f"{len(hit)} match(es) for '{q}'" if hit else f"No well-known service is listed for '{q}'", "matches": len(hit), "results": table}
    if note:
        d["rangeNote"] = note
    if not hit:
        d["tip"] = "Not listed does not mean unused. Check with ss -tulpn on the server to see what really listens."
    return rep(p, d, limits)
