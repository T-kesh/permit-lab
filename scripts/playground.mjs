import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { productionOrigin } from "../apps/playground/origin.ts";
import { signedPlayground } from "../apps/playground/service.ts";
import { buildStudio, studioHandler, studioHeaders } from "./studio.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const release = "permitlab-local-0.1.0-linux-x64";
const archiveDigest = "4d80862c5880b19553564c84871219f4a97fcaca495fefea92bcbfc03a448dd1";
const binaryDigest = "15864dab03d818dc0b92c0c8b4a8176ca851de905a4ca7f96f8fd57c81cffedb";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
function revision(production = false) {
  const git = (...args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true }).trim();
  const platformRevision = process.env.VERCEL === "1" && process.env.VERCEL_GIT_COMMIT_SHA;
  const id = platformRevision || git("rev-parse", "HEAD");
  if (!/^[a-f0-9]{40}$/.test(id))
    throw new Error("Build from a Git checkout with a valid revision.");
  if (!platformRevision && git("status", "--porcelain", "--untracked-files=normal")) {
    if (production)
      throw new Error("Build the hosted function from a clean checkout of the reviewed commit.");
    console.warn("Development preview with local edits. Reports record the base Git revision.");
  }
  return id;
}

async function installRunner(directory) {
  const filename = `${release}.tar.gz`;
  const archive = resolve(root, "dist/runner-release", filename);
  let bytes;
  try {
    bytes = await readFile(archive);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const response = await fetch(
      `https://github.com/T-kesh/permit-lab/releases/download/v0.1.0/${filename}`,
      { signal: AbortSignal.timeout(60000) },
    );
    if (!response.ok) throw new Error("Release runner download failed.");
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (sha(bytes) !== archiveDigest) throw new Error("Unexpected release archive checksum.");
  const binary = execFileSync("tar", ["-xzOf", "-", `${release}/permitlab-local`], {
    input: bytes,
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  if (sha(binary) !== binaryDigest) throw new Error("Unexpected runner checksum.");
  const target = join(directory, "permitlab-local");
  await mkdir(directory, { recursive: true });
  await writeFile(target, binary, { mode: 0o755 });
  await chmod(target, 0o755);
  return target;
}

async function localRunner() {
  if (process.env.PERMITLAB_RUNNER) return process.env.PERMITLAB_RUNNER;
  if (process.arch !== "x64" || !["win32", "linux"].includes(process.platform))
    throw new Error("Set PERMITLAB_RUNNER to your trusted native build's absolute path.");
  const path = await installRunner(resolve(root, "dist/playground"));
  if (process.platform === "linux") return path;
  const linux = execFileSync("wsl.exe", ["-d", "Ubuntu-24.04", "--exec", "wslpath", "-a", path], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 30000,
  }).trim();
  if (!linux.startsWith("/")) throw new Error("Check the Ubuntu-24.04 WSL installation.");
  return `wsl:${linux}`;
}

export async function startPlayground({ runner, port = 4174, commit = revision() } = {}) {
  const host = "127.0.0.1";
  const binary = runner ?? (await localRunner());
  const files = await buildStudio();
  const studio = studioHandler(files, port);
  const api = signedPlayground(commit, binary, `http://${host}:${port}`);
  const server = createServer(
    { requestTimeout: 10000, headersTimeout: 5000, maxHeaderSize: 8192 },
    (req, res) => {
      if (req.headers.host === `${host}:${port}` && req.url === "/api/playground") {
        return void api(req, res);
      }
      studio(req, res);
    },
  );
  await new Promise((done, reject) => server.once("error", reject).listen(port, host, done));
  console.log(`Signed Playground ready at http://${host}:${port}/#playground`);
  return server;
}

// Produce the complete Vercel Build Output API artifact in a fresh directory.
// Only the fixed HTTP handler and pinned executable go into the function.
export async function buildPlayground(directory = resolve(root, ".vercel/output")) {
  const commit = revision(true);
  const site = productionOrigin(process.env);
  await mkdir(directory, { recursive: true });
  // Vercel writes builds.json before invoking a Git build. Leave its metadata
  // alone, but never mix a previous deployment's assets or functions into ours.
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === "builds.json" && entry.isFile()) continue;
    if (entry.name === "diagnostics" && entry.isDirectory()) continue;
    throw new Error(`Use a clean build directory for Playground. Found ${entry.name}.`);
  }
  const files = await buildStudio();
  for (const [name, data] of files) {
    const path = join(directory, "static", name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }
  const fn = join(directory, "functions/api/playground.func");
  await installRunner(fn);
  await build({
    absWorkingDir: root,
    entryPoints: ["apps/playground/hosted.ts"],
    outfile: join(fn, "index.mjs"),
    platform: "node",
    target: "node24",
    format: "esm",
    bundle: true,
    legalComments: "inline",
    banner: {
      js: 'import {createRequire} from "node:module"; const require=createRequire(import.meta.url);',
    },
    define: {
      __PLAYGROUND_COMMIT__: JSON.stringify(commit),
      __PLAYGROUND_BINARY__: JSON.stringify(binaryDigest),
      __PLAYGROUND_SITE__: JSON.stringify(site),
    },
  });
  await writeFile(
    join(fn, ".vc-config.json"),
    JSON.stringify({
      runtime: "nodejs24.x",
      handler: "index.mjs",
      launcherType: "Nodejs",
      shouldAddHelpers: false,
      maxDuration: 12,
    }),
  );
  await writeFile(
    join(directory, "config.json"),
    JSON.stringify({
      version: 3,
      routes: [
        { src: "/(.*)", headers: studioHeaders, continue: true },
        { src: "^/$", dest: "/index.html" },
        { handle: "filesystem" },
      ],
    }),
  );
  console.log(`Playground build ready for Linux x64 at ${commit}.`);
  console.log(
    site
      ? "Playground pinned to the PermitLab production domain."
      : "Playground requires an explicit runtime origin.",
  );
}

if (import.meta.main) {
  if (process.argv.length !== 3) throw new Error("Choose --serve or --vercel.");
  if (process.argv[2] === "--serve") await startPlayground();
  else if (process.argv[2] === "--vercel") await buildPlayground();
  else throw new Error("Choose --serve or --vercel.");
}
