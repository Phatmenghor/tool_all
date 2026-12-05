"""Real-input tests for the 20 System Administration Tools."""
from __future__ import annotations

import json

import pytest

import xcat
from app.errors import ToolError
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("sysadmin")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json", r.mime
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)


def _rules(d):
    return {f["rule"] for f in d["findings"]}


def test_dockerfile():
    d = jcall("dockerfile-linter-best-practices")
    assert {"image-tag", "secret-in-image", "root-user", "apt-cleanup", "layer-cache", "dockerignore"} <= _rules(d), _rules(d)
    good = "FROM python:3.12-slim\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY app ./app\nUSER app\nHEALTHCHECK CMD true\nCMD [\"python\", \"-m\", \"app\"]"
    d = jcall("dockerfile-linter-best-practices", dockerfile=good)
    assert d["high"] == 0 and d["medium"] == 0, d["findings"]
    fails("dockerfile-linter-best-practices", "EMPTY_INPUT", dockerfile="# only a comment")


def test_compose():
    import yaml
    d = jcall("docker-compose-validator-mapper")
    assert d["startOrder"] == "db -> api -> web" and d["services"] == 3
    msgs = " ".join(i["message"] for i in d["issues"])
    assert "Host port 8080" in msgs and "pgdata" in msgs
    cyc = "services:\n  a:\n    image: x:1\n    depends_on: [b]\n  b:\n    image: x:1\n    depends_on: [a]\n"
    assert any("Circular" in i["message"] for i in jcall("docker-compose-validator-mapper", compose=cyc)["issues"])
    fails("docker-compose-validator-mapper", "NO_SERVICES", compose="version: '3'")
    fails("docker-compose-validator-mapper", "INVALID_YAML", compose="a: [")


def test_nginx():
    d = jcall("nginx-server-block-generator")
    assert "proxy_pass http://127.0.0.1:3000;" in d["config"] and "return 301 https://" in d["config"] and d["config"].count("server {") == 2
    d = jcall("nginx-server-block-generator", mode="spa", ssl=False, root="/var/www/x")
    assert "try_files $uri $uri/ /index.html;" in d["config"] and "listen 80;" in d["config"]
    assert "return 301" in jcall("nginx-server-block-generator", mode="redirect")["config"]
    fails("nginx-server-block-generator", "INVALID_NAME", server_name="bad name!")
    fails("nginx-server-block-generator", "INVALID_UPSTREAM", upstream="ftp://x")


def test_htaccess():
    d = jcall("apache-htaccess-rule-generator")
    h = d["htaccess"]
    assert "RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]" in h and "Require ip 198.51.100.0/24" in h and "Require not ip 192.0.2.10" in h and "max-age=2592000" in h
    fails("apache-htaccess-rule-generator", "INVALID_IP", allow="999.1.1.1")


def test_systemd():
    d = jcall("systemd-service-timer-generator")
    assert "ExecStart=/usr/bin/node /opt/myapp/server.js" in d["serviceFile"] and "OnCalendar=*-*-* 03:00:00" in d["timerFile"] and "NoNewPrivileges=true" in d["serviceFile"]
    assert "timerFile" not in jcall("systemd-service-timer-generator", on_calendar="")
    fails("systemd-service-timer-generator", "INVALID_COMMAND", exec_start="node server.js")
    fails("systemd-service-timer-generator", "INVALID_COMMAND", exec_start="/bin/sh -c 'a; b'")


def test_cron_converter():
    d = jcall("cron-next-runs-systemd-converter")
    assert d["onCalendar"] == "Mon..Fri *-*-* 2:30:00" and d["firstRun"].startswith("2026-01-01 02:30") and d["times"] == 10
    assert d["nextRuns"].splitlines()[2].startswith("2026-01-05 02:30")
    d = jcall("cron-next-runs-systemd-converter", expr="*/15 * * * *", count=3)
    assert d["onCalendar"] == "*-*-* *:0/15:00" and d["nextRuns"].splitlines()[0].startswith("2026-01-01 00:15")
    d = jcall("cron-next-runs-systemd-converter", mode="calendar", expr="Mon..Fri *-*-* 09:30:00")
    assert d["cron"] == "30 9 * * 1-5"
    assert jcall("cron-next-runs-systemd-converter", mode="calendar", expr="daily")["cron"] == "0 0 * * *"
    assert jcall("cron-next-runs-systemd-converter", expr="0 0 29 2 *", count=1, start="2026-03-01 00:00")["firstRun"].startswith("2028-02-29")
    fails("cron-next-runs-systemd-converter", "NEVER_RUNS", expr="0 0 31 2 *")
    fails("cron-next-runs-systemd-converter", "INVALID_CRON", expr="61 * * * *")
    fails("cron-next-runs-systemd-converter", "INVALID_CRON", expr="* * *")
    fails("cron-next-runs-systemd-converter", "UNSUPPORTED_SECONDS", mode="calendar", expr="*-*-* 10:00:30")
    fails("cron-next-runs-systemd-converter", "INVALID_DATE", start="yesterday")


