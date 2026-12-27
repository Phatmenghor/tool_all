/* Docker Tools: security hardening and scanner command generators (agent B). Text only: nothing is signed, scanned or installed here. */
import {
  O,
  bo,
  block,
  clip,
  cmt,
  dockerName,
  doc,
  fail,
  head,
  join,
  line,
  lim,
  listOpt,
  mk,
  nu,
  out,
  plain,
  readLines,
  se,
  shellOf,
  ta,
  tx,
  warn,
  yq,
  type DockerTool,
  type Shell,
} from "../core/b-kit";

const SEC_REFS = ["engine-security", "cli-reference"];
const CAPS = [
  "AUDIT_CONTROL",
  "AUDIT_READ",
  "AUDIT_WRITE",
  "BLOCK_SUSPEND",
  "BPF",
  "CHECKPOINT_RESTORE",
  "CHOWN",
  "DAC_OVERRIDE",
  "DAC_READ_SEARCH",
  "FOWNER",
  "FSETID",
  "IPC_LOCK",
  "IPC_OWNER",
  "KILL",
  "LEASE",
  "LINUX_IMMUTABLE",
  "MAC_ADMIN",
  "MAC_OVERRIDE",
  "MKNOD",
  "NET_ADMIN",
  "NET_BIND_SERVICE",
  "NET_BROADCAST",
  "NET_RAW",
  "PERFMON",
  "SETFCAP",
  "SETGID",
  "SETPCAP",
  "SETUID",
  "SYS_ADMIN",
  "SYS_BOOT",
  "SYS_CHROOT",
  "SYS_MODULE",
  "SYS_NICE",
  "SYS_PACCT",
  "SYS_PTRACE",
  "SYS_RAWIO",
  "SYS_RESOURCE",
  "SYS_TIME",
  "SYS_TTY_CONFIG",
  "SYSLOG",
  "WAKE_ALARM",
];
const DANGEROUS = new Set([
  "SYS_ADMIN",
  "SYS_MODULE",
  "SYS_RAWIO",
  "DAC_READ_SEARCH",
  "MAC_ADMIN",
  "MAC_OVERRIDE",
  "SYS_PTRACE",
  "SYS_BOOT",
  "BPF",
  "NET_ADMIN",
]);
const image = (name: string, v: string): string => {
  const s = plain(name, v);
  if (!/^[A-Za-z0-9][A-Za-z0-9._/:@-]{0,254}$/.test(s)) fail("bBadValue", { name, detail: clip(s, 40) });
  return s;
};
const IMG = tx("image", "myorg/app:1.4.2", "Image reference (name:tag or name@sha256:...).", "ឯកសារយោងរូបភាព (name:tag ឬ name@sha256:...)។");
const SVC = tx("service", "app", "Service name.", "ឈ្មោះសេវា។");
const GEN = (en: string, kh: string) => lim("gen", en, kh);

function capList(text: string): string[] {
  return readLines(text, { keepComments: false })
    .slice(0, 60)
    .flatMap((l) => l.split(/[\s,]+/))
    .filter(Boolean)
    .map((c) => {
      const n = c.replace(/^CAP_/i, "").toUpperCase();
      if (!CAPS.includes(n)) fail("bBadValue", { name: "capability", detail: `${clip(c, 30)} is not a Linux capability` });
      return n;
    });
}

// ------------------------------------------------------------------------------------------------- seccomp
const DENY = [
  "acct",
  "add_key",
  "bpf",
  "clock_adjtime",
  "clock_settime",
  "create_module",
  "delete_module",
  "finit_module",
  "get_kernel_syms",
  "init_module",
  "ioperm",
  "iopl",
  "kcmp",
  "kexec_file_load",
  "kexec_load",
  "keyctl",
  "lookup_dcookie",
  "mbind",
  "mount",
  "move_pages",
  "nfsservctl",
  "open_by_handle_at",
  "perf_event_open",
  "personality",
  "pivot_root",
  "process_vm_readv",
  "process_vm_writev",
  "ptrace",
  "query_module",
  "quotactl",
  "reboot",
  "request_key",
  "set_mempolicy",
  "setns",
  "settimeofday",
  "stime",
  "swapoff",
  "swapon",
  "sysfs",
  "umount",
  "umount2",
  "unshare",
  "uselib",
  "userfaultfd",
  "ustat",
  "vm86",
  "vm86old",
];
const BASE = [
  "access",
  "arch_prctl",
  "brk",
  "capget",
  "capset",
  "chdir",
  "clock_nanosleep",
  "clone",
  "clone3",
  "close",
  "close_range",
  "connect",
  "dup",
  "dup2",
  "dup3",
  "epoll_create1",
  "epoll_ctl",
  "epoll_pwait",
  "epoll_wait",
  "eventfd2",
  "execve",
  "exit",
  "exit_group",
  "faccessat",
  "faccessat2",
  "fchdir",
  "fchown",
  "fcntl",
  "flock",
  "fstat",
  "fstatfs",
  "futex",
  "getcwd",
  "getdents64",
  "getegid",
  "geteuid",
  "getgid",
  "getpid",
  "getppid",
  "getrandom",
  "getsockname",
  "getsockopt",
  "gettid",
  "getuid",
  "ioctl",
  "kill",
  "lseek",
  "madvise",
  "mmap",
  "mprotect",
  "munmap",
  "newfstatat",
  "nanosleep",
  "open",
  "openat",
  "pipe",
  "pipe2",
  "poll",
  "ppoll",
  "prctl",
  "pread64",
  "prlimit64",
  "read",
  "readlink",
  "readlinkat",
  "recvfrom",
  "recvmsg",
  "rseq",
  "rt_sigaction",
  "rt_sigprocmask",
  "rt_sigreturn",
  "sched_getaffinity",
  "sched_yield",
  "sendmsg",
  "sendto",
  "set_robust_list",
  "set_tid_address",
  "setgid",
  "setgroups",
  "setsockopt",
  "setuid",
  "sigaltstack",
  "socket",
  "stat",
  "statfs",
  "statx",
  "tgkill",
  "uname",
  "wait4",
  "write",
  "writev",
  "bind",
  "listen",
  "accept",
  "accept4",
  "getpeername",
  "select",
  "pselect6",
  "umask",
  "unlink",
  "unlinkat",
  "rename",
  "renameat",
  "mkdir",
  "mkdirat",
  "getdents",
  "lstat",
  "fsync",
  "ftruncate",
  "pwrite64",
  "readv",
  "sysinfo",
  "getrlimit",
  "setrlimit",
  "chmod",
  "fchmod",
  "fchmodat",
  "chown",
  "rmdir",
  "dup2",
  "shutdown",
  "socketpair",
  "memfd_create",
  "mremap",
  "msync",
  "mincore",
  "getpgrp",
  "setsid",
  "setpgid",
  "gettimeofday",
  "clock_gettime",
  "time",
  "times",
];
const ARCH: Record<string, string[]> = {
  x86_64: ["SCMP_ARCH_X86_64", "SCMP_ARCH_X86", "SCMP_ARCH_X32"],
  aarch64: ["SCMP_ARCH_AARCH64", "SCMP_ARCH_ARM"],
};
const ACTIONS = [
  "SCMP_ACT_ALLOW",
  "SCMP_ACT_ERRNO",
  "SCMP_ACT_KILL",
  "SCMP_ACT_KILL_PROCESS",
  "SCMP_ACT_KILL_THREAD",
  "SCMP_ACT_TRAP",
  "SCMP_ACT_TRACE",
  "SCMP_ACT_LOG",
  "SCMP_ACT_NOTIFY",
];
const syscallNames = (text: string): string[] => {
  const names = new Set<string>();
  for (const l of text.split(/\r?\n/).slice(0, 100_000)) {
    const m = /^\s*[0-9.]+\s+[0-9.]+\s+[0-9]+\s+[0-9]*\s*([a-z_][a-z0-9_]*)\s*$/.exec(l) ?? /^\s*([a-z_][a-z0-9_]{1,40})\s*$/.exec(l);
    if (m) names.add(m[1]);
  }
  return [...names];
};

const tlsFiles = (shell: Shell, d: string) => (shell === "bash" ? `${d}` : d);

