import { setTimeout as delay } from "node:timers/promises";
import { TransactionBuilder, rpc, scValToNative } from "@stellar/stellar-sdk";
import { check, checkNetwork, network, server } from "./identity.mjs";

export function requireSuccess(sim) {
  if (rpc.Api.isSimulationError(sim)) {
    const reason = sim.error.match(/Error\(\w+, [#\w]+\)/)?.[0] ?? "unknown RPC error";
    throw new Error("Simulation failed: " + reason);
  }
  check(!sim.restorePreamble && sim.result, "Restore or missing result");
  return sim;
}

export async function reconcile(hash, client = server, pause = delay) {
  for (let i = 0; i < 18; i++) {
    await pause(2000);
    const response = await client.getTransaction(hash).catch(() => undefined);
    if (!response || response.status === "NOT_FOUND") continue;
    check(response.status === "SUCCESS", "Unsuccessful transaction " + hash);
    check(response.txHash === hash, "RPC returned another hash");
    return response;
  }
  throw new Error("Submission uncertain. Check getTransaction before further action: " + hash);
}

export function session(payer, transactions) {
  const source = payer.publicKey();
  async function build(operation) {
    const account = await server.getAccount(source);
    return new TransactionBuilder(account, { fee: "10000", networkPassphrase: network })
      .addOperation(operation).setTimeout(150).build();
  }

  async function submit(label, tx) {
    check(tx.networkPassphrase === network && tx.source === source, "Wrong transaction network or payer");
    check(BigInt(tx.fee) <= 500_000_000n, "Testnet fee exceeds the 50 XLM safety limit");
    await checkNetwork();
    tx.sign(payer);
    const hash = Buffer.from(tx.hash()).toString("hex");
    console.error(label, "submitting", hash);
    // Even if the HTTP response is lost, never resend a signed envelope.
    const ack = await server.sendTransaction(tx).catch(() => undefined);
    if (ack) {
      check(ack.hash === hash, "Submission hash mismatch");
      check(ack.status !== "ERROR", "RPC rejected " + hash + " " + ack.errorResult?.result?.type);
    }
    const result = await reconcile(hash);
    const { status, ledger } = result;
    transactions.push({ label, hash, status, ledger });
    console.error(label, status, ledger);
    return result.returnValue && scValToNative(result.returnValue);
  }

  async function setup(label, operation) {
    const tx = await build(operation);
    const sim = requireSuccess(await server.simulateTransaction(tx));
    const [entry] = sim.result.auth;
    const fn = operation.body.value.hostFunction;
    const expected = label === "deploy" ? "sorobanAuthorizedFunctionTypeCreateContractV2HostFn"
      : "sorobanAuthorizedFunctionTypeContractFn";
    check(sim.result.auth.length === 1 &&
      entry.credentials.type === "sorobanCredentialsSourceAccount" &&
      entry.rootInvocation.subInvocations.length === 0 &&
      entry.rootInvocation.function.type === expected &&
      entry.rootInvocation.function.value.toXdr("base64") === fn.value.toXdr("base64"),
      "Unexpected setup authority for " + label);
    return submit(label, rpc.assembleTransaction(tx, sim).build());
  }

  async function enforce(operation, authorize) {
    await checkNetwork();
    const tx = await build(operation);
    const recording = requireSuccess(await server.simulateTransaction(tx, undefined, "record"));
    const expiration = recording.latestLedger + 80;
    const entry = await authorize(recording.result.auth, expiration);
    const signedOperation = operation;
    signedOperation.body.value.auth = [entry];
    const signed = await build(signedOperation);
    const simulation = await server.simulateTransaction(signed, undefined, "enforce");
    return {
      simulation, expiration, credential: entry.credentials.type,
      submit: label => submit(label, rpc.assembleTransaction(signed, requireSuccess(simulation)).build()),
    };
  }

  async function read(operation) {
    const sim = requireSuccess(await server.simulateTransaction(await build(operation)));
    check(!sim.result.auth.length, "Unexpected authorization on read");
    return { ledger: sim.latestLedger, value: scValToNative(sim.result.retval) };
  }
  return { submit, build, setup, enforce, read };
}
