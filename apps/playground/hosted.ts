import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { signedPlayground } from "./service.ts";

// esbuild binds these to the source revision and the checked release executable.
declare const __PLAYGROUND_COMMIT__: string;
declare const __PLAYGROUND_BINARY__: string;

const runner = fileURLToPath(new URL("./permitlab-local", import.meta.url));
if (
  process.platform !== "linux" ||
  process.arch !== "x64" ||
  createHash("sha256").update(readFileSync(runner)).digest("hex") !== __PLAYGROUND_BINARY__
)
  throw new Error("This deployment requires the pinned Linux x64 runner.");
const handle = signedPlayground(__PLAYGROUND_COMMIT__, runner);
export default function hosted(req: IncomingMessage, res: ServerResponse) {
  // Require the operator to choose one serving origin after setting edge limits.
  // Host and Origin checks constrain browser requests. They cannot authenticate clients.
  const allowed = process.env.PERMITLAB_PLAYGROUND_ORIGIN;
  if (!allowed || !req.headers.host || allowed !== `https://${req.headers.host}`) {
    res.writeHead(503, { "Cache-Control": "no-store", "Content-Type": "application/json" });
    res.end('{"error":"runner_unavailable"}');
    return;
  }
  return handle(req, res);
}