def test_kubernetes():
    import yaml
    d = jcall("kubernetes-yaml-manifest-generator")
    docs = list(yaml.safe_load_all(d["yaml"]))
    assert [x["kind"] for x in docs] == ["Deployment", "Service", "Ingress"]
    c = docs[0]["spec"]["template"]["spec"]["containers"][0]
    assert c["resources"]["limits"]["memory"] == "256Mi" and c["readinessProbe"]["httpGet"]["path"] == "/healthz" and c["livenessProbe"]["initialDelaySeconds"] == 15
    assert docs[2]["spec"]["tls"][0]["hosts"] == ["app.example.com"]
    assert len(list(yaml.safe_load_all(jcall("kubernetes-yaml-manifest-generator", host="")["yaml"]))) == 2
    fails("kubernetes-yaml-manifest-generator", "INVALID_VALUE", name="Bad_Name")
    fails("kubernetes-yaml-manifest-generator", "INVALID_QUANTITY", mem_lim="lots")


def test_env_tool():
    d = jcall("env-diff-example-sanitizer")
    assert d["onlyInFirst"] == "API_TOKEN, DB_PASSWORD" and d["onlyInSecond"] == "NEW_FLAG" and d["changedKeys"] == "APP_ENV" and d["unchanged"] == 2
    assert "s3cret" not in json.dumps(d) and "production" not in json.dumps(d)
    d = jcall("env-diff-example-sanitizer", mode="sanitize")
    lines = d["envExample"].splitlines()
    assert lines == ["APP_ENV=production", "DB_HOST=db.internal", "DB_PASSWORD=", "API_TOKEN=", "PORT=8080"], lines
    fails("env-diff-example-sanitizer", "INVALID_LINE", a="NOEQUALS")


def test_access_log():
    d = jcall("nginx-apache-access-log-analyzer")
    assert d["lines"] == 4 and d["totalBytes"] == 2326 + 120 + 0 + 153 and d["errorRatePercent"] == 50.0 and d["serverErrorRatePercent"] == 25.0
    assert d["topPaths"][0]["count"] == 1 and {"path": "/api/users", "count": 1} in d["topPaths"]
    fails("nginx-apache-access-log-analyzer", "NO_LOG_LINES", log="hello world")


def test_cli_builder():
    assert jcall("linux-cli-command-builder")["command"] == "tar -czvf backup.tar.gz /var/www"
    r = jcall("linux-cli-command-builder", task="rsync", path="/data/", dest="user@host:/backup/")
    assert r["command"] == "rsync -avh --progress --dry-run /data/ user@host:/backup/" and "--delete" not in r["command"]
    assert jcall("linux-cli-command-builder", task="rsync", path="/a", dest="/b", delete_extra=True, dry_run=False)["command"] == "rsync -avh --progress --delete /a /b"
    assert jcall("linux-cli-command-builder", task="find", path="/var/log", pattern="*.log", older_days=7, size="+100M")["command"] == "find /var/log -type f -name '*.log' -mtime +7 -size +100M -print"
    assert jcall("linux-cli-command-builder", task="ufw-allow", port=443, from_ip="203.0.113.5")["command"] == "sudo ufw allow from 203.0.113.5 to any port 443 proto tcp"
    assert jcall("linux-cli-command-builder", task="journal-unit", path="nginx.service")["command"].startswith("journalctl -u nginx.service --since")
    fails("linux-cli-command-builder", "UNSAFE_ARGUMENT", path="/tmp; rm -rf /")
    fails("linux-cli-command-builder", "UNSAFE_ARGUMENT", path="$(whoami)")
    fails("linux-cli-command-builder", "INVALID_IP", task="ufw-allow", from_ip="x.y")


def test_tls_config():
    d = jcall("tls-ssl-cipher-config-generator")
    assert "ssl_protocols TLSv1.2 TLSv1.3;" in d["config"] and "ECDHE-ECDSA-AES128-GCM-SHA256" in d["config"]
    d = jcall("tls-ssl-cipher-config-generator", profile="modern")
    assert "ssl_protocols TLSv1.3;" in d["config"] and "ssl_ciphers" not in d["config"]
    for s in ("apache", "caddy", "haproxy"):
        assert jcall("tls-ssl-cipher-config-generator", server=s)["config"].strip()
    assert "SSLProtocol -all +TLSv1.3" in jcall("tls-ssl-cipher-config-generator", server="apache", profile="modern")["config"]


def test_hosts():
    d = jcall("hosts-file-formatter-deduplicator")
    assert d["duplicatesRemoved"] == 2 and [c["host"] for c in d["conflicts"]] == ["app.local"], d["conflicts"]
    assert d["hosts"].splitlines()[0].split()[:2] == ["10.0.0.5", "app.local"]
    d = jcall("hosts-file-formatter-deduplicator", hosts="999.1.1.1 bad\n127.0.0.1 ok_host!")
    assert len(d["problems"]) == 2


