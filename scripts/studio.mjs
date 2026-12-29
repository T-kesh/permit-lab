import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "dist/studio");
const host = "127.0.0.1";
const port = 4173;
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

export async function buildStudio() {
  const result = await build({
    absWorkingDir: root,
    entryPoints: { main: "apps/web/main.ts" },
    outdir: output,
    chunkNames: "chunks/[name]-[hash]",
    platform: "browser",
    target: "es2022",
    format: "esm",
    bundle: true,
    splitting: true,
    minify: true,
    legalComments: "linked",
    loader: { ".yaml": "text", ".json": "json" },
    write: false,
  });

  const files = new Map();
  for (const file of result.outputFiles) {
    const name = relative(output, file.path).split(sep).join("/");
    files.set(name, file.contents);
  }
  for (const name of ["index.html", "site.css", "mark.svg", "social.svg", "printer.webp"]) {
    files.set(name, await readFile(join(root, "apps/web", name)));
  }
  for (const font of ["geist", "geist-mono"]) {
    const base = join(root, "node_modules/@fontsource-variable", font);
    files.set(`${font}.woff2`, await readFile(join(base, "files", `${font}-latin-wght-normal.woff2`)));
    files.set(`${font}-LICENSE.txt`, await readFile(join(base, "LICENSE")));
  }
  for (const [name, contents] of files) {
    const path = resolve(output, name);
    if (!path.startsWith(output + sep) || !mime[extname(name)]) {
      throw new Error(`Unexpected Studio output: ${name}`);
    }
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, contents);
  }
  return files;
}

const policy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://soroban-testnet.stellar.org",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
].join("; ");

export const studioHeaders = {
  "Content-Security-Policy": policy,
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};

// Serve only the bytes produced by this build. URLs never become filesystem paths.
export function studioHandler(files, listenPort = port) {
  return (request, response) => {
    for (const [name, value] of Object.entries(studioHeaders)) response.setHeader(name, value);
    if (request.headers.host !== `${host}:${listenPort}`) {
      return response.writeHead(403).end();
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return response.writeHead(405, { Allow: "GET, HEAD" }).end();
    }
    const path = request.url.split("?", 1)[0];
    const name = path === "/" ? "index.html" : path.slice(1);
    const bytes = files.get(name);
    if (!path.startsWith("/") || !bytes) return response.writeHead(404).end();
    response.writeHead(200, {
      "Content-Type": mime[extname(name)],
      "Content-Length": bytes.byteLength,
    });
    response.end(request.method === "HEAD" ? undefined : bytes);
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--serve")) {
    throw new Error("Usage: node scripts/studio.mjs [--serve]");
  }
  const files = await buildStudio();
  console.log(`Built ${files.size} Studio files in dist/studio.`);
  if (args[0] === "--serve") {
    createServer(studioHandler(files)).listen(port, host, () => {
      console.log(`PermitLab Studio is available at http://${host}:${port}/`);
    });
  }
}
