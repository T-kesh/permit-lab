import test from "node:test";
import assert from "node:assert/strict";
import { Account, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { network } from "./identity.mjs";
import { HistoryUnavailable, loadReport, validateReport, verifyTransaction } from "./verify-refs.mjs";

const report = await loadReport(new URL(
  "./experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json", import.meta.url));

test("the checked-in experiment is internally consistent offline", () => {
  validateReport(report);
});

for (const [name, change] of [
  ["unknown format", r => { r.format = "permitlab-experiment/2"; }],
  ["untrusted RPC endpoint", r => { r.identity.endpoint = "https://example.invalid"; }],
  ["different executable", r => { r.identity.pins.account = "0".repeat(64); }],
  ["altered rule signer", r => { r.rules[1].value.signers[0][2] = r.rules[0].value.signers[0][2]; }],
  ["missing deployment reference", r => { r.transactions.splice(1, 1); }],
  ["duplicate transaction", r => { r.transactions[2].hash = r.transactions[1].hash; }],
  ["unrelated payment hash", r => { r.steps[0].hash = r.transactions[0].hash; }],
  ["changed transfer amount", r => { r.steps[0].amount = "20000001"; }],
  ["simulation labeled as confirmed", r => { r.steps[1].mode = "confirmed-testnet"; }],
  ["simulation with an invented transaction", r => { r.steps[1].hash = r.steps[0].hash; }],
  ["wrong denial cause", r => { r.steps[1].diagnostics[0].code = 3224; }],
  ["state change during denial", r => { r.steps[1].after.wallet = "79999999"; }],
]) {
  test("rejects " + name, () => {
    const altered = structuredClone(report);
    change(altered);
    assert.throws(() => validateReport(altered));
  });
}

test("unavailable history differs from contradicted references", () => {
  const t = report.transactions[0];
  assert.throws(() => verifyTransaction(report, t, { status: "NOT_FOUND" }), HistoryUnavailable);
  const info = { status: "SUCCESS", ledger: t.ledger, txHash: t.hash };
  for (const mismatch of [{ status: "FAILED" }, { ledger: t.ledger + 1 }, { txHash: "0".repeat(64) }]) {
    assert.throws(() => verifyTransaction(report, t, { ...info, ...mismatch }), /RPC status/);
  }
});

test("a correctly signed envelope must match the payer, hash and recipient", () => {
  // Isolated in-memory transaction. Never submitted or exported.
  const local = structuredClone(report);
  const payer = Keypair.random();
  local.actors.payer = payer.publicKey();
  const tx = new TransactionBuilder(new Account(payer.publicKey(), "1"), {
    fee: "100", networkPassphrase: network,
  }).addOperation(Operation.createAccount({ destination: local.actors.receiver, startingBalance: "5" }))
    .setTimeout(30).build();
  tx.sign(payer);
  const ref = { ...local.transactions[0], hash: Buffer.from(tx.hash()).toString("hex") };
  const result = { status: "SUCCESS", ledger: ref.ledger, txHash: ref.hash, envelopeXdr: tx.toEnvelope() };
  verifyTransaction(local, ref, result);
  assert.throws(() => verifyTransaction(report, ref, result), /source/);
  const otherHash = report.transactions[0].hash;
  assert.throws(() => verifyTransaction(local, { ...ref, hash: otherHash },
    { ...result, txHash: otherHash }), /envelope hash/);
  local.actors.receiver = local.actors.admin;
  assert.throws(() => verifyTransaction(local, ref, result), /Recipient creation/);
});
