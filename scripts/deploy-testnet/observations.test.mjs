import test from "node:test";
import assert from "node:assert/strict";
import { Address, Keypair, Networks, StrKey, xdr } from "@stellar/stellar-sdk";
import { validateNetwork, verifyCode, network, policy, token, verifier } from "./identity.mjs";
import { validateRule, policyFailure, validateState } from "./observations.mjs";
import { validateEntry, transfer, limit, windowLedgers } from "./authorization.mjs";
import { reconcile } from "./transactions.mjs";

test("network check rejects public network and changed protocol", () => {
  assert.throws(() => validateNetwork({ passphrase: Networks.PUBLIC, protocolVersion: 30 }));
  assert.throws(() => validateNetwork({ passphrase: network, protocolVersion: 31 }));
  validateNetwork({ passphrase: network, protocolVersion: 30 });
});
test("unsupported account bytes cannot select a known signer", () => {
  assert.throws(() => verifyCode("account", Buffer.from("other")), /Unsupported/);
});

const payer = Keypair.random().publicKey();
const call = transfer(policy, payer, 123n);
function entry() {
  return {
    credentials: { type: "sorobanCredentialsAddressV2", value: {
      address: new Address(policy).toScAddress(), signature: xdr.ScVal.scvVoid(),
      signatureExpirationLedger: 0,
    } },
    rootInvocation: { subInvocations: [], function: {
      type: "sorobanAuthorizedFunctionTypeContractFn", value: call.body.value.hostFunction.value,
    } },
  };
}
test("a recorded authorization must match the transfer and its authority", () => {
  const e = entry();
  assert.equal(validateEntry([e], policy, call), e);
  assert.throws(() => validateEntry([e], token, call), /authority/);
  assert.throws(() => validateEntry([e], policy, transfer(policy, payer, 124n)), /invocation/);
  assert.throws(() => validateEntry([e], policy, transfer(policy, token, 123n)), /invocation/);
});
test("reject extra authorizations and hidden nested calls", () => {
  const e = entry();
  assert.throws(() => validateEntry([e, e], policy, call), /one authorization/);
  e.rootInvocation.subInvocations.push(entry().rootInvocation);
  assert.throws(() => validateEntry([e], policy, call), /invocation/);
});
test("require exact spending signer, context and policy", () => {
  const signer = { publicKey: Buffer.from(StrKey.decodeEd25519PublicKey(payer)) };
  const rule = { id: 1, context_type: ["CallContract", token], policies: [policy],
    signers: [["External", verifier, signer.publicKey]], valid_until: null };
  validateRule(rule, 1, signer);
  for (const change of [{ context_type: ["Default"] }, { policies: [] },
    { signers: [["External", verifier, Buffer.alloc(32)]] }, { valid_until: 50 }]) {
    assert.throws(() => validateRule({ ...rule, ...change }, 1, signer));
  }
});
test("cached usage alone cannot establish spending history", () => {
  const history = [{ amount: 4n, ledger_sequence: 10 }];
  const state = { period_ledgers: windowLedgers, spending_limit: limit, cached_total_spent: 4n,
    spending_history: history };
  validateState(state, history);
  assert.throws(() => validateState({ ...state, spending_history: [] }, history));
  assert.throws(() => validateState({ ...state, spending_limit: limit + 1n }, history));
});

function diagnostic(code = 3221, contract = policy, topic = "error") {
  const topics = [xdr.ScVal.scvSymbol(topic), xdr.ScVal.scvError(xdr.ScError.sceContract(code))];
  return { inSuccessfulContractCall: false, event: {
    type: xdr.ContractEventType.diagnostic, contractId: new xdr.ContractId(StrKey.decodeContract(contract)),
    body: { value: { topics } },
  } };
}
const denied = (...events) => ({ error: "HostError: Error(Auth, InvalidAction)", events });
test("policy error must originate in a failed call to the pinned contract", () => {
  assert.equal(policyFailure(denied(diagnostic()))[0].code, 3221);
  assert.throws(() => policyFailure(denied(diagnostic(3221, token))));
  assert.throws(() => policyFailure(denied({ ...diagnostic(), inSuccessfulContractCall: true })));
  assert.throws(() => policyFailure(denied(diagnostic(3221, policy, "log"))));
});
test("unrelated RPC, missing and conflicting diagnostics cannot pass", () => {
  assert.throws(() => policyFailure({ error: "timeout", events: [diagnostic()] }));
  assert.throws(() => policyFailure(denied()));
  assert.throws(() => policyFailure(denied(diagnostic(), diagnostic(3224))));
  assert.throws(() => policyFailure({ result: {} }));
});

const immediate = async () => {};
test("reconcile an uncertain send without resubmitting", async () => {
  let calls = 0;
  const client = { async getTransaction(txHash) {
    if (++calls === 1) throw Error("timeout");
    return { status: calls === 2 ? "NOT_FOUND" : "SUCCESS", txHash };
  } };
  assert.equal((await reconcile("id", client, immediate)).status, "SUCCESS");
  assert.equal(calls, 3);
});
test("missing history and failures never confirm a payment", async () => {
  for (const status of ["NOT_FOUND", "FAILED", "SUCCESS"]) {
    const client = { getTransaction: async () => ({ status, txHash: "another" }) };
    await assert.rejects(reconcile("id", client, immediate));
  }
});
