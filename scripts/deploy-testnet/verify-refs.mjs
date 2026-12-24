import { open } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual as same } from "node:util";
import { Address, Keypair, Operation, StrKey, Transaction, scValToNative, xdr } from "@stellar/stellar-sdk";
import { computeEntryAuthDigest, signerToScVal } from "smart-account-kit";
import { addRule, signers, transfer, limit, windowLedgers } from "./authorization.mjs";
import { check, checkNetwork, endpoint, network, pins, policy, scheme, server, token, verifier } from "./identity.mjs";
import { predictedAccount, validateRule } from "./observations.mjs";

const maxSize = 64 * 1024;
const labels = ["recipient", "deploy", "fund", "install-limit", "payment"];
const ledger = n => Number.isSafeInteger(n) && n > 0 && n <= 0xffffffff;
const equalXdr = (a, b) => a.toXdr("base64") === b.toXdr("base64");

export async function loadReport(path) {
  const file = await open(path, "r");
  try {
    const stat = await file.stat();
    check(stat.isFile() && stat.size <= maxSize, "Expected a regular file of at most 64 KiB");
    const bytes = Buffer.alloc(maxSize + 1);
    const { bytesRead } = await file.read(bytes);
    check(bytesRead === stat.size, "Incomplete or changing file");
    try {
      return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, bytesRead)));
    } catch {
      throw new Error("Expected a UTF-8 JSON experiment");
    }
  } finally {
    await file.close();
  }
}

function external(address) {
  const publicKey = Buffer.from(StrKey.decodeEd25519PublicKey(address));
  return { publicKey, signer: { tag: "External", values: [verifier, publicKey] } };
}

// This deliberately accepts only the two-step experiment, not general PermitLab reports.
export function validateReport(report) {
  const { format, identity, account, actors, transactions, steps, rules, before } = report;
  check(format === "permitlab-experiment/1" &&
    same(identity, { endpoint, network, protocol: 30, token, policy, verifier, pins, scheme }),
    "Unsupported experiment or network identity");
  const keys = [actors.payer, actors.receiver, actors.admin, actors.spender];
  check(StrKey.isValidContract(account) && new Set(keys).size === 4 &&
    keys.every(k => StrKey.isValidEd25519PublicKey(k)), "Invalid account or actors");
  check(Array.isArray(transactions) && transactions.length === labels.length &&
    transactions.every((t, i) => t.label === labels[i] && t.status === "SUCCESS" &&
      ledger(t.ledger) && (!i || t.ledger > transactions[i - 1].ledger) &&
      typeof t.hash === "string" && /^[a-f0-9]{64}$/.test(t.hash)) &&
    new Set(transactions.map(t => t.hash)).size === labels.length, "Invalid transaction references");
  const install = transactions[3], payment = transactions[4];
  check(Array.isArray(rules) && rules.length === 2, "Missing rules");
  rules.forEach(({ value, ledger: l }, id) => {
    const actor = external(id ? actors.spender : actors.admin);
    check(ledger(l) && l >= install.ledger && l < payment.ledger &&
      value.signers.length === 1 && value.signers[0].length === 3 &&
      value.signers[0][2] === actor.publicKey.toString("hex"), "Mismatched rule signer or ledger");
    const [kind, contract] = value.signers[0];
    validateRule({ ...value, signers: [[kind, contract, actor.publicKey]] }, id, actor);
  });
  check(Array.isArray(steps) && steps.length === 2, "Expected two steps");
  const [paid, denied] = steps;
  check(paid.hash === payment.hash && paid.mode === "confirmed-testnet" && paid.amount === "20000000" &&
    paid.expected === "allow" && paid.observed === "allow", "Payment reference mismatch");
  check(denied.mode === "enforced-simulation" && !("hash" in denied) && denied.amount === "30000001" &&
    denied.expected === "deny" && denied.observed === "deny" && ledger(denied.ledger) &&
    denied.ledger >= payment.ledger && denied.ledger < payment.ledger + windowLedgers &&
    Array.isArray(denied.diagnostics) && denied.diagnostics.length > 0 &&
    denied.diagnostics.every(d => same(d, { contract: policy, topic: "error", code: 3221 })),
    "Invalid simulation claim");
  for (const [state, min, max, spent] of [[before, install.ledger, payment.ledger - 1, 0n],
    [paid.after, payment.ledger, denied.ledger, 20000000n],
    [denied.after, denied.ledger, 0xffffffff, 20000000n]]) {
    check(Array.isArray(state.ledgers) && state.ledgers.length === 3 &&
      state.ledgers.every(l => ledger(l) && l >= min && l <= max) &&
      state.wallet === String(100000000n - spent) && state.recipient === String(50000000n + spent) &&
      same(state.policy, { spending_limit: String(limit), period_ledgers: windowLedgers,
        cached_total_spent: String(spent),
        spending_history: spent ? [{ amount: paid.amount, ledger_sequence: payment.ledger }] : [] }),
    "Inconsistent reported state");
  }
}