def test_ssh_config():
    d = jcall("ssh-config-file-generator")
    assert "ProxyJump web" in d["config"] and "LocalForward 5433:localhost:5432" in d["config"] and d["config"].count("Host ") == 3
    fails("ssh-config-file-generator", "INVALID_LINE", hosts="a | host.example.com | root | 99999")
    fails("ssh-config-file-generator", "INVALID_LINE", hosts="a | h.com\na | h2.com")


def test_gitignore():
    d = jcall("gitignore-template-generator")
    assert ".next/" in d["gitignore"] and ".DS_Store" in d["gitignore"] and d["gitignore"].count("node_modules/") == 1
    d = jcall("gitignore-template-generator", stacks="node, nodejs, python")
    assert d["gitignore"].count("node_modules/") == 1 and "__pycache__/" in d["gitignore"]
    fails("gitignore-template-generator", "UNKNOWN_STACK", stacks="cobol")


def test_github_actions():
    import yaml
    for kind in ("node", "python", "maven", "docker"):
        d = jcall("github-actions-ci-workflow-generator", kind=kind, versions="3.11, 3.12" if kind == "python" else "20, 22")
        y = yaml.safe_load(d["workflow"])
        assert y["name"] == "CI" and "jobs" in y and "push" in y[True if True in y else "on"]
    y = yaml.safe_load(jcall("github-actions-ci-workflow-generator")["workflow"])
    assert y["jobs"]["build"]["strategy"]["matrix"]["node-version"] == ["20", "22"]
    fails("github-actions-ci-workflow-generator", "UNSAFE_COMMAND", test_cmd="npm test; rm -rf /")


def test_log_filter():
    d = jcall("log-level-stacktrace-filter")
    assert d["entries"] == 4 and d["shownEntries"] == 3 and d["groups"][0]["count"] == 2 and "NullPointerException" in d["groups"][0]["problem"]
    assert "Slow query" in d["filtered"] and "at com.shop.Order.save" in d["filtered"]
    assert "Slow query" not in jcall("log-level-stacktrace-filter", warn=False)["filtered"]
    d = jcall("log-level-stacktrace-filter", error=False, warn=False, info=True)
    assert d["shownEntries"] == 1
    fails("log-level-stacktrace-filter", "NO_LOG_LINES", log="nothing here")


def test_raid():
    d = jcall("raid-disk-capacity-iops-calculator")
    assert d["usableTB"] == 12.0 and d["writePenalty"] == 4 and d["readIops"] == 600 and d["writeIops"] == 150
    assert jcall("raid-disk-capacity-iops-calculator", level="6", disks=6, size_tb=10.0)["usableTB"] == 40.0
    assert jcall("raid-disk-capacity-iops-calculator", level="10", disks=6, size_tb=2.0)["usableTB"] == 6.0
    assert jcall("raid-disk-capacity-iops-calculator", level="1", disks=2, size_tb=8.0)["usableTB"] == 8.0
    fails("raid-disk-capacity-iops-calculator", "TOO_FEW_DISKS", level="5", disks=2)
    fails("raid-disk-capacity-iops-calculator", "ODD_DISKS", level="10", disks=5)


def test_bandwidth():
    d = jcall("server-bandwidth-transfer-calculator")
    assert d["monthlyTB"] == 3.75 and d["dailyGB"] == 125.0 and abs(d["averageMbps"] - 11.574) < 0.001
    assert abs(d["transferTimeSeconds"] - 88.9) < 0.1
    assert jcall("server-bandwidth-transfer-calculator", cache_pct=50)["monthlyTB"] == 1.875


def test_jvm():
    d = jcall("jvm-heap-memory-swap-calculator")
    assert d["xmxMB"] % 64 == 0 and d["xmxMB"] < d["containerMemLimitMB"] <= 16 * 1024 and d["swapGB"] == 8.0
    assert f"-Xmx{d['xmxMB']}m" in d["jvmFlags"]
    assert jcall("jvm-heap-memory-swap-calculator", host_gb=1.0, app_share=60, threads=50, os_reserve_mb=256, metaspace_mb=64)["swapGB"] == 2.0
    fails("jvm-heap-memory-swap-calculator", "TOO_LITTLE_MEMORY", host_gb=0.5, metaspace_mb=512)


def test_ports():
    d = jcall("well-known-port-protocol-lookup")
    assert d["results"][0]["service"] == "PostgreSQL" and d["results"][0]["port"] == 5432
    assert [r["port"] for r in jcall("well-known-port-protocol-lookup", query="redis")["results"]] == [6379]
    assert {r["port"] for r in jcall("well-known-port-protocol-lookup", query="80-90")["results"]} == {80, 88}
    assert [r["port"] for r in jcall("well-known-port-protocol-lookup", query="53", proto="udp")["results"]] == [53]
    assert jcall("well-known-port-protocol-lookup", query="54321")["matches"] == 0
    fails("well-known-port-protocol-lookup", "INVALID_PORT", query="70000")
    fails("well-known-port-protocol-lookup", "INVALID_QUERY", query="a;b")


xcat.install(globals(), "sysadmin", "sysadmin", "cat_sysadmin", "system-admin-tools", 20, ("sysadmin_tools",), {})
