import type { TerminalShellOption } from "@t3tools/contracts/terminal";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { SpawnExecutableResolution } from "@t3tools/shared/shell";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";

const IGNORED_POSIX_SHELL_BASENAMES = new Set([
  "nologin",
  "false",
  "true",
  "git-shell",
  "sftp-server",
  "rbash",
  "screen",
  "tmux",
]);

const POSIX_SHELL_PRIORITY = new Map<string, number>([
  ["zsh", 0],
  ["bash", 1],
  ["fish", 2],
  ["nu", 3],
  ["pwsh", 4],
  ["ksh", 5],
  ["tcsh", 6],
  ["csh", 7],
  ["dash", 8],
  ["sh", 9],
]);

const POSIX_COMMON_SHELL_PATHS: ReadonlyArray<string> = [
  "/bin/zsh",
  "/usr/bin/zsh",
  "/opt/homebrew/bin/zsh",
  "/usr/local/bin/zsh",
  "/bin/bash",
  "/usr/bin/bash",
  "/opt/homebrew/bin/bash",
  "/usr/local/bin/bash",
  "/usr/bin/fish",
  "/opt/homebrew/bin/fish",
  "/usr/local/bin/fish",
  "/usr/bin/nu",
  "/opt/homebrew/bin/nu",
  "/usr/local/bin/nu",
  "/usr/bin/pwsh",
  "/opt/homebrew/bin/pwsh",
  "/usr/local/bin/pwsh",
  "/bin/dash",
  "/usr/bin/dash",
  "/bin/sh",
];

function shellBasename(shellPath: string, platform: NodeJS.Platform): string {
  const segments = shellPath
    .split(platform === "win32" ? /[\\/]+/ : /\/+/)
    .filter((part) => part.length > 0);
  return segments.at(-1) ?? shellPath;
}

function friendlyShellName(shellPath: string, platform: NodeJS.Platform): string {
  const base = shellBasename(shellPath, platform);
  const lower = base.toLowerCase();
  if (platform === "win32") {
    if (lower === "pwsh.exe" || lower === "pwsh") return "PowerShell";
    if (lower === "powershell.exe" || lower === "powershell") return "Windows PowerShell";
    if (lower === "cmd.exe" || lower === "cmd") return "Command Prompt";
    if (lower === "bash.exe" || lower === "bash") {
      return shellPath.toLowerCase().includes("\\git\\") ? "Git Bash" : "Bash";
    }
    if (lower === "wsl.exe" || lower === "wsl") return "WSL";
    if (lower === "nu.exe" || lower === "nu") return "Nushell";
    return base.replace(/\.exe$/i, "");
  }
  if (lower === "nu") return "Nushell";
  if (lower === "pwsh") return "PowerShell";
  return base;
}

export function parseEtcShells(content: string): ReadonlyArray<string> {
  const result: string[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || !line.startsWith("/")) continue;
    result.push(line);
  }
  return result;
}

const isExecutableFile = Effect.fn("terminal.isExecutableFile")(function* (
  filePath: string,
  platform: NodeJS.Platform,
) {
  const fs = yield* FileSystem.FileSystem;
  const info = yield* fs.stat(filePath).pipe(Effect.option);
  if (Option.isNone(info) || info.value.type !== "File") return false;
  return platform === "win32" || (info.value.mode & 0o111) !== 0;
});

const resolveRealPathOrSelf = (filePath: string) =>
  Effect.flatMap(FileSystem.FileSystem, (fs) =>
    fs.realPath(filePath).pipe(Effect.orElseSucceed(() => filePath)),
  );

function joinWindowsPath(...parts: ReadonlyArray<string>): string {
  return parts
    .map((part, index) =>
      index === 0 ? part.replace(/[\\/]+$/g, "") : part.replace(/^[\\/]+|[\\/]+$/g, ""),
    )
    .filter((part) => part.length > 0)
    .join("\\");
}