function verifyAuthorization(entry, report, operation, id) {
  const { credentials, rootInvocation } = entry;
  const { address, signature, signatureExpirationLedger } = credentials.value;
  const key = id ? report.actors.spender : report.actors.admin;
  check(["sorobanCredentialsAddress", "sorobanCredentialsAddressV2"].includes(credentials.type) &&
    (!id || credentials.type === report.steps[0].credential) &&
    Address.fromScAddress(address).toString() === report.account &&
    rootInvocation.subInvocations.length === 0 && rootInvocation.function.type === "sorobanAuthorizedFunctionTypeContractFn" &&
    equalXdr(rootInvocation.function.value, operation.body.value.hostFunction.value), "Unexpected authority or call");
  const [context, signersMap] = signature.value;
  check(signature.value.length === 2 && scValToNative(context.key) === "context_rule_ids" &&
    same(scValToNative(context.val), [id]) && scValToNative(signersMap.key) === "signers" &&
    signersMap.val.value.length === 1, "Unexpected rule or signer count");
  const [proof] = signersMap.val.value;
  const { authDigest } = computeEntryAuthDigest(network, entry, signatureExpirationLedger, [id], scheme);
  check(equalXdr(proof.key, signerToScVal(external(key).signer)) &&
    Keypair.fromPublicKey(key).verify(authDigest, scValToNative(proof.val)), "Invalid account signature");
}

export class HistoryUnavailable extends Error {}

export function verifyTransaction(report, ref, result) {
  if (result.status === "NOT_FOUND") {
    throw new HistoryUnavailable("Transaction unavailable in Testnet RPC history: " + ref.hash);
  }
  check(result.status === "SUCCESS" && result.ledger === ref.ledger && result.txHash === ref.hash,
    "RPC status, ledger or hash mismatch for " + ref.label);
  const { account, actors } = report;
  const tx = new Transaction(result.envelopeXdr, network);
  check(Buffer.from(tx.hash()).toString("hex") === ref.hash && tx.source === actors.payer &&
    tx.signatures.length === 1 && Keypair.fromPublicKey(actors.payer).verify(tx.hash(), tx.signatures[0].signature),
    "Invalid envelope hash, source or payer signature");
  const [op] = result.envelopeXdr.value.tx.operations;
  check(tx.operations.length === 1 && !op.sourceAccount, "Unexpected operation count or source");
  if (ref.label === "recipient") {
    check(equalXdr(op, Operation.createAccount({ destination: actors.receiver, startingBalance: "5" })),
      "Recipient creation mismatch");
    return;
  }
  const { hostFunction, auth } = op.body.value;
  let expected;
  if (ref.label === "deploy") {
    check(predictedAccount(op) === account && scValToNative(result.returnValue) === account,
      "Deployment address mismatch");
    expected = Operation.createCustomContract({ address: new Address(actors.payer),
      salt: hostFunction.value.contractIdPreimage.value.salt.toBytes(), wasmHash: Buffer.from(pins.account, "hex"),
      constructorArgs: [signers(external(actors.admin)), xdr.ScVal.scvMap([])] });
  } else if (ref.label === "fund") expected = transfer(actors.payer, account, 100000000n);
  else if (ref.label === "install-limit") expected = addRule(account, external(actors.spender));
  else expected = transfer(account, actors.receiver, 20000000n);
  check(equalXdr(hostFunction, expected.body.value.hostFunction) && auth.length === 1,
    "Operation mismatch for " + ref.label);
  if (ref.label === "payment" || ref.label === "install-limit") {
    verifyAuthorization(auth[0], report, expected, ref.label === "payment" ? 1 : 0);
  } else check(auth[0].credentials.type === "sorobanCredentialsSourceAccount", "Unexpected setup authority");
}

export async function verifyReferences(report) {
  validateReport(report);
  await checkNetwork();
  const results = await Promise.all(report.transactions.map(t => server.getTransaction(t.hash)));
  report.transactions.forEach((ref, i) => verifyTransaction(report, ref, results[i]));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    check(process.argv.length === 3, "Usage: node verify-refs.mjs <experiment.json>");
    const report = await loadReport(process.argv[2]);
    await verifyReferences(report);
    console.log("Verified five Testnet transaction references, deployment and payment for", report.account);
    console.log("The denial was simulated. Its cause and the reported snapshots were not independently confirmed.");
  } catch (error) {
    const reason = error.constructor === Error || error instanceof HistoryUnavailable
      ? String(error.message).replace(/[\x00-\x1f]/g, " ").slice(0, 160)
      : "Invalid input or unavailable Testnet RPC.";
    console.error("Could not verify references.", reason);
    process.exitCode = error instanceof HistoryUnavailable ? 3 : 1;
  }
}
