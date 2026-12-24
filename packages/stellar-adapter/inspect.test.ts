import assert from "node:assert/strict";
import test from "node:test";
import { Networks } from "@stellar/stellar-sdk/base";
import { Server } from "@stellar/stellar-sdk/rpc";
import { inspectAccount } from "./inspect.ts";

const account = "CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65";
const network = { passphrase: Networks.TESTNET, protocolVersion: "30" };

test("an invalid StrKey fails before any RPC call", async (t) => {
  const calls = t.mock.method(Server.prototype, "getNetwork", async () => network);
  await assert.rejects(inspectAccount(`${account.slice(0, -1)}A`), { code: "INVALID" });
  assert.equal(calls.mock.callCount(), 0);
});

for (const info of [
  { ...network, passphrase: Networks.PUBLIC },
  { ...network, protocolVersion: "31" },
]) {
  test(`rejects ${info.passphrase} protocol ${info.protocolVersion} before contract inspection`, async (t) => {
    t.mock.method(Server.prototype, "getNetwork", async () => info);
    const calls = t.mock.method(Server.prototype, "getContractInstance", async () => ({}));
    await assert.rejects(inspectAccount(account), { code: "UNSUPPORTED" });
    assert.equal(calls.mock.callCount(), 0);
  });
}

test("an unsupported account never reaches simulation", async (t) => {
  t.mock.method(Server.prototype, "getNetwork", async () => network);
  t.mock.method(Server.prototype, "getContractInstance", async () => ({
    executable: { type: "contractExecutableWasm", value: { toBytes: () => new Uint8Array(32) } },
  }));
  const simulations = t.mock.method(Server.prototype, "simulateTransaction", async () => ({}));
  await assert.rejects(inspectAccount(account), { code: "UNSUPPORTED" });
  assert.equal(simulations.mock.callCount(), 0);
});

test("a timeout surfaces a safe RPC error", async (t) => {
  t.mock.method(Server.prototype, "getNetwork", async () => {
    throw new Error("timeout with sensitive request metadata");
  });
  await assert.rejects(inspectAccount(account), (error: Error & { code: string }) => {
    assert.equal(error.code, "RPC");
    assert.doesNotMatch(error.message, /sensitive/);
    return true;
  });
});