export const securityGenTools: Record<string, DockerTool> = {
  "docker-capability-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ capability របស់ Docker",
    ov: [
      "Writes cap_drop: [ALL] plus the capabilities you list, for docker run and Compose, and warns about the dangerous ones.",
      "សរសេរ cap_drop: [ALL] បូកនឹង capability ដែលអ្នករាយ សម្រាប់ docker run និង Compose ហើយព្រមានអំពីផ្នែកគ្រោះថ្នាក់។",
    ],
    use: [
      "Use it to give a process exactly the capabilities it needs, for example NET_BIND_SERVICE for a web server on port 80.",
      "ប្រើវាដើម្បីផ្តល់ដល់ដំណើរការនូវ capability ដែលវាត្រូវការយ៉ាងពិតប្រាកដ ឧទាហរណ៍ NET_BIND_SERVICE សម្រាប់ web server លើច្រក 80។",
    ],
    lim: GEN(
      "You must know which capabilities your app needs: a missing one shows up as 'operation not permitted' at run time.",
      "អ្នកត្រូវដឹងថា capability ណាដែលកម្មវិធីត្រូវការ៖ capability ដែលបាត់បង្ហាញជា 'operation not permitted' ពេលដំណើរការ។",
    ),
    opts: [IMG, SVC, O.shell],
    s: [
      { input: "NET_BIND_SERVICE\nCHOWN\nSETUID\nSETGID" },
      { input: "NET_ADMIN, SYS_PTRACE", image: "myorg/tool:2", service: "tool", shell: "powershell" },
    ],
    rel: ["docker-capability-drop-generator", "docker-dangerous-capability-detector", "docker-no-new-privileges-configuration-generator"],
    refs: SEC_REFS,
    run: (o, text) => {
      const shell = shellOf(o);
      const caps = [...new Set(capList(text))];
      const img = image("image", o.str("image", "myorg/app:1.4.2") ?? "");
      const svc = dockerName("service", o.str("service", "app") ?? "");
      const bad = caps.filter((c) => DANGEROUS.has(c));
      return out(
        join(
          doc(shell, "Capabilities", "Linux (Docker Engine, Docker Desktop VM)"),
          bad.length > 0 && warn(`Dangerous capabilities requested: ${bad.join(", ")}. Each one widens what a container escape can do.`),
          block(shell, ["docker", "run", "-d"], [["--cap-drop", "ALL"], ...caps.map((c) => ["--cap-add", c])], [img]),
          cmt("Compose Specification:"),
          `services:\n  ${yq(svc)}:\n    image: ${yq(img)}\n    cap_drop:\n      - ALL\n    cap_add:\n${caps.map((c) => `      - ${c}`).join("\n")}`,
          cmt("Verify inside: docker exec NAME sh -c 'grep Cap /proc/1/status' then decode with capsh --decode=<CapEff>"),
        ),
        "capabilities.txt",
      );
    },
  }),

  "docker-capability-drop-generator": mk({
    kh: "កម្មវិធីបង្កើតការទម្លាក់ capability របស់ Docker",
    ov: [
      "Writes --cap-drop for all capabilities or for the risky members of Docker's default set (NET_RAW, MKNOD, SETFCAP, SYS_CHROOT, AUDIT_WRITE...), and lists what the default set contains.",
      "សរសេរ --cap-drop សម្រាប់ capability ទាំងអស់ ឬសមាជិកប្រថុយប្រថាននៃសំណុំលំនាំដើមរបស់ Docker (NET_RAW, MKNOD, SETFCAP, SYS_CHROOT, AUDIT_WRITE...) ហើយរាយអ្វីដែលសំណុំលំនាំដើមមាន។",
    ],
    use: [
      "Use it when you cannot yet list the needed capabilities and want a quick safer baseline.",
      "ប្រើវាពេលអ្នកមិនទាន់អាចរាយ capability ដែលត្រូវការ ហើយចង់បានមូលដ្ឋានសុវត្ថិភាពជាងយ៉ាងឆាប់។",
    ],
    lim: GEN(
      "Docker's default set has 14 capabilities; dropping ALL may break images that chown files or bind low ports at start-up.",
      "សំណុំលំនាំដើមរបស់ Docker មាន ១៤ capability៖ ការទម្លាក់ ALL អាចធ្វើឲ្យរូបភាពដែល chown ឯកសារ ឬ bind ច្រកទាបពេលចាប់ផ្តើមខូច។",
    ),
    input: false,
    opts: [
      se(
        "mode",
        ["all", "risky-defaults"],
        "all",
        "Drop everything, or only the risky default capabilities.",
        "ទម្លាក់ទាំងអស់ ឬតែ capability លំនាំដើមដែលប្រថុយប្រថាន។",
      ),
      IMG,
      SVC,
      O.shell,
    ],
    s: [{ mode: "all" }, { mode: "risky-defaults", shell: "powershell" }],
    rel: ["docker-capability-configuration-generator", "docker-dangerous-capability-detector", "docker-read-only-filesystem-generator"],
    refs: SEC_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const all = o.choice("mode", ["all", "risky-defaults"] as const, "all") === "all";
      const drop = all ? ["ALL"] : ["NET_RAW", "MKNOD", "SETFCAP", "SYS_CHROOT", "AUDIT_WRITE", "FSETID", "SETPCAP"];
      const img = image("image", o.str("image", "myorg/app:1.4.2") ?? "");
      const svc = dockerName("service", o.str("service", "app") ?? "");
      return out(
        join(
          doc(shell, "Drop capabilities", "Linux"),
          block(
            shell,
            ["docker", "run", "-d"],
            drop.map((c) => ["--cap-drop", c]),
            [img],
          ),
          cmt("Compose Specification:"),
          `services:\n  ${yq(svc)}:\n    image: ${yq(img)}\n    cap_drop:\n${drop.map((c) => `      - ${c}`).join("\n")}`,
          cmt(
            "Docker's default capability set: CHOWN, DAC_OVERRIDE, FSETID, FOWNER, MKNOD, NET_RAW, SETGID, SETUID, SETFCAP, SETPCAP, NET_BIND_SERVICE, SYS_CHROOT, KILL, AUDIT_WRITE.",
            all
              ? "With ALL dropped add back only what you need (capability configuration generator)."
              : "Keep the rest only if the app needs it.",
          ),
        ),
        "cap-drop.txt",
      );
    },
  }),

  "docker-read-only-filesystem-generator": mk({
    kh: "កម្មវិធីបង្កើត filesystem បានតែអានរបស់ Docker",
    ov: [
      "Writes a read-only root file system with tmpfs for the paths that must be writable and volumes for data, for docker run and Compose.",
      "សរសេរ root filesystem បានតែអានជាមួយ tmpfs សម្រាប់ផ្លូវដែលត្រូវសរសេរបាន និង volume សម្រាប់ទិន្នន័យ សម្រាប់ docker run និង Compose។",
    ],
    use: [
      "Use it to stop an attacker (or a bug) from changing binaries and config inside the container.",
      "ប្រើវាដើម្បីបញ្ឈប់អ្នកវាយប្រហារ (ឬកំហុស) មិនឲ្យផ្លាស់ប្តូរ binary និង config ក្នុង container។",
    ],
    lim: GEN(
      "Find the writable paths your app needs by testing: logs, pid files, caches and temp directories differ per image (nginx: /var/cache/nginx, /var/run).",
      "រកផ្លូវដែលត្រូវសរសេរបានដោយការសាកល្បង៖ log, pid file, cache និងថត temp ខុសគ្នាតាមរូបភាព (nginx: /var/cache/nginx, /var/run)។",
    ),
    input: false,
    opts: [
      IMG,
      SVC,
      ta("tmpfs", "tmpfs paths, one per line.", "ផ្លូវ tmpfs មួយក្នុងមួយបន្ទាត់។", "/tmp\n/run"),
      ta("volumes", "Writable data volumes as name:/path, one per line.", "volume ទិន្នន័យដែលសរសេរបាន ជា name:/path មួយក្នុងមួយបន្ទាត់។"),
      O.shell,
    ],
    s: [
      { tmpfs: "/tmp\n/run" },
      {
        image: "nginx:1.27",
        service: "web",
        tmpfs: "/tmp\n/var/cache/nginx\n/var/run",
        volumes: "logs:/var/log/nginx",
        shell: "powershell",
      },
    ],
    rel: ["docker-read-only-mount-generator", "docker-tmpfs-mount-generator", "docker-no-new-privileges-configuration-generator"],
    refs: ["tmpfs", ...SEC_REFS],
    run: (o) => {
      const shell = shellOf(o);
      const img = image("image", o.str("image", "myorg/app:1.4.2") ?? "");
      const svc = dockerName("service", o.str("service", "app") ?? "");
      const tm = listOpt(o, "tmpfs").map((p) => {
        if (!p.startsWith("/") || /[,:"]/.test(p)) fail("bBadValue", { name: "tmpfs", detail: clip(p, 30) });
        return p;
      });
      const vols = listOpt(o, "volumes").map((v) => {
        if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*:\/[^:,"]+$/.test(v)) fail("bBadValue", { name: "volumes", detail: clip(v, 40) });
        return v;
      });
      return out(
        join(
          doc(shell, "Read-only root file system", "Linux, Docker Desktop"),
          block(shell, ["docker", "run", "-d"], [["--read-only"], ...tm.map((t) => ["--tmpfs", t]), ...vols.map((v) => ["-v", v])], [img]),
          cmt("Compose Specification:"),
          `services:\n  ${yq(svc)}:\n    image: ${yq(img)}\n    read_only: true${tm.length ? `\n    tmpfs:\n${tm.map((t) => `      - ${t}`).join("\n")}` : ""}${vols.length ? `\n    volumes:\n${vols.map((v) => `      - ${JSON.stringify(v)}`).join("\n")}` : ""}`,
          cmt("If the container fails with 'Read-only file system', run it once without --read-only and list changes: docker diff NAME"),
        ),
        "read-only-fs.txt",
      );
    },
  }),

  "docker-no-new-privileges-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ no-new-privileges របស់ Docker",
    ov: [
      "Writes no-new-privileges for docker run, Compose and as a daemon-wide default in daemon.json.",
      "សរសេរ no-new-privileges សម្រាប់ docker run, Compose និងជាលំនាំដើមទូទាំង daemon ក្នុង daemon.json។",
    ],
    use: [
      "Use it to stop a process from gaining privileges through setuid binaries or file capabilities.",
      "ប្រើវាដើម្បីបញ្ឈប់ដំណើរការមិនឲ្យទទួលបានសិទ្ធិតាម binary setuid ឬ capability ឯកសារ។",
    ],
    lim: GEN(
      "It breaks software that relies on setuid helpers (sudo, ping with file caps, some mount helpers); test before you make it the default.",
      "វាធ្វើឲ្យកម្មវិធីដែលពឹងលើ setuid helper (sudo, ping ជាមួយ file caps, mount helper ខ្លះ) ខូច៖ សាកល្បងមុនធ្វើវាជាលំនាំដើម។",
    ),
    input: false,
    opts: [IMG, SVC, O.shell],
    s: [{}, { image: "nginx:1.27", service: "web", shell: "powershell" }],
    rel: ["docker-capability-drop-generator", "docker-read-only-filesystem-generator", "docker-seccomp-profile-generator"],
    refs: SEC_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const img = image("image", o.str("image", "myorg/app:1.4.2") ?? "");
      const svc = dockerName("service", o.str("service", "app") ?? "");
      return out(
        join(
          doc(shell, "no-new-privileges", "Linux"),
          block(shell, ["docker", "run", "-d"], [["--security-opt", "no-new-privileges:true"]], [img]),
          cmt("Compose Specification:"),
          `services:\n  ${yq(svc)}:\n    image: ${yq(img)}\n    security_opt:\n      - no-new-privileges:true`,
          cmt("Daemon-wide default (daemon.json, then restart dockerd):"),
          JSON.stringify({ "no-new-privileges": true }, null, 2),
          cmt("Verify: docker inspect --format '{{.HostConfig.SecurityOpt}}' NAME"),
        ),
        "no-new-privileges.txt",
      );
    },
  }),

  "docker-seccomp-profile-generator": mk({
    kh: "កម្មវិធីបង្កើតទម្រង់ seccomp របស់ Docker",
    ov: [
      "Writes a seccomp profile: a deny-list (everything allowed except dangerous syscalls) or an allow-list built from the syscall names you paste (one per line or the output of strace -c), plus the docker run flag.",
      "សរសេរទម្រង់ seccomp៖ deny-list (អនុញ្ញាតទាំងអស់លើកលែង syscall គ្រោះថ្នាក់) ឬ allow-list ដែលបង្កើតពីឈ្មោះ syscall ដែលអ្នកបិទភ្ជាប់ (មួយក្នុងមួយបន្ទាត់ ឬលទ្ធផល strace -c) ព្រមទាំងទង់ docker run។",
    ],
    use: [
      "Use the deny-list for a quick extra layer. Build an allow-list only after tracing your app under realistic load.",
      "ប្រើ deny-list សម្រាប់ស្រទាប់បន្ថែមលឿន។ បង្កើត allow-list តែក្រោយតាមដានកម្មវិធីក្រោមបន្ទុកជាក់ស្តែង។",
    ],
    lim: GEN(
      "Docker's built-in default profile is already a curated allow-list and is usually better: a hand-made allow-list that misses a syscall your app uses on a rare path will make it crash there. strace only sees the paths that ran. Test with --security-opt seccomp=FILE before production.",
      "ទម្រង់លំនាំដើមក្នុង Docker ជា allow-list ដែលបានជ្រើសរើសរួចហើយ ហើយជាទូទៅល្អជាង៖ allow-list ធ្វើដោយដៃដែលខកខាន syscall ដែលកម្មវិធីប្រើលើផ្លូវដែលកម្រ នឹងធ្វើឲ្យវាគាំងនៅទីនោះ។ strace ឃើញតែផ្លូវដែលបានដំណើរការ។ សាកល្បងដោយ --security-opt seccomp=FILE មុន production។",
    ),
    opts: [
      se("mode", ["denylist", "allowlist"], "denylist", "Deny-list or allow-list.", "deny-list ឬ allow-list។"),
      bo(
        "includeBase",
        true,
        "Allow-list: add a common base set most processes need to start (still test your app).",
        "allow-list៖ បន្ថែមសំណុំមូលដ្ឋានទូទៅដែលដំណើរការភាគច្រើនត្រូវការដើម្បីចាប់ផ្តើម (នៅតែត្រូវសាកល្បងកម្មវិធី)។",
      ),
      se("arch", ["x86_64", "aarch64"], "x86_64", "CPU architecture.", "ស្ថាបត្យកម្ម CPU។"),
      IMG,
      O.shell,
    ],
    s: [
      { input: "ptrace\nmount\nkeyctl", mode: "denylist" },
      {
        input:
          "% time     seconds  usecs/call     calls    errors syscall\n------ ----------- ----------- --------- --------- ----------------\n 50.00    0.000100           5        20           read\n 30.00    0.000060           3        20           write\n 20.00    0.000040           2        20           epoll_wait\n------ ----------- ----------- --------- --------- ----------------\n100.00    0.000200                    60           total",
        mode: "allowlist",
        shell: "powershell",
      },
    ],
    rel: ["docker-seccomp-profile-validator", "docker-apparmor-profile-generator", "docker-no-new-privileges-configuration-generator"],
    refs: SEC_REFS,
    run: (o, text) => {
      const shell = shellOf(o);
      const mode = o.choice("mode", ["denylist", "allowlist"] as const, "denylist");
      const arch = o.choice("arch", ["x86_64", "aarch64"] as const, "x86_64");
      let names = syscallNames(text).filter((n) => !["total", "syscall", "calls", "errors", "seconds", "time"].includes(n));
      if (names.length === 0) fail("bNoData", { what: "syscall name" });
      names = [...new Set(names)].slice(0, 600);
      let profile: Record<string, unknown>;
      if (mode === "denylist")
        profile = {
          defaultAction: "SCMP_ACT_ALLOW",
          architectures: ARCH[arch],
          syscalls: [{ names: [...new Set([...DENY, ...names])].sort(), action: "SCMP_ACT_ERRNO", errnoRet: 1 }],
        };
      else
        profile = {
          defaultAction: "SCMP_ACT_ERRNO",
          defaultErrnoRet: 1,
          architectures: ARCH[arch],
          syscalls: [{ names: [...new Set([...(o.bool("includeBase", true) ? BASE : []), ...names])].sort(), action: "SCMP_ACT_ALLOW" }],
        };
      const img = image("image", o.str("image", "myorg/app:1.4.2") ?? "");
      return out(
        join(
          cmt(
            mode === "denylist"
              ? "Deny-list profile: everything is allowed except the syscalls you listed."
              : "Allow-list profile: only listed syscalls are allowed; test thoroughly.",
          ),
          JSON.stringify(profile, null, 2),
          cmt("Use (save the JSON as profile.json):"),
          block(shell, ["docker", "run", "-d"], [["--security-opt", "seccomp=profile.json"]], [img]),
          cmt(
            'Compose: security_opt: ["seccomp=./profile.json"]',
            mode === "denylist"
              ? "Known dangerous syscalls you may want to add (Docker's default profile already blocks most): " +
                  DENY.slice(0, 12).join(", ") +
                  ", ..."
              : "Syscalls blocked by this profile return EPERM, so a failure shows as 'operation not permitted'.",
          ),
        ),
        "seccomp-profile.json",
        {},
        "application/json",
      );
    },
  }),

  "docker-seccomp-profile-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ទម្រង់ seccomp របស់ Docker",
    ov: [
      "Validates a seccomp profile JSON: defaultAction and action names, architectures, syscall entries (names, action, args, includes/excludes) and warns when the profile allows everything or lets dangerous syscalls through.",
      "ផ្ទៀងផ្ទាត់ JSON ទម្រង់ seccomp៖ ឈ្មោះ defaultAction និង action, architectures, ធាតុ syscall (names, action, args, includes/excludes) ហើយព្រមានពេលទម្រង់អនុញ្ញាតទាំងអស់ ឬឲ្យ syscall គ្រោះថ្នាក់ឆ្លងកាត់។",
    ],
    use: ["Use it before passing a profile to --security-opt seccomp=FILE.", "ប្រើវាមុនបញ្ជូនទម្រង់ទៅ --security-opt seccomp=FILE។"],
    lim: lim(
      "ana",
      "It checks structure and names by pattern: it has no complete syscall table, so a misspelled but well-formed name is not detected. The container runtime is the final judge.",
      "វាពិនិត្យរចនាសម្ព័ន្ធ និងឈ្មោះតាមគំរូ៖ វាគ្មានតារាង syscall ពេញលេញទេ ដូច្នេះឈ្មោះសរសេរខុសតែមានទម្រង់ត្រឹមត្រូវមិនត្រូវបានរកឃើញទេ។ container runtime ជាអ្នកកាត់សេចក្តីចុងក្រោយ។",
    ),
    s: [
      {
        input:
          '{"defaultAction":"SCMP_ACT_ERRNO","architectures":["SCMP_ARCH_X86_64"],"syscalls":[{"names":["read","write","exit_group"],"action":"SCMP_ACT_ALLOW"}]}',
      },
      {
        input:
          '{"defaultAction":"SCMP_ACT_ALLOW","syscalls":[{"names":["ptrace","Mount"],"action":"SCMP_ACT_FOO"},{"names":[],"action":"SCMP_ACT_ALLOW"}]}',
      },
    ],
    rel: ["docker-seccomp-profile-generator", "docker-apparmor-profile-generator", "docker-container-security-analyzer"],
    refs: SEC_REFS,
    run: (_o, text) => {
      let j: unknown;
      try {
        j = JSON.parse(text);
      } catch (e) {
        fail("bBadJson", { detail: clip(e instanceof Error ? e.message : "parse error", 100) });
      }
      const p = j as Record<string, unknown>;
      const f: string[] = [];
      if (!p || typeof p !== "object" || Array.isArray(p)) fail("bBadValue", { name: "profile", detail: "a JSON object is required" });
      const da = String(p.defaultAction ?? "");
      if (!ACTIONS.includes(da)) f.push(`error defaultAction: ${clip(da, 30) || "missing"} is not a SCMP_ACT_* action`);
      if (da === "SCMP_ACT_ALLOW" && !Array.isArray(p.syscalls))
        f.push("warning allowsEverything: defaultAction ALLOW with no syscall rules is the same as no filter");
      const arch = p.architectures;
      if (arch !== undefined && (!Array.isArray(arch) || arch.some((a) => typeof a !== "string" || !/^SCMP_ARCH_[A-Z0-9_]+$/.test(a))))
        f.push("error architectures: expected SCMP_ARCH_* strings");
      if (!Array.isArray(p.syscalls) && p.syscalls !== undefined) f.push("error syscalls: must be an array");
      const allowed = new Set<string>();
      (Array.isArray(p.syscalls) ? p.syscalls : []).forEach((s: unknown, i) => {
        const e = s as Record<string, unknown>;
        if (!e || typeof e !== "object") return void f.push(`error syscalls[${i}]: not an object`);
        const names = Array.isArray(e.names) ? e.names : typeof e.name === "string" ? [e.name] : [];
        if (names.length === 0) f.push(`error syscalls[${i}]: no names`);
        for (const n of names)
          if (typeof n !== "string" || !/^[a-z_][a-z0-9_]{0,40}$/.test(n))
            f.push(`error syscalls[${i}]: ${clip(String(n), 20)} is not a syscall name (lower case letters, digits, _)`);
        if (!ACTIONS.includes(String(e.action)))
          f.push(`error syscalls[${i}]: action ${clip(String(e.action), 25)} is not a SCMP_ACT_* action`);
        if (e.action === "SCMP_ACT_ALLOW") for (const n of names) allowed.add(String(n));
      });
      const risky = DENY.filter((d) => allowed.has(d));
      if (risky.length)
        f.push(`warning dangerousAllowed: ${risky.slice(0, 15).join(", ")}${risky.length > 15 ? ", ..." : ""} are explicitly allowed`);
      if (da !== "SCMP_ACT_ALLOW" && allowed.size === 0 && Array.isArray(p.syscalls))
        f.push("warning nothingAllowed: no syscall is allowed, the container cannot start");
      return { valid: !f.some((x) => x.startsWith("error")), allowedSyscalls: allowed.size, findings: f.length ? f : ["ok"] };
    },
  }),

  "docker-apparmor-profile-generator": mk({
    kh: "កម្មវិធីបង្កើតទម្រង់ AppArmor របស់ Docker",
    ov: [
      "Writes an AppArmor profile in the style of docker-default with extra denies you choose (raw sockets, mount, ptrace, /proc and /sys writes) and the commands to load it and run a container with it.",
      "សរសេរទម្រង់ AppArmor តាមរចនាប័ទ្ម docker-default ជាមួយការបដិសេធបន្ថែមដែលអ្នកជ្រើស (raw socket, mount, ptrace, សរសេរ /proc និង /sys) និងពាក្យបញ្ជាដើម្បីផ្ទុកវា និងដំណើរការ container ជាមួយវា។",
    ],
    use: [
      "Use it on Ubuntu or Debian hosts to confine one container more than the default profile does.",
      "ប្រើវាលើ host Ubuntu ឬ Debian ដើម្បីបង្ខាំង container មួយឲ្យតឹងជាងទម្រង់លំនាំដើម។",
    ],
    lim: GEN(
      "Linux with AppArmor only (not Docker Desktop on macOS/Windows, not SELinux hosts). Check the syntax with 'sudo apparmor_parser -Q -K FILE' before you load it; a too-strict profile breaks the app.",
      "សម្រាប់តែ Linux ដែលមាន AppArmor (មិនមែន Docker Desktop លើ macOS/Windows មិនមែន host SELinux)។ ពិនិត្យវាក្យសម្ព័ន្ធដោយ 'sudo apparmor_parser -Q -K FILE' មុនផ្ទុក៖ ទម្រង់តឹងពេកធ្វើឲ្យកម្មវិធីខូច។",
    ),
    input: false,
    opts: [
      tx("name", "myapp", "Profile name (the profile becomes docker-NAME).", "ឈ្មោះទម្រង់ (ទម្រង់ក្លាយជា docker-NAME)។"),
      bo("denyRaw", true, "Deny raw and packet sockets.", "បដិសេធ raw និង packet socket។"),
      bo("denyMount", true, "Deny mount and umount.", "បដិសេធ mount និង umount។"),
      bo("denyPtrace", true, "Deny ptrace.", "បដិសេធ ptrace។"),
      bo("denyProcWrite", true, "Deny writes to /proc and /sys.", "បដិសេធការសរសេរទៅ /proc និង /sys។"),
      ta("readOnlyPaths", "Extra paths to make read-only, one per line (/etc/**).", "ផ្លូវបន្ថែមដែលធ្វើឲ្យបានតែអាន មួយក្នុងមួយបន្ទាត់ (/etc/**)។"),
      IMG,
      O.shell,
    ],
    s: [
      { name: "myapp" },
      { name: "web", denyRaw: true, denyPtrace: false, readOnlyPaths: "/etc/**\n/usr/**", image: "nginx:1.27", shell: "powershell" },
    ],
    rel: ["docker-seccomp-profile-generator", "docker-selinux-configuration-generator", "docker-security-configuration-analyzer"],
    refs: SEC_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const n = dockerName("name", o.str("name", "myapp") ?? "");
      const ro = listOpt(o, "readOnlyPaths").map((p) => {
        if (!/^\/[A-Za-z0-9_./*@{}-]*$/.test(p)) fail("bBadValue", { name: "readOnlyPaths", detail: clip(p, 30) });
        return p;
      });
      const L = [
        "#include <tunables/global>",
        "",
        `profile docker-${n} flags=(attach_disconnected,mediate_deleted) {`,
        "  #include <abstractions/base>",
        "",
        "  network,",
        "  capability,",
        "  file,",
        "  umount,",
      ];
      if (o.bool("denyRaw", true)) L.push("  deny network raw,", "  deny network packet,");
      if (o.bool("denyMount", true)) L.push("  deny mount,");
      if (o.bool("denyPtrace", true)) L.push("  deny ptrace,");
      if (o.bool("denyProcWrite", true))
        L.push("  deny @{PROC}/* w,", "  deny @{PROC}/sys/** w,", "  deny /sys/[^f]*/** wklx,", "  deny /sys/firmware/** rwklx,");
      for (const p of ro) L.push(`  deny ${p} w,`);
      L.push("}");
      const img = image("image", o.str("image", "nginx:1.27") ?? "");
      return out(
        join(
          cmt(`/etc/apparmor.d/docker-${n}`),
          L.join("\n"),
          cmt("Check, load and use (Linux, run as root for the first two):"),
          `apparmor_parser -Q -K /etc/apparmor.d/docker-${n}\napparmor_parser -r -W /etc/apparmor.d/docker-${n}`,
          block(shell, ["docker", "run", "-d"], [["--security-opt", `apparmor=docker-${n}`]], [img]),
          cmt("Verify: docker inspect --format '{{.AppArmorProfile}}' NAME   and   aa-status | grep docker-" + n),
        ),
        "apparmor-profile.txt",
      );
    },
  }),

  "docker-selinux-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ SELinux របស់ Docker",
    ov: [
      "Writes the SELinux settings for Docker on Fedora/RHEL-style hosts: enabling selinux-enabled, :z / :Z volume labels, a custom label type and the chcon/semanage commands.",
      "សរសេរការកំណត់ SELinux សម្រាប់ Docker លើ host ប្រភេទ Fedora/RHEL៖ បើក selinux-enabled ស្លាក volume :z / :Z ប្រភេទស្លាកផ្ទាល់ខ្លួន និងពាក្យបញ្ជា chcon/semanage។",
    ],
    use: [
      "Use it when a bind mount fails with 'permission denied' on a host where SELinux is enforcing.",
      "ប្រើវាពេល bind mount បរាជ័យដោយ 'permission denied' លើ host ដែល SELinux កំពុងបង្ខំ។",
    ],
    lim: GEN(
      "Linux with SELinux only. :Z relabels the host directory for one container (never use it on /home or /etc); label=disable turns separation off and is not generated.",
      "សម្រាប់តែ Linux ដែលមាន SELinux។ :Z ដាក់ស្លាកថត host ឡើងវិញសម្រាប់ container មួយ (កុំប្រើលើ /home ឬ /etc)៖ label=disable បិទការញែក ហើយមិនត្រូវបានបង្កើតទេ។",
    ),
    input: false,
    opts: [
      tx("hostPath", "/srv/data", "Host directory to mount.", "ថត host ដែលត្រូវ mount។"),
      tx("target", "/data", "Container path.", "ផ្លូវក្នុង container។"),
      se("label", ["z", "Z"], "Z", "z shared between containers, Z private to one.", "z ចែករំលែករវាង container Z ឯកជនសម្រាប់មួយ។"),
      IMG,
      O.shell,
    ],
    s: [
      { hostPath: "/srv/data", target: "/data", label: "Z" },
      { hostPath: "/srv/shared", target: "/shared", label: "z", image: "nginx:1.27", shell: "powershell" },
    ],
    rel: ["docker-apparmor-profile-generator", "docker-bind-mount-generator", "docker-security-hardening-checklist-generator"],
    refs: SEC_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const hp = plain("hostPath", o.str("hostPath", "/srv/data") ?? "");
      const tg = plain("target", o.str("target", "/data") ?? "");
      if (!hp.startsWith("/") || /[,:]/.test(hp) || ["/", "/home", "/etc", "/usr", "/var"].includes(hp.replace(/\/+$/, "") || "/"))
        fail("bBadValue", { name: "hostPath", detail: "an absolute, dedicated directory (not /, /home, /etc, /usr, /var)" });
      if (!tg.startsWith("/") || /[,:]/.test(tg)) fail("bBadValue", { name: "target", detail: "absolute container path" });
      const lab = o.choice("label", ["z", "Z"] as const, "Z");
      const img = image("image", o.str("image", "nginx:1.27") ?? "");
      return out(
        join(
          cmt("daemon.json: enable SELinux separation for containers (restart dockerd):"),
          JSON.stringify({ "selinux-enabled": true }, null, 2),
          cmt(`Relabel while mounting (-v ...:${lab}):`),
          block(shell, ["docker", "run", "-d"], [["-v", `${hp}:${tg}:${lab}`]], [img]),
          cmt("Compose Specification (long syntax):"),
          `services:\n  app:\n    image: ${yq(img)}\n    volumes:\n      - type: bind\n        source: ${yq(hp)}\n        target: ${yq(tg)}\n        bind:\n          selinux: ${lab}`,
          cmt(
            "Or label the directory once, persistently:",
            `sudo semanage fcontext -a -t container_file_t '${hp}(/.*)?'`,
            `sudo restorecon -Rv ${hp}`,
            "Read-only check: ls -dZ " + hp + "   and   getenforce",
          ),
        ),
        "selinux.txt",
      );
    },
  }),

  "docker-user-namespace-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ user namespace របស់ Docker",
    ov: [
      "Writes userns-remap for daemon.json, the /etc/subuid and /etc/subgid lines, and the per-container opt-out, with the known incompatibilities.",
      "សរសេរ userns-remap សម្រាប់ daemon.json បន្ទាត់ /etc/subuid និង /etc/subgid និងការចេញពី container នីមួយៗ ជាមួយភាពមិនត្រូវគ្នាដែលស្គាល់។",
    ],
    use: [
      "Use it so that root inside a container maps to an unprivileged id on the host.",
      "ប្រើវាដើម្បីឲ្យ root ក្នុង container ផ្គូផ្គងទៅ id គ្មានសិទ្ធិលើ host។",
    ],
    lim: GEN(
      "Switching userns-remap changes the data directory (images and volumes appear empty until you move them) and is incompatible with --privileged, host networking and some volume drivers. Test on a new host first.",
      "ការប្តូរ userns-remap ផ្លាស់ប្តូរថតទិន្នន័យ (រូបភាព និង volume បង្ហាញទទេរហូតដល់អ្នកផ្លាស់ទីវា) ហើយមិនត្រូវគ្នានឹង --privileged បណ្តាញ host និង volume driver ខ្លះ។ សាកល្បងលើ host ថ្មីមុន។",
    ),
    input: false,
    opts: [
      tx(
        "user",
        "default",
        "'default' (creates dockremap) or an existing user[:group].",
        "'default' (បង្កើត dockremap) ឬអ្នកប្រើដែលមានស្រាប់ user[:group]។",
      ),
      nu("start", 100000, 1000, 4000000000, "First subordinate id.", "id រងដំបូង។"),
      nu("count", 65536, 1000, 4000000000, "How many ids to map.", "ចំនួន id ដែលត្រូវផ្គូផ្គង។"),
    ],
    s: [{ user: "default" }, { user: "dockremap", start: 200000, count: 131072 }],
    rel: ["docker-rootless-configuration-generator", "docker-host-namespace-configuration-analyzer", "docker-rootless-security-checker"],
    refs: ["rootless", ...SEC_REFS],
    run: (o) => {
      const u = plain("user", o.str("user", "default") ?? "");
      if (!/^(default|[a-z_][a-z0-9_-]{0,31}(:[a-z_][a-z0-9_-]{0,31})?)$/.test(u)) fail("bBadValue", { name: "user", detail: clip(u, 30) });
      const name = u === "default" ? "dockremap" : u.split(":")[0];
      const st = o.int("start", 100000, 1000, 4_000_000_000);
      const ct = o.int("count", 65536, 1000, 4_000_000_000);
      return out(
        join(
          cmt("1. daemon.json (back up the old file; restart dockerd; images and volumes of the old setup are not visible afterwards)"),
          JSON.stringify({ "userns-remap": u }, null, 2),
          cmt(
            "2. Subordinate id ranges (add only if no line exists for the user; 'default' creates these automatically):",
            "   /etc/subuid and /etc/subgid:",
          ),
          `${name}:${st}:${ct}`,
          cmt(
            "3. Opt a single container out when it needs host access:",
            "   docker run --userns=host IMAGE",
            "Verify: docker info --format '{{.SecurityOptions}}' (name=userns) and ls -ln /var/lib/docker/" + st + "." + st,
          ),
        ),
        "userns.txt",
      );
    },
  }),

  "docker-tls-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ TLS របស់ Docker",
    ov: [
      "Writes the daemon.json TLS settings for the remote API (tlsverify, CA, certificate, key, tcp host), the systemd drop-in that avoids the -H fd:// conflict, and the client environment variables. File paths only; no key material.",
      "សរសេរការកំណត់ TLS របស់ daemon.json សម្រាប់ API ពីចម្ងាយ (tlsverify, CA, វិញ្ញាបនបត្រ គ្រាប់ចុច host tcp) systemd drop-in ដែលជៀសវាងជម្លោះ -H fd:// និងអថេរបរិស្ថានអតិថិជន។ ផ្លូវឯកសារប៉ុណ្ណោះ គ្មានសម្ភារៈគ្រាប់ចុចទេ។",
    ],
    use: [
      "Use it only if SSH contexts are not an option and you must expose the API: mutual TLS is the minimum.",
      "ប្រើវាតែពេល SSH context មិនមែនជាជម្រើស ហើយអ្នកត្រូវតែបង្ហាញ API៖ mutual TLS ជាអប្បបរមា។",
    ],
    lim: GEN(
      "Whoever holds a client certificate has root on the host: protect the keys and firewall port 2376. Verification is always on; this tool never writes insecure-skip-verify style options.",
      "អ្នកណាមានវិញ្ញាបនបត្រអតិថិជនមាន root លើ host៖ ការពារគ្រាប់ចុច និង firewall ច្រក 2376។ ការផ្ទៀងផ្ទាត់តែងតែបើក៖ ឧបករណ៍នេះមិនសរសេរជម្រើសរំលងការផ្ទៀងផ្ទាត់ទេ។",
    ),
    input: false,
    opts: [
      tx("bind", "10.0.0.5", "Address to listen on (a private IP; not 0.0.0.0).", "អាសយដ្ឋានស្តាប់ (IP ឯកជន មិនមែន 0.0.0.0)។"),
      tx(
        "dir",
        "/etc/docker/certs",
        "Directory holding ca.pem, server-cert.pem, server-key.pem.",
        "ថតដែលមាន ca.pem, server-cert.pem, server-key.pem។",
      ),
      tx("clientDir", "~/.docker", "Client directory holding ca.pem, cert.pem, key.pem.", "ថតអតិថិជនដែលមាន ca.pem, cert.pem, key.pem។"),
      O.shell,
    ],
    s: [{ bind: "10.0.0.5" }, { bind: "192.168.1.10", dir: "/opt/docker/tls", clientDir: "~/certs", shell: "bash" }],
    rel: ["docker-tls-certificate-setup-generator", "docker-context-configuration-generator", "docker-socket-exposure-detector"],
    refs: SEC_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const bind = plain("bind", o.str("bind", "") ?? "");
      if (bind === "0.0.0.0" || bind === "::" || !/^[0-9a-fA-F:.]+$/.test(bind))
        fail("bBadValue", { name: "bind", detail: "a specific private IP address (not 0.0.0.0)" });
      const d = plain("dir", o.str("dir", "/etc/docker/certs") ?? "").replace(/\/+$/, "");
      const c = plain("clientDir", o.str("clientDir", "~/.docker") ?? "").replace(/\/+$/, "");
      if (!d.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(d)) fail("bBadValue", { name: "dir", detail: "absolute path" });
      void tlsFiles;
      return out(
        join(
          cmt("daemon.json (server):"),
          JSON.stringify(
            {
              hosts: ["unix:///var/run/docker.sock", `tcp://${bind}:2376`],
              tls: true,
              tlsverify: true,
              tlscacert: `${d}/ca.pem`,
              tlscert: `${d}/server-cert.pem`,
              tlskey: `${d}/server-key.pem`,
            },
            null,
            2,
          ),
          cmt(
            "systemd drop-in /etc/systemd/system/docker.service.d/override.conf (the stock unit passes -H fd://, which conflicts with 'hosts'):",
          ),
          "[Service]\nExecStart=\nExecStart=/usr/bin/dockerd",
          cmt(
            "Then: sudo systemctl daemon-reload && sudo systemctl restart docker",
            "Firewall port 2376 to known clients only (DOCKER-USER / firewalld).",
          ),
          cmt("Client:"),
          shell === "bash"
            ? `export DOCKER_HOST=tcp://${bind}:2376\nexport DOCKER_TLS_VERIFY=1\nexport DOCKER_CERT_PATH=${c}`
            : `$env:DOCKER_HOST = 'tcp://${bind}:2376'\n$env:DOCKER_TLS_VERIFY = '1'\n$env:DOCKER_CERT_PATH = '${c}'`,
          cmt(
            "Verify: docker version  (the Server section must appear). Prefer: docker context create ... --docker host=tcp://...,ca=...,cert=...,key=...",
          ),
        ),
        "docker-tls.txt",
      );
    },
  }),

  "docker-tls-certificate-setup-generator": mk({
    kh: "កម្មវិធីបង្កើតស្គ្រីបវិញ្ញាបនបត្រ TLS របស់ Docker",
    ov: [
      "Writes an openssl script that creates a private CA, a server certificate with the right subject alternative names and a client certificate for Docker's mutual TLS. The CA key is protected by a passphrase you type when openssl asks; nothing secret is written into the script.",
      "សរសេរស្គ្រីប openssl ដែលបង្កើត CA ឯកជន វិញ្ញាបនបត្រម៉ាស៊ីនបម្រើជាមួយឈ្មោះជំនួសប្រធានបទត្រឹមត្រូវ និងវិញ្ញាបនបត្រអតិថិជនសម្រាប់ mutual TLS របស់ Docker។ គ្រាប់ចុច CA ត្រូវបានការពារដោយ passphrase ដែលអ្នកវាយពេល openssl សួរ គ្មានអ្វីសម្ងាត់ត្រូវបានសរសេរក្នុងស្គ្រីបទេ។",
    ],
    use: [
      "Use it for a lab or an internal engine; for production use your organisation's PKI.",
      "ប្រើវាសម្រាប់មន្ទីរពិសោធន៍ ឬ engine ខាងក្នុង៖ សម្រាប់ production ប្រើ PKI របស់អង្គការអ្នក។",
    ],
    lim: GEN(
      "Needs openssl 1.1.1 or newer on PATH (Linux, macOS, WSL2, Git Bash or openssl.exe). Keep ca-key.pem offline. Certificates expire: note the date and renew them.",
      "ត្រូវការ openssl 1.1.1 ឬថ្មីជាងក្នុង PATH (Linux, macOS, WSL2, Git Bash ឬ openssl.exe)។ រក្សា ca-key.pem ក្រៅបណ្តាញ។ វិញ្ញាបនបត្រផុតកំណត់៖ កត់ត្រាកាលបរិច្ឆេទ ហើយបន្តវា។",
    ),
    input: false,
    opts: [
      tx("host", "docker.example.com", "Server DNS name (certificate CN).", "ឈ្មោះ DNS ម៉ាស៊ីនបម្រើ (CN របស់វិញ្ញាបនបត្រ)។"),
      tx("ips", "10.0.0.5", "Extra IP addresses for the SAN, comma separated.", "អាសយដ្ឋាន IP បន្ថែមសម្រាប់ SAN ផ្តាច់ដោយក្បៀស។"),
      nu("days", 365, 1, 3650, "Certificate validity in days.", "សុពលភាពវិញ្ញាបនបត្រជាថ្ងៃ។"),
      nu("bits", 4096, 2048, 8192, "RSA key size.", "ទំហំគ្រាប់ចុច RSA។"),
      O.shell,
    ],
    s: [
      { host: "docker.example.com", ips: "10.0.0.5" },
      { host: "lab.internal", ips: "192.168.1.10,127.0.0.1", days: 180, bits: 3072, shell: "powershell" },
    ],
    rel: ["docker-tls-configuration-generator", "docker-context-configuration-generator", "docker-registry-authentication-generator"],
    refs: SEC_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const host = plain("host", o.str("host", "") ?? "");
      if (!/^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/.test(host)) fail("bBadValue", { name: "host", detail: clip(host, 40) });
      const ips = listOpt(o, "ips");
      for (const ip of ips) if (!/^[0-9a-fA-F:.]+$/.test(ip)) fail("bBadValue", { name: "ips", detail: clip(ip, 30) });
      const days = String(o.int("days", 365, 1, 3650));
      const bits = String(o.int("bits", 4096, 2048, 8192));
      const san = [`DNS:${host}`, ...ips.map((i) => `IP:${i}`)].join(",");
      const w = (f: string, content: string) =>
        shell === "bash"
          ? `echo ${JSON.stringify(content)} > ${f}`
          : `Set-Content -Path ${f} -Value ${JSON.stringify(content).replace(/^"|"$/g, "'")}`;
      const ssl = (a: string) => `openssl ${a}`;
      return out(
        join(
          head(shell, `Docker TLS certificates for ${host}`, "Linux, macOS, WSL2, Git Bash, Windows with openssl.exe"),
          cmt(
            "Run in an empty, private directory. openssl will ask you for the CA passphrase: choose a strong one and do not put it in this script.",
          ),
          ssl(`genrsa -aes256 -out ca-key.pem ${bits}`),
          ssl(`req -new -x509 -days ${days} -key ca-key.pem -sha256 -out ca.pem -subj "/CN=docker-ca"`),
          cmt("Server certificate"),
          ssl(`genrsa -out server-key.pem ${bits}`),
          ssl(`req -new -sha256 -key server-key.pem -subj "/CN=${host}" -out server.csr`),
          w("server-extfile.cnf", `subjectAltName = ${san}\nextendedKeyUsage = serverAuth`),
          ssl(
            `x509 -req -days ${days} -sha256 -in server.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial -out server-cert.pem -extfile server-extfile.cnf`,
          ),
          cmt("Client certificate"),
          ssl(`genrsa -out key.pem ${bits}`),
          ssl(`req -new -key key.pem -out client.csr -subj "/CN=client"`),
          w("client-extfile.cnf", "extendedKeyUsage = clientAuth"),
          ssl(
            `x509 -req -days ${days} -sha256 -in client.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial -out cert.pem -extfile client-extfile.cnf`,
          ),
          cmt("Clean up and set permissions"),
          shell === "bash"
            ? "rm -v client.csr server.csr server-extfile.cnf client-extfile.cnf\nchmod -v 0400 ca-key.pem key.pem server-key.pem\nchmod -v 0444 ca.pem server-cert.pem cert.pem"
            : 'Remove-Item client.csr, server.csr, server-extfile.cnf, client-extfile.cnf\n# restrict the key files to your user, for example: icacls ca-key.pem /inheritance:r /grant:r "$env:USERNAME:R"',
          cmt(
            "Read-only check: " + ssl("verify -CAfile ca.pem server-cert.pem cert.pem"),
            "Copy ca.pem, server-cert.pem, server-key.pem to the server; ca.pem, cert.pem, key.pem to clients. Never copy ca-key.pem.",
          ),
        ),
        "docker-tls-setup.sh",
      );
    },
  }),

  "docker-registry-authentication-generator": mk({
    kh: "កម្មវិធីបង្កើតការផ្ទៀងផ្ទាត់ registry របស់ Docker",
    ov: [
      "Writes safe docker login forms: --password-stdin from an environment variable, from a file or typed hidden, plus credential helper setup and a CI example. It never writes a password on a command line and never asks for one.",
      "សរសេរទម្រង់ docker login សុវត្ថិភាព៖ --password-stdin ពីអថេរបរិស្ថាន ពីឯកសារ ឬវាយលាក់ ព្រមទាំងការដំឡើង credential helper និងឧទាហរណ៍ CI។ វាមិនសរសេរពាក្យសម្ងាត់លើ command line ហើយមិនសួររកវាទេ។",
    ],
    use: [
      "Use it in scripts and CI where a plain 'docker login -p' would leak the password into the process list and shell history.",
      "ប្រើវាក្នុងស្គ្រីប និង CI ដែល 'docker login -p' ធម្មតានឹងលេចពាក្យសម្ងាត់ទៅក្នុងបញ្ជីដំណើរការ និងប្រវត្តិ shell។",
    ],
    lim: GEN(
      "Only the user name and registry host are written; the secret stays in your variable, file or keychain. Without a credential helper docker stores the login as base64 in config.json.",
      "សរសេរតែឈ្មោះអ្នកប្រើ និង host registry៖ អាថ៌កំបាំងនៅក្នុងអថេរ ឯកសារ ឬ keychain របស់អ្នក។ ដោយគ្មាន credential helper docker រក្សាទុកការចូលជា base64 ក្នុង config.json។",
    ),
    input: false,
    sensitive: true,
    opts: [
      tx("registry", "registry.example.com", "Registry host (empty = Docker Hub).", "host registry (ទទេ = Docker Hub)។"),
      tx("username", "ci-bot", "User name (not a secret).", "ឈ្មោះអ្នកប្រើ (មិនសម្ងាត់)។"),
      se("method", ["env", "file", "prompt"], "env", "Where the secret comes from.", "កន្លែងដែលអាថ៌កំបាំងមក។"),
      tx("envVar", "REGISTRY_TOKEN", "Variable holding the token.", "អថេរដែលមាន token។"),
      tx("secretFile", "~/.registry-token", "File holding the token (mode 600).", "ឯកសារដែលមាន token (mode 600)។"),
      se(
        "helper",
        ["", "osxkeychain", "wincred", "secretservice", "pass"],
        "",
        "Credential helper to set up.",
        "credential helper ដែលត្រូវដំឡើង។",
      ),
      O.shell,
    ],
    s: [
      { registry: "registry.example.com", username: "ci-bot", method: "env" },
      { registry: "ghcr.io", username: "octocat", method: "file", secretFile: "~/.ghcr-token", helper: "secretservice", shell: "bash" },
    ],
    rel: [
      "docker-registry-security-configuration-analyzer",
      "docker-image-signature-command-generator",
      "docker-hardcoded-secret-detector",
    ],
    refs: ["login-reference", ...SEC_REFS],
    run: (o) => {
      const shell = shellOf(o);
      const reg = plain("registry", o.str("registry", "") ?? "");
      if (reg && !/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(reg)) fail("bBadValue", { name: "registry", detail: clip(reg, 40) });
      const user = plain("username", o.str("username", "") ?? "");
      if (!/^[A-Za-z0-9_.@-]{1,100}$/.test(user)) fail("bBadValue", { name: "username", detail: clip(user, 30) });
      const v = plain("envVar", o.str("envVar", "REGISTRY_TOKEN") ?? "");
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(v)) fail("bBadName", { name: "envVar", value: clip(v, 30) });
      const f = plain("secretFile", o.str("secretFile", "") ?? "");
      const m = o.choice("method", ["env", "file", "prompt"] as const, "env");
      const target = reg ? [reg] : [];
      const login =
        m === "env"
          ? shell === "bash"
            ? `printf '%s' "$${v}" | ${line(shell, "docker", "login", ...target, "-u", user, "--password-stdin")}`
            : `$env:${v} | ${line(shell, "docker", "login", ...target, "-u", user, "--password-stdin")}`
          : m === "file"
            ? shell === "bash"
              ? `${line(shell, "docker", "login", ...target, "-u", user, "--password-stdin")} < ${q2(f)}`
              : `Get-Content ${q2(f)} | ${line(shell, "docker", "login", ...target, "-u", user, "--password-stdin")}`
            : line(shell, "docker", "login", ...target, "-u", user);
      const helper = o.str("helper", "") ?? "";
      return out(
        join(
          head(shell, `Registry login ${reg || "(Docker Hub)"}`, "Linux, macOS, Windows"),
          warn("Never use 'docker login -p PASSWORD': it ends up in shell history and the process list."),
          cmt(m === "prompt" ? "Docker asks for the password with hidden input:" : "Secret is piped through stdin:"),
          login,
          helper
            ? cmt(`Credential helper (needs docker-credential-${helper} on PATH): ~/.docker/config.json`)
            : cmt("Better: store logins in an OS keychain with a credential helper (osxkeychain, wincred, secretservice, pass)."),
          helper ? JSON.stringify({ credsStore: helper }, null, 2) : "",
          cmt(
            'CI example (GitHub Actions): echo "${{ secrets.REGISTRY_TOKEN }}" | docker login ' +
              (reg || "") +
              " -u " +
              user +
              " --password-stdin",
            "Log out when done: docker logout " + reg,
          ),
        ),
        "docker-login.sh",
      );
    },
  }),

  "docker-image-signature-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាចុះហត្ថលេខារូបភាព Docker",
    ov: [
      "Writes the command to sign an image by digest with cosign (keyless or key pair), Notation or Docker Content Trust.",
      "សរសេរពាក្យបញ្ជាដើម្បីចុះហត្ថលេខារូបភាពតាម digest ដោយ cosign (គ្មានគ្រាប់ចុច ឬគូគ្រាប់ចុច) Notation ឬ Docker Content Trust។",
    ],
    use: [
      "Use it in a release pipeline so deployers can check who built an image.",
      "ប្រើវាក្នុង pipeline ចេញផ្សាយ ដើម្បីឲ្យអ្នកដាក់ពង្រាយអាចពិនិត្យថានរណាបាន build រូបភាព។",
    ],
    lim: GEN(
      "Sign the digest, not a mutable tag. The private key never goes in the command line: cosign reads it from a file or a KMS and asks for a passphrase.",
      "ចុះហត្ថលេខា digest មិនមែន tag ដែលផ្លាស់ប្តូរបានទេ។ គ្រាប់ចុចឯកជនមិនដាក់លើ command line ទេ៖ cosign អានវាពីឯកសារ ឬ KMS ហើយសួរ passphrase។",
    ),
    input: false,
    opts: [
      IMG,
      se("tool", ["cosign-keyless", "cosign-key", "notation", "docker-trust"], "cosign-keyless", "Signing tool.", "ឧបករណ៍ចុះហត្ថលេខា។"),
      tx("keyFile", "cosign.key", "cosign private key file (cosign-key).", "ឯកសារគ្រាប់ចុចឯកជន cosign (cosign-key)។"),
      tx("notationKey", "mykey", "Notation key name.", "ឈ្មោះគ្រាប់ចុច Notation។"),
      O.shell,
    ],
    s: [
      {
        image: "registry.example.com/team/app@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        tool: "cosign-keyless",
      },
      { image: "registry.example.com/team/app:1.4.2", tool: "cosign-key", keyFile: "cosign.key", shell: "powershell" },
    ],
    rel: [
      "docker-image-signature-verification-command-generator",
      "docker-sbom-generator-command-builder",
      "docker-registry-authentication-generator",
    ],
    refs: SEC_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const img = image("image", o.str("image", "") ?? "");
      const t = o.choice("tool", ["cosign-keyless", "cosign-key", "notation", "docker-trust"] as const, "cosign-keyless");
      const digest = /@sha256:[0-9a-f]{64}$/.test(img);
      const resolve = digest
        ? ""
        : cmt(
            "The image has a tag: resolve the digest first and sign that:",
            line(shell, "docker", "buildx", "imagetools", "inspect", img, "--format", "{{.Manifest.Digest}}"),
          );
      const body =
        t === "cosign-keyless"
          ? line(shell, "cosign", "sign", "--yes", img)
          : t === "cosign-key"
            ? line(shell, "cosign", "sign", "--key", plain("keyFile", o.str("keyFile", "cosign.key") ?? ""), img)
            : t === "notation"
              ? line(shell, "notation", "sign", "--key", dockerName("notationKey", o.str("notationKey", "mykey") ?? ""), img)
              : line(shell, "docker", "trust", "sign", img);
      return out(
        join(
          head(shell, `Sign ${clip(img, 50)}`, "Linux, macOS, Windows"),
          resolve,
          t === "cosign-keyless"
            ? cmt("Keyless signing opens a browser (or uses the CI OIDC token) and records the signature in the public Rekor log.")
            : "",
          body,
          t === "docker-trust"
            ? cmt("docker trust sign needs the repository initialised with 'docker trust key generate' and a delegation.")
            : "",
          cmt("Verify with the verification command generator."),
        ),
        "sign.sh",
      );
    },
  }),

  "docker-image-signature-verification-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាផ្ទៀងផ្ទាត់ហត្ថលេខារូបភាព",
    ov: [
      "Writes the command to verify an image signature: cosign with an identity and issuer (keyless) or a public key, notation verify or docker trust inspect, and DOCKER_CONTENT_TRUST for pulls.",
      "សរសេរពាក្យបញ្ជាដើម្បីផ្ទៀងផ្ទាត់ហត្ថលេខារូបភាព៖ cosign ជាមួយអត្តសញ្ញាណ និងអ្នកចេញ (គ្មានគ្រាប់ចុច) ឬគ្រាប់ចុចសាធារណៈ notation verify ឬ docker trust inspect និង DOCKER_CONTENT_TRUST សម្រាប់ការទាញ។",
    ],
    use: [
      "Use it in the deploy step so unsigned or wrongly signed images are refused.",
      "ប្រើវាក្នុងជំហានដាក់ពង្រាយ ដើម្បីបដិសេធរូបភាពដែលមិនបានចុះហត្ថលេខា ឬចុះខុស។",
    ],
    lim: GEN(
      "A passing check only proves who signed it, not that the image is free of vulnerabilities. Be strict with the identity: a loose regular expression accepts too much.",
      "ការពិនិត្យជាប់បញ្ជាក់តែអ្នកដែលចុះហត្ថលេខា មិនមែនថារូបភាពគ្មានភាពងាយរងគ្រោះទេ។ តឹងរ៉ឹងជាមួយអត្តសញ្ញាណ៖ កន្សោមទូទៅរលុងទទួលយកច្រើនពេក។",
    ),
    input: false,
    opts: [
      IMG,
      se("tool", ["cosign-keyless", "cosign-key", "notation", "docker-trust"], "cosign-keyless", "Verification tool.", "ឧបករណ៍ផ្ទៀងផ្ទាត់។"),
      tx(
        "identity",
        "https://github.com/myorg/myrepo/.github/workflows/release.yml@refs/tags/v1.4.2",
        "Expected signer identity (keyless).",
        "អត្តសញ្ញាណអ្នកចុះហត្ថលេខាដែលរំពឹង (គ្មានគ្រាប់ចុច)។",
      ),
      tx("issuer", "https://token.actions.githubusercontent.com", "OIDC issuer (keyless).", "អ្នកចេញ OIDC (គ្មានគ្រាប់ចុច)។"),
      tx("pubKey", "cosign.pub", "Public key file (cosign-key).", "ឯកសារគ្រាប់ចុចសាធារណៈ (cosign-key)។"),
      tx("trustPolicy", "", "Notation trust policy name (informational).", "ឈ្មោះគោលនយោបាយទុកចិត្ត Notation (ព័ត៌មាន)។"),
      O.shell,
    ],
    s: [
      {
        image: "registry.example.com/team/app@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        tool: "cosign-keyless",
      },
      { image: "registry.example.com/team/app:1.4.2", tool: "docker-trust", shell: "powershell" },
    ],
    rel: [
      "docker-image-signature-command-generator",
      "docker-sbom-generator-command-builder",
      "docker-vulnerability-scan-command-generator",
    ],
    refs: SEC_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const img = image("image", o.str("image", "") ?? "");
      const t = o.choice("tool", ["cosign-keyless", "cosign-key", "notation", "docker-trust"] as const, "cosign-keyless");
      let body: string;
      if (t === "cosign-keyless") {
        const id = plain("identity", o.str("identity", "") ?? "");
        const iss = plain("issuer", o.str("issuer", "") ?? "");
        if (!id || !iss) fail("bBadValue", { name: "identity", detail: "identity and issuer are required for keyless verification" });
        body = line(shell, "cosign", "verify", "--certificate-identity", id, "--certificate-oidc-issuer", iss, img);
      } else if (t === "cosign-key")
        body = line(shell, "cosign", "verify", "--key", plain("pubKey", o.str("pubKey", "cosign.pub") ?? ""), img);
      else if (t === "notation") body = line(shell, "notation", "verify", img);
      else body = line(shell, "docker", "trust", "inspect", "--pretty", img);
      return out(
        join(
          head(shell, `Verify ${clip(img, 50)}`, "Linux, macOS, Windows"),
          body,
          cmt("Enforce content trust for pulls in this shell:"),
          shell === "bash" ? "export DOCKER_CONTENT_TRUST=1" : "$env:DOCKER_CONTENT_TRUST = '1'",
          cmt("Exit status 0 means the signature matched; use it as a deploy gate (set -e)."),
        ),
        "verify.sh",
      );
    },
  }),

  "docker-sbom-generator-command-builder": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាបង្កើត SBOM របស់ Docker",
    ov: [
      "Writes the command that produces an SBOM for an image: syft, trivy, docker scout sbom, or docker buildx build with an SBOM attestation, in SPDX or CycloneDX.",
      "សរសេរពាក្យបញ្ជាដែលបង្កើត SBOM សម្រាប់រូបភាព៖ syft, trivy, docker scout sbom ឬ docker buildx build ជាមួយ attestation SBOM ជា SPDX ឬ CycloneDX។",
    ],
    use: ["Use it to attach an inventory of packages to every release.", "ប្រើវាដើម្បីភ្ជាប់បញ្ជីកញ្ចប់ទៅគ្រប់ការចេញផ្សាយ។"],
    lim: GEN(
      "The SBOM lists what the generator can detect; the old 'docker sbom' plugin is deprecated in favour of docker scout sbom or syft.",
      "SBOM រាយអ្វីដែលអ្នកបង្កើតអាចរកឃើញ៖ ផ្លាកចាស់ 'docker sbom' ត្រូវបានលែងគាំទ្រ ដើម្បីប្រើ docker scout sbom ឬ syft។",
    ),
    input: false,
    opts: [
      IMG,
      se("tool", ["syft", "trivy", "docker-scout", "buildx"], "syft", "SBOM tool.", "ឧបករណ៍ SBOM។"),
      se("format", ["spdx-json", "cyclonedx-json"], "spdx-json", "SBOM format.", "ទម្រង់ SBOM។"),
      tx("output", "sbom.json", "Output file.", "ឯកសារលទ្ធផល។"),
      O.shell,
    ],
    s: [
      { image: "myorg/app:1.4.2", tool: "syft", format: "spdx-json", output: "sbom.json" },
      { image: "myorg/app:1.4.2", tool: "buildx", format: "spdx-json", shell: "powershell" },
    ],
    rel: ["docker-sbom-viewer", "docker-vulnerability-scan-command-generator", "docker-image-signature-command-generator"],
    refs: ["docker-scout", ...SEC_REFS],
    run: (o) => {
      const shell = shellOf(o);
      const img = image("image", o.str("image", "") ?? "");
      const t = o.choice("tool", ["syft", "trivy", "docker-scout", "buildx"] as const, "syft");
      const fmt = o.choice("format", ["spdx-json", "cyclonedx-json"] as const, "spdx-json");
      const outFile = plain("output", o.str("output", "sbom.json") ?? "");
      if (!/^[A-Za-z0-9_./-]+$/.test(outFile) || outFile.startsWith("-")) fail("bBadValue", { name: "output", detail: clip(outFile, 30) });
      const body =
        t === "syft"
          ? `${line(shell, "syft", img, "-o", fmt)} > ${outFile}`
          : t === "trivy"
            ? line(shell, "trivy", "image", "--format", fmt === "spdx-json" ? "spdx-json" : "cyclonedx", "--output", outFile, img)
            : t === "docker-scout"
              ? line(shell, "docker", "scout", "sbom", "--format", fmt === "spdx-json" ? "spdx" : "json", "--output", outFile, img)
              : block(shell, ["docker", "buildx", "build"], [["--sbom=true"], ["--provenance=mode=max"], ["--push"], ["-t", img]], ["."]);
      return out(
        join(
          head(shell, `SBOM for ${img}`, "Linux, macOS, Windows"),
          body,
          t === "buildx"
            ? cmt(
                "The SBOM is stored as an attestation next to the image in the registry; read it with: docker buildx imagetools inspect " +
                  img +
                  " --format '{{ json .SBOM }}'",
                "Attestations need a registry or the containerd image store; --push publishes the image.",
              )
            : cmt("Inspect the result with the SBOM viewer tool."),
        ),
        "sbom.sh",
      );
    },
  }),

  "docker-vulnerability-scan-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្កេនភាពងាយរងគ្រោះរបស់ Docker",
    ov: [
      "Writes equivalent scan commands for Trivy, Grype and Docker Scout with the same severity threshold, fixable-only filter and exit code, so you can compare scanners.",
      "សរសេរពាក្យបញ្ជាស្កេនស្មើគ្នាសម្រាប់ Trivy, Grype និង Docker Scout ជាមួយកម្រិតធ្ងន់ធ្ងរ តម្រងតែអាចជួសជុលបាន និងកូដចេញដូចគ្នា ដើម្បីឲ្យអ្នកប្រៀបធៀប scanner។",
    ],
    use: [
      "Use it to add a gate to CI: the command fails the build when serious findings exist.",
      "ប្រើវាដើម្បីបន្ថែមច្រកទ្វារក្នុង CI៖ ពាក្យបញ្ជាធ្វើឲ្យ build បរាជ័យពេលមានលទ្ធផលធ្ងន់ធ្ងរ។",
    ],
    lim: GEN(
      "Flags differ between scanner versions: check --help of the version you install. Different scanners use different databases and report different numbers for the same image.",
      "ទង់ខុសគ្នារវាងកំណែ scanner៖ ពិនិត្យ --help នៃកំណែដែលអ្នកដំឡើង។ scanner ផ្សេងគ្នាប្រើមូលដ្ឋានទិន្នន័យផ្សេងគ្នា ហើយរាយការណ៍លេខខុសគ្នាសម្រាប់រូបភាពដូចគ្នា។",
    ),
    input: false,
    opts: [
      IMG,
      se("minSeverity", ["LOW", "MEDIUM", "HIGH", "CRITICAL"], "HIGH", "Fail on this severity and above.", "បរាជ័យលើកម្រិតនេះ និងខ្ពស់ជាង។"),
      bo("onlyFixed", true, "Ignore vulnerabilities that have no fix yet.", "មិនអើពើភាពងាយរងគ្រោះដែលមិនទាន់មានដំណោះស្រាយ។"),
      O.shell,
    ],
    s: [
      { image: "myorg/app:1.4.2", minSeverity: "HIGH", onlyFixed: true },
      { image: "nginx:1.27", minSeverity: "CRITICAL", onlyFixed: false, shell: "powershell" },
    ],
    rel: ["trivy-scan-command-generator", "grype-scan-command-generator", "docker-scout-command-generator"],
    refs: ["docker-scout", ...SEC_REFS],
    run: (o) => {
      const shell = shellOf(o);
      const img = image("image", o.str("image", "") ?? "");
      const sev = o.choice("minSeverity", ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const, "HIGH");
      const fixed = o.bool("onlyFixed", true);
      const upto = ["LOW", "MEDIUM", "HIGH", "CRITICAL"].slice(["LOW", "MEDIUM", "HIGH", "CRITICAL"].indexOf(sev));
      return out(
        join(
          head(shell, `Vulnerability scan ${img}`, "Linux, macOS, Windows"),
          cmt("Trivy:"),
          line(shell, "trivy", "image", "--severity", upto.join(","), ...(fixed ? ["--ignore-unfixed"] : []), "--exit-code", "1", img),
          cmt("Grype (fails at or above the threshold):"),
          line(shell, "grype", img, "--fail-on", sev.toLowerCase(), ...(fixed ? ["--only-fixed"] : [])),
          cmt("Docker Scout:"),
          line(
            shell,
            "docker",
            "scout",
            "cves",
            "--only-severity",
            upto.map((s) => s.toLowerCase()).join(","),
            ...(fixed ? ["--only-fixed"] : []),
            "--exit-code",
            img,
          ),
        ),
        "scan.sh",
      );
    },
  }),

  "trivy-scan-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្កេន Trivy",
    ov: [
      "Writes a Trivy command for an image, a file-system folder or a config folder with severity, scanners (vulnerabilities, secrets, misconfigurations), format, exit code, cache and offline options.",
      "សរសេរពាក្យបញ្ជា Trivy សម្រាប់រូបភាព ថត file-system ឬថត config ជាមួយកម្រិតធ្ងន់ធ្ងរ scanner (ភាពងាយរងគ្រោះ អាថ៌កំបាំង ការកំណត់ខុស) ទម្រង់ កូដចេញ cache និងជម្រើសក្រៅបណ្តាញ។",
    ],
    use: ["Use it to build the exact Trivy line for your pipeline.", "ប្រើវាដើម្បីបង្កើតបន្ទាត់ Trivy ពិតប្រាកដសម្រាប់ pipeline របស់អ្នក។"],
    lim: GEN(
      "Needs Trivy installed; the first run downloads its vulnerability database unless you use --skip-db-update with a prepared cache.",
      "ត្រូវការ Trivy ដែលបានដំឡើង៖ ការដំណើរការដំបូងទាញយកមូលដ្ឋានទិន្នន័យភាពងាយរងគ្រោះរបស់វា លុះត្រាតែប្រើ --skip-db-update ជាមួយ cache ដែលរៀបចំ។",
    ),
    input: false,
    opts: [
      tx("target", "myorg/app:1.4.2", "Image, folder or config path.", "រូបភាព ថត ឬផ្លូវ config។"),
      se("mode", ["image", "fs", "config"], "image", "What to scan.", "អ្វីដែលត្រូវស្កេន។"),
      se(
        "severity",
        ["LOW,MEDIUM,HIGH,CRITICAL", "MEDIUM,HIGH,CRITICAL", "HIGH,CRITICAL", "CRITICAL"],
        "HIGH,CRITICAL",
        "Severities to report.",
        "កម្រិតធ្ងន់ធ្ងរដែលត្រូវរាយការណ៍។",
      ),
      se("scanners", ["vuln", "vuln,secret", "vuln,secret,misconfig"], "vuln", "Scanners to run.", "scanner ដែលត្រូវដំណើរការ។"),
      se("format", ["table", "json", "sarif", "cyclonedx", "spdx-json"], "table", "Output format.", "ទម្រង់លទ្ធផល។"),
      bo("ignoreUnfixed", true, "Ignore vulnerabilities without a fix.", "មិនអើពើភាពងាយរងគ្រោះដែលគ្មានដំណោះស្រាយ។"),
      bo("failBuild", true, "Exit with code 1 when something is found.", "ចេញដោយកូដ 1 ពេលរកឃើញអ្វីមួយ។"),
      bo("offline", false, "Skip the database update (needs a cached DB).", "រំលងការធ្វើបច្ចុប្បន្នភាពមូលដ្ឋានទិន្នន័យ (ត្រូវការ DB ក្នុង cache)។"),
      O.shell,
    ],
    s: [
      { target: "myorg/app:1.4.2", mode: "image" },
      {
        target: ".",
        mode: "fs",
        severity: "CRITICAL",
        scanners: "vuln,secret,misconfig",
        format: "sarif",
        failBuild: false,
        offline: true,
        shell: "powershell",
      },
    ],
    rel: ["trivy-report-analyzer", "docker-vulnerability-scan-command-generator", "grype-scan-command-generator"],
    refs: ["docker-scout", ...SEC_REFS],
    run: (o) => {
      const shell = shellOf(o);
      const t = plain("target", o.str("target", "") ?? "");
      if (!t || t.startsWith("-") || /[\s]/.test(t)) fail("bBadValue", { name: "target", detail: clip(t, 40) });
      const mode = o.choice("mode", ["image", "fs", "config"] as const, "image");
      const scanners = o.str("scanners", "vuln") ?? "vuln";
      return out(
        join(
          head(shell, `Trivy ${mode} scan`, "Linux, macOS, Windows"),
          block(
            shell,
            ["trivy", mode],
            [
              mode !== "config" && ["--scanners", scanners],
              mode !== "config" && ["--severity", o.str("severity", "HIGH,CRITICAL") ?? ""],
              mode !== "config" && o.bool("ignoreUnfixed", true) && ["--ignore-unfixed"],
              ["--format", o.str("format", "table") ?? "table"],
              o.bool("failBuild", true) && ["--exit-code", "1"],
              o.bool("offline", false) && ["--skip-db-update"],
              o.str("format", "table") !== "table" && [
                "--output",
                `trivy-report.${o.str("format", "table") === "sarif" ? "sarif" : "json"}`,
              ],
            ],
            [t],
          ),
          cmt("Trivy keeps its database in ~/.cache/trivy (--cache-dir to change). Read the JSON with the Trivy report analyzer."),
        ),
        "trivy.sh",
      );
    },
  }),

  "grype-scan-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជាស្កេន Grype",
    ov: [
      "Writes a Grype command for an image, directory or SBOM with output format, fail-on threshold and fixed-only filter.",
      "សរសេរពាក្យបញ្ជា Grype សម្រាប់រូបភាព ថត ឬ SBOM ជាមួយទម្រង់លទ្ធផល កម្រិត fail-on និងតម្រងតែដែលមានដំណោះស្រាយ។",
    ],
    use: ["Use it to scan an image or an SBOM produced by Syft.", "ប្រើវាដើម្បីស្កេនរូបភាព ឬ SBOM ដែលបង្កើតដោយ Syft។"],
    lim: GEN(
      "Needs Grype installed; it updates its database on first use unless GRYPE_DB_AUTO_UPDATE=false.",
      "ត្រូវការ Grype ដែលបានដំឡើង៖ វាធ្វើបច្ចុប្បន្នភាពមូលដ្ឋានទិន្នន័យពេលប្រើដំបូង លុះត្រាតែ GRYPE_DB_AUTO_UPDATE=false។",
    ),
    input: false,
    opts: [
      tx("target", "myorg/app:1.4.2", "Image, dir:PATH or sbom:FILE.", "រូបភាព dir:PATH ឬ sbom:FILE។"),
      se("format", ["table", "json", "sarif", "cyclonedx-json"], "table", "Output format.", "ទម្រង់លទ្ធផល។"),
      se(
        "failOn",
        ["", "low", "medium", "high", "critical"],
        "high",
        "Fail at or above this severity (empty = never).",
        "បរាជ័យលើកម្រិតនេះ ឬខ្ពស់ជាង (ទទេ = មិនដែល)។",
      ),
      bo("onlyFixed", true, "Show only vulnerabilities with a fix.", "បង្ហាញតែភាពងាយរងគ្រោះដែលមានដំណោះស្រាយ។"),
      O.shell,
    ],
    s: [
      { target: "myorg/app:1.4.2" },
      { target: "sbom:sbom.json", format: "json", failOn: "critical", onlyFixed: false, shell: "powershell" },
    ],
    rel: ["grype-report-analyzer", "docker-vulnerability-scan-command-generator", "trivy-scan-command-generator"],
    refs: ["docker-scout", ...SEC_REFS],
    run: (o) => {
      const shell = shellOf(o);
      const t = plain("target", o.str("target", "") ?? "");
      if (!t || t.startsWith("-") || /\s/.test(t)) fail("bBadValue", { name: "target", detail: clip(t, 40) });
      const fo = o.str("failOn", "") ?? "";
      const f = o.str("format", "table") ?? "table";
      return out(
        join(
          head(shell, "Grype scan", "Linux, macOS, Windows"),
          block(
            shell,
            ["grype", t],
            [
              ["-o", f],
              fo && ["--fail-on", fo],
              o.bool("onlyFixed", true) && ["--only-fixed"],
              f !== "table" && ["--file", `grype-report.${f === "sarif" ? "sarif" : "json"}`],
            ],
          ),
          cmt("Read the JSON report with the Grype report analyzer (use -o json)."),
        ),
        "grype.sh",
      );
    },
  }),

  "docker-scout-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Docker Scout",
    ov: [
      "Writes docker scout commands: quickview, cves, recommendations, compare and sbom, with severity filters, fixed-only, SARIF output and exit code.",
      "សរសេរពាក្យបញ្ជា docker scout៖ quickview, cves, recommendations, compare និង sbom ជាមួយតម្រងកម្រិតធ្ងន់ធ្ងរ តែដែលមានដំណោះស្រាយ លទ្ធផល SARIF និងកូដចេញ។",
    ],
    use: [
      "Use it to analyse an image with the scanner built into Docker Desktop and the CLI.",
      "ប្រើវាដើម្បីវិភាគរូបភាពជាមួយ scanner ដែលភ្ជាប់ក្នុង Docker Desktop និង CLI។",
    ],
    lim: GEN(
      "Docker Scout needs a Docker login and, for some features, a subscription. Verify the sub-commands with 'docker scout --help' for your version.",
      "Docker Scout ត្រូវការការចូល Docker ហើយសម្រាប់មុខងារខ្លះត្រូវការការជាវ។ ផ្ទៀងផ្ទាត់ពាក្យបញ្ជារងដោយ 'docker scout --help' សម្រាប់កំណែរបស់អ្នក។",
    ),
    input: false,
    opts: [
      IMG,
      se("action", ["quickview", "cves", "recommendations", "compare", "sbom"], "cves", "Sub-command.", "ពាក្យបញ្ជារង។"),
      tx("compareTo", "myorg/app:1.4.1", "Image to compare with (compare only).", "រូបភាពដែលត្រូវប្រៀបធៀប (compare ប៉ុណ្ណោះ)។"),
      tx("severity", "critical,high", "Severities (comma separated).", "កម្រិតធ្ងន់ធ្ងរ (ផ្តាច់ដោយក្បៀស)។"),
      bo("onlyFixed", true, "Only vulnerabilities with a fix.", "តែភាពងាយរងគ្រោះដែលមានដំណោះស្រាយ។"),
      bo("sarif", false, "Write a SARIF file.", "សរសេរឯកសារ SARIF។"),
      O.shell,
    ],
    s: [
      { image: "myorg/app:1.4.2", action: "cves" },
      { image: "myorg/app:1.4.2", action: "compare", compareTo: "myorg/app:1.4.1", shell: "powershell" },
    ],
    rel: ["docker-scout-report-analyzer", "docker-vulnerability-scan-command-generator", "docker-sbom-generator-command-builder"],
    refs: ["docker-scout", ...SEC_REFS],
    run: (o) => {
      const shell = shellOf(o);
      const img = image("image", o.str("image", "") ?? "");
      const a = o.choice("action", ["quickview", "cves", "recommendations", "compare", "sbom"] as const, "cves");
      const sev = listOpt(o, "severity").map((s) => s.toLowerCase());
      for (const s of sev)
        if (!["critical", "high", "medium", "low", "unspecified"].includes(s)) fail("bBadValue", { name: "severity", detail: clip(s, 20) });
      let body: string;
      if (a === "cves")
        body = block(
          shell,
          ["docker", "scout", "cves"],
          [
            sev.length > 0 && ["--only-severity", sev.join(",")],
            o.bool("onlyFixed", true) && ["--only-fixed"],
            o.bool("sarif", false) ? ["--format", "sarif", "--output", "scout.sarif"] : [],
            ["--exit-code"],
          ],
          [img],
        );
      else if (a === "compare")
        body = block(
          shell,
          ["docker", "scout", "compare"],
          [["--to", image("compareTo", o.str("compareTo", "") ?? "")], sev.length > 0 && ["--only-severity", sev.join(",")]],
          [img],
        );
      else body = line(shell, "docker", "scout", a, img);
      return out(
        join(
          head(shell, `Docker Scout ${a}`, "Linux, macOS, Windows"),
          cmt("Requires: docker login (Docker Hub account)."),
          body,
          a === "cves" && o.bool("sarif", false) ? cmt("Read scout.sarif with the Docker Scout report analyzer.") : "",
        ),
        "scout.sh",
      );
    },
  }),
};

function q2(p: string): string {
  return p.startsWith("~/") ? `"$HOME/${p.slice(2)}"`.replace(/^"\$HOME/, '"$HOME') : JSON.stringify(p);
}