export const discoverAvailableTerminalShells = Effect.fn(
  "terminal.discoverAvailableTerminalShells",
)(function* () {
  const platform = yield* HostProcess.Platform;
  const env = yield* HostProcess.Environment;

  if (platform === "win32") {
    const resolveExecutable = yield* SpawnExecutableResolution;
    const systemRoot = env.SystemRoot?.trim() || env.windir?.trim() || "C:\\Windows";
    const programFiles = env.ProgramFiles?.trim() || "C:\\Program Files";
    const programFilesX86 = env["ProgramFiles(x86)"]?.trim() || "C:\\Program Files (x86)";
    const rawCandidates: ReadonlyArray<string> = [
      "pwsh.exe",
      joinWindowsPath(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
      "powershell.exe",
      env.ComSpec?.trim() || "",
      joinWindowsPath(systemRoot, "System32", "cmd.exe"),
      "cmd.exe",
      joinWindowsPath(programFiles, "Git", "bin", "bash.exe"),
      joinWindowsPath(programFilesX86, "Git", "bin", "bash.exe"),
      "bash.exe",
      "nu.exe",
      "wsl.exe",
    ].filter((candidate) => candidate.length > 0);

    const seen = new Set<string>();
    const shells: Array<TerminalShellOption> = [];
    for (const candidate of rawCandidates) {
      let resolved: string | undefined;
      if (/[\\/]/.test(candidate)) {
        resolved = (yield* isExecutableFile(candidate, platform)) ? candidate : undefined;
      } else {
        resolved = yield* Effect.promise(() =>
          Promise.resolve(resolveExecutable(candidate, platform, env)).catch(() => undefined),
        );
      }
      if (!resolved) continue;
      const dedupKey = resolved.toLowerCase();
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      shells.push({
        id: resolved,
        name: friendlyShellName(resolved, platform),
        path: resolved,
        ...(shells.length === 0 ? { isSystemDefault: true } : {}),
      });
    }
    return shells;
  }

  const fs = yield* FileSystem.FileSystem;
  const etcShellsRaw = yield* fs.readFileString("/etc/shells").pipe(Effect.orElseSucceed(() => ""));
  const systemShell = env.SHELL?.trim() || undefined;
  const systemShellRealPath = systemShell ? yield* resolveRealPathOrSelf(systemShell) : undefined;
  const systemShellBase = systemShell ? shellBasename(systemShell, platform).toLowerCase() : null;

  const candidatePaths: string[] = [];
  if (systemShell?.startsWith("/")) candidatePaths.push(systemShell);
  for (const entry of parseEtcShells(etcShellsRaw)) {
    candidatePaths.push(entry);
  }
  for (const entry of POSIX_COMMON_SHELL_PATHS) {
    candidatePaths.push(entry);
  }

  const byKey = new Map<string, TerminalShellOption>();
  for (const candidate of candidatePaths) {
    const base = shellBasename(candidate, platform).toLowerCase();
    if (IGNORED_POSIX_SHELL_BASENAMES.has(base)) continue;
    if (!(yield* isExecutableFile(candidate, platform))) continue;
    const realPath = yield* resolveRealPathOrSelf(candidate);
    const dedupKey = `${base}:${realPath}`;
    if (byKey.has(dedupKey)) continue;
    const isSystemDefault =
      systemShell !== undefined &&
      (candidate === systemShell || (realPath === systemShellRealPath && base === systemShellBase));
    byKey.set(dedupKey, {
      id: candidate,
      name: friendlyShellName(candidate, platform),
      path: candidate,
      ...(isSystemDefault ? { isSystemDefault: true } : {}),
    });
  }

  const shells = [...byKey.values()].sort((left, right) => {
    if (left.isSystemDefault !== right.isSystemDefault) {
      return left.isSystemDefault ? -1 : 1;
    }
    const leftBase = shellBasename(left.path, platform).toLowerCase();
    const rightBase = shellBasename(right.path, platform).toLowerCase();
    const leftRank = POSIX_SHELL_PRIORITY.get(leftBase) ?? Number.MAX_SAFE_INTEGER;
    const rightRank = POSIX_SHELL_PRIORITY.get(rightBase) ?? Number.MAX_SAFE_INTEGER;
    if (leftRank !== rightRank) return leftRank - rightRank;
    return left.name.localeCompare(right.name) || left.path.localeCompare(right.path);
  });

  if (shells.length > 0 && !shells.some((shell) => shell.isSystemDefault)) {
    const [first, ...rest] = shells;
    return [{ ...first!, isSystemDefault: true }, ...rest];
  }

  return shells;
});
