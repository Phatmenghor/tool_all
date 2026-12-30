// Java must never run on a Windows computer (see CLAUDE.md): tests there start without it on PATH.
import path from "node:path";

export function hideJavaOnWindows(env: NodeJS.ProcessEnv = process.env, platform = process.platform): void {
  if (platform !== "win32") return;
  const java = /[\\/][^\\/]*(java|jdk|jre|corretto|temurin|zulu|adoptium)/i;
  for (const key of Object.keys(env)) {
    if (/^(java_home|jdk_home)$/i.test(key)) delete env[key];
    else if (/^path$/i.test(key))
      env[key] = (env[key] ?? "")
        .split(path.win32.delimiter)
        .filter((dir) => !java.test(dir))
        .join(path.win32.delimiter);
  }
}
