import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import pins from "./artifacts.json" with { type: "json" };

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const path = name => new URL(`./${name}.wasm`, import.meta.url);
const missing = [];
for (const [name, hash] of Object.entries(pins)) {
  try {
    if (digest(await readFile(path(name))) === hash) continue;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  // LedgerKey::ContractCode is discriminant 7 followed by the SHA-256 hash.
  missing.push({ name, hash, key: Buffer.from("00000007" + hash, "hex").toString("base64") });
}
if (missing.length) {
  const response = await fetch("https://soroban-testnet.stellar.org", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "getLedgerEntries",
      params: { keys: missing.map(({ key }) => key) },
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Testnet RPC HTTP ${response.status}`);
  const { result } = await response.json();
  for (const { name, hash, key } of missing) {
    const entry = result?.entries?.find(item => item.key === key);
    if (!entry) throw new Error(`Testnet no longer serves ${name} at ${hash}`);
    // Only accept an opaque XDR field with the pinned digest, never execute RPC output.
    const data = Buffer.from(entry.xdr, "base64");
    const start = data.indexOf(Buffer.from("0061736d01000000", "hex"));
    if (start < 4) throw new Error(`Missing WASM header for ${name}`);
    const size = data.readUInt32BE(start - 4);
    const wasm = data.subarray(start, start + size);
    if (size !== wasm.length || digest(wasm) !== hash) throw new Error(`Invalid WASM for ${name}`);
    await writeFile(path(name), wasm);
  }
}
console.log("Verified OpenZeppelin account, policy and verifier WASM.");
