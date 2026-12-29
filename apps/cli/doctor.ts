import { access, constants, readFile, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";
import { repositoryRunner } from "../../packages/stellar-adapter/index.ts";

const windows = process.platform === "win32";
const checkout = new URL(import.meta.url.endsWith(".js") ? "../../../" : "../../", import.meta.url);

// Doctor must also work without git on PATH. Only disclose a full commit ID.
async function checkoutCommit() {
  try {
    const head = (await readFile(new URL(".git/HEAD", checkout), "utf8")).trim();
    if (/^[a-f0-9]{40}$/.test(head)) return head;
    const ref = /^ref: (refs\/heads\/[\w./-]+)$/.exec(head)?.[1];
    if (ref && !ref.includes("..")) {
      const hash = (await readFile(new URL(`.git/${ref}`, checkout), "utf8")).trim();
      if (/^[a-f0-9]{40}$/.test(hash)) return hash;
    }
  } catch {
    // A source archive or linked worktree may have no loose local branch ref.
  }
  return null;
}

async function executable(path: string) {
  try {
    if (!(await stat(path)).isFile()) return false;
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// Check file metadata only. Ignore relative PATH entries, including the caller's ".".
async function onPath(name: string) {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (isAbsolute(dir) && (await executable(join(dir, name)))) return true;
  }
  return false;
}

export async function diagnose(installedCommit: string | undefined, runner: string | undefined) {
  const commit = installedCommit ?? (await checkoutCommit());
  const [major, minor] = process.versions.node.split(".").map(Number);
  const supported = major === 24 && Number(minor) >= 12;
  const testnetWrites = process.env.CI || process.env.GITHUB_ACTIONS ? "disabled" : "opt-in only";
  let path = runner;
  if (runner === undefined && installedCommit === undefined) {
    const adapter = import.meta.url.endsWith(".js") ? "index.js" : "index.ts";
    path = repositoryRunner(
      new URL(`../../packages/stellar-adapter/${adapter}`, import.meta.url).href,
    );
  }
  const tools = windows ? null : { cargo: await onPath("cargo"), rustc: await onPath("rustc") };
  const runnerHint = windows
    ? "Build in WSL Ubuntu-24.04. Use --runner wsl:/mnt/c/path/to/permit-lab/runners/soroban-local/target/debug/permitlab-local."
    : "Build with Cargo and pass --runner /absolute/path/to/permitlab-local.";
  let runnerStatus = "missing";
  if (path !== undefined) {
    if (/[\p{Cc}]/u.test(path)) throw new Error("Invalid runner path.");
    if (path.startsWith("wsl:/")) {
      if (!windows)
        throw new Error("WSL runner paths require Windows. Use a native absolute path.");
      const system = process.env.SystemRoot;
      if (
        !system ||
        !/^[a-z]:[\\/]/i.test(system) ||
        !(await executable(join(system, "System32", "wsl.exe")))
      )
        throw new Error("WSL launcher unavailable. Install WSL with Ubuntu-24.04.");
      // Never start a distribution or execute user-supplied code as a diagnostic.
      const mounted = /^wsl:\/mnt\/([a-z])\/(.+)$/i.exec(path);
      runnerStatus = mounted
        ? (await executable(`${mounted[1]}:/${mounted[2]}`))
          ? "present"
          : "missing"
        : "unverified";
    } else {
      if (!isAbsolute(path) || (windows && !/^[a-z]:[\\/]/i.test(path)))
        throw new Error("Use a trusted absolute local --runner path.");
      if (await executable(path)) runnerStatus = "present";
    }
  }
  const localRunner =
    runnerStatus === "present"
      ? "Runner file found. No binary executed."
      : runnerStatus === "unverified"
        ? "WSL launcher found. Check the runner inside Ubuntu-24.04."
        : `Requires a separate permitlab-local binary. ${runnerHint}`;
  const runtime = supported ? "Supported" : "Use Node 24.12 or later within Node 24.";
  const buildGuide = "https://github.com/T-kesh/permit-lab/tree/HEAD/runners/soroban-local";
  const releases = "https://github.com/T-kesh/permit-lab/releases/latest";
  const rustHint =
    tools && (!tools.cargo || !tools.rustc) && runnerStatus === "missing"
      ? "To build from source, install Rust with Cargo from https://rustup.rs/ and reopen your terminal."
      : null;
  const exitCode = supported && (runner === undefined || runnerStatus !== "missing") ? 0 : 1;
  const details = {
    node: process.version,
    platform: process.platform,
    commit,
    testnetWrites,
    localRunner,
    runtime,
    runnerStatus,
    tools,
    rustHint,
    buildGuide,
    releases,
    exitCode,
  };
  return {
    details,
    text: [
      `PermitLab · ${process.platform} · Node ${process.version} · ${runtime}`,
      `Revision · ${commit ?? "unavailable (use a Git checkout or packaged CLI to record tests)"}`,
      `Testnet writes · ${testnetWrites}`,
      `Signed local tests · ${localRunner}`,
      ...(tools
        ? [
            `Build tools · cargo ${tools.cargo ? "found" : "missing"} · rustc ${tools.rustc ? "found" : "missing"}`,
          ]
        : []),
      ...(rustHint ? [rustHint] : []),
      `Build guide · ${buildGuide}`,
      `Linux x64 / Ubuntu 24.04 WSL · Check release assets and verify the download checksum at ${releases}`,
      "Check a binary with permitlab doctor --runner <path>. Use the same flag for permitlab test.",
      "Run permitlab demo offline without Rust, a runner or wallet keys.",
    ].join("\n"),
  };
}
