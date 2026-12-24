import { isDeepStrictEqual } from "node:util";
import { Address, hash, rpc, scValToNative, StrKey, xdr } from "@stellar/stellar-sdk";
import { check, network, policy, token, verifier } from "./identity.mjs";
import { limit, windowLedgers } from "./authorization.mjs";

export function predictedAccount(operation) {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
    networkId: hash(Buffer.from(network)),
    contractIdPreimage: operation.body.value.hostFunction.value.contractIdPreimage,
  }));
  return StrKey.encodeContract(hash(preimage.toXdr()));
}

export function validateRule(rule, id, signer) {
  const [kind, contract, key] = rule.signers[0] ?? [];
  check(rule.id === id && rule.valid_until === null &&
    isDeepStrictEqual(rule.context_type, id ? ["CallContract", token] : ["Default"]) &&
    isDeepStrictEqual(rule.policies, id ? [policy] : []) &&
    rule.signers.length === 1 && kind === "External" && contract === verifier &&
    Buffer.from(key).equals(signer.publicKey), "Unexpected context rule " + id);
}

export function validateState(state, history) {
  check(state.spending_limit === limit && state.period_ledgers === windowLedgers &&
    state.cached_total_spent === history.reduce((sum, h) => sum + h.amount, 0n) &&
    isDeepStrictEqual(state.spending_history, history), "Unexpected spending history");
}

export function policyFailure(sim) {
  check(rpc.Api.isSimulationError(sim) && sim.error.startsWith("HostError: Error(Auth, InvalidAction)"),
    "Missing enforced authorization failure");
  const errors = [];
  for (const { event, inSuccessfulContractCall } of sim.events ?? []) {
    if (inSuccessfulContractCall !== false || event.type.name !== "diagnostic" ||
        !event.contractId || Address.contract(event.contractId.value).toString() !== policy) continue;
    const [topic, error] = event.body.value.topics;
    if (topic?.type !== "scvSymbol" || scValToNative(topic) !== "error" ||
        error?.type !== "scvError" || error.value.type !== "sceContract") continue;
    errors.push({ contract: policy, topic: "error", code: error.value.value });
  }
  check(errors.length > 0 && errors.every(e => e.code === 3221), "Inconclusive policy attribution");
  return errors;
}
