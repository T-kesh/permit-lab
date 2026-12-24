import { createHash } from "node:crypto";
import { Asset, Networks, rpc } from "@stellar/stellar-sdk";
import { KNOWN_AUTH_DIGEST_SCHEMES } from "smart-account-kit";

export const network = Networks.TESTNET;
export const endpoint = "https://soroban-testnet.stellar.org";
export const server = new rpc.Server(endpoint, { timeout: 20000 });
export const token = Asset.native().contractId(network);
export const policy = "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5";
export const verifier = "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4";
export const pins = Object.freeze({
  account: "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
  policy: "9bc17db0a804d6c82231a268c43bac1413650ea92cac0022e0d0a3b66ddc8189",
  verifier: "60e8798db610bdaf3370d39ebda56ee1dc2c15ce1c3a9e28b528bfa24a06b477",
});
export const scheme = KNOWN_AUTH_DIGEST_SCHEMES[pins.account];

export function check(condition, message) {
  if (!condition) throw new Error(message);
}

export function validateNetwork(response) {
  check(response.passphrase === Networks.TESTNET, "Expected Stellar Testnet");
  check(response.protocolVersion === 30, "Unsupported protocol");
}

export async function checkNetwork() {
  validateNetwork(await server.getNetwork());
}

export function verifyCode(role, bytes) {
  const digest = createHash("sha256").update(bytes).digest("hex");
  check(digest === pins[role], "Unsupported executable for " + role);
}

export async function verifyInstance(role, address) {
  const { executable } = await server.getContractInstance(address);
  check(executable.type === "contractExecutableWasm" &&
    Buffer.from(executable.value.value).toString("hex") === pins[role],
    "Unexpected instance for " + role);
}

export async function preflight() {
  await checkNetwork();
  check(scheme === "preimage-v1", "Unsupported digest scheme");
  await Promise.all([
    verifyInstance("policy", policy),
    verifyInstance("verifier", verifier),
    ...Object.entries(pins).map(async ([role, hash]) =>
      verifyCode(role, await server.getContractWasmByHash(hash, "hex"))),
  ]);
  return { endpoint, network, protocol: 30, token, policy, verifier, pins, scheme };
}
