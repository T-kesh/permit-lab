import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { configuredOrigin } from "./origin.ts";
import { signedPlayground } from "./service.ts";

// esbuild binds these to the source revision and the checked release executable.
declare const __PLAYGROUND_COMMIT__: string;
declare const __PLAYGROUND_BINARY__: string;
declare const __PLAYGROUND_SITE__: string;

const runner = fileURLToPath(new URL("./permitlab-local", import.meta.url));
if (
  process.platform !== "linux" ||
  process.arch !== "x64" ||
  createHash("sha256").update(readFileSync(runner)).digest("hex") !== __PLAYGROUND_BINARY__
)
  throw new Error("This deployment requires the pinned Linux x64 runner.");
const handle = signedPlayground(__PLAYGROUND_COMMIT__, runner, __PLAYGROUND_SITE__ || undefined);
export default function hosted(req: IncomingMessage, res: ServerResponse) {
  const allowed = __PLAYGROUND_SITE__ || configuredOrigin(process.env.PERMITLAB_PLAYGROUND_ORIGIN);
  const host = req.headers.host;
  if (!allowed || !host || configuredOrigin(`https://${host}`) !== allowed) {
    res.writeHead(503, { "Cache-Control": "no-store", "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: allowed ? "site_mismatch" : "site_unconfigured" }));
    return;
  }
  return handle(req, res);
}
