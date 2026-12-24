import { Address, Contract, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { computeEntryAuthDigest, signAuthEntryWithSigners, signerToScVal } from "smart-account-kit";
import { network, scheme, token, verifier, policy, check } from "./identity.mjs";

const V = xdr.ScVal;
export const address = id => new Address(id).toScVal();
export const amount = value => nativeToScVal(value, { type: "i128" });
export const u32 = n => V.scvU32(n);
const field = (key, val) => new xdr.ScMapEntry({ key, val });
const symbol = name => V.scvSymbol(name);
export const signers = key => V.scvVec([signerToScVal(key.signer)]);
export const windowLedgers = 17280;
export const limit = 50_000_000n;

export function addRule(account, spender) {
  const parameters = V.scvMap([
    field(symbol("period_ledgers"), u32(windowLedgers)),
    field(symbol("spending_limit"), amount(limit)),
  ]);
  return new Contract(account).call("add_context_rule",
    V.scvVec([symbol("CallContract"), address(token)]),
    V.scvString("Payments"), V.scvVoid(), signers(spender),
    V.scvMap([field(address(policy), parameters)]));
}

export function validateEntry(entries, account, operation) {
  check(entries?.length === 1, "Expected exactly one authorization");
  const [entry] = entries;
  const { credentials, rootInvocation } = entry;
  check(["sorobanCredentialsAddress", "sorobanCredentialsAddressV2"].includes(credentials.type),
    "Unexpected credential kind");
  const data = credentials.value;
  check(Address.fromScAddress(data.address).toString() === account &&
    data.signature.type === "scvVoid" && data.signatureExpirationLedger === 0,
    "Unexpected signing authority or existing signature");
  const expected = operation.body.value.hostFunction.value;
  check(rootInvocation.subInvocations.length === 0 &&
    rootInvocation.function.type === "sorobanAuthorizedFunctionTypeContractFn" &&
    rootInvocation.function.value.toXdr("base64") === expected.toXdr("base64"),
    "Authorization does not match the exact intended invocation");
  return entry;
}

// Administrative signing is scoped to installing this single, locally built rule.
// The kit's headless transfer helper deliberately excludes administrative calls.
export function signRule(entries, account, admin, spender, expiration) {
  const entry = validateEntry(entries, account, addRule(account, spender));
  check(admin.verifier === verifier && admin.address !== spender.address, "Wrong administrator");
  const { authDigest } = computeEntryAuthDigest(network, entry, expiration, [0], scheme);
  const signature = V.scvMap([
    field(symbol("context_rule_ids"), V.scvVec([u32(0)])),
    field(symbol("signers"), V.scvMap([
      field(signerToScVal(admin.signer), V.scvBytes(admin.signAuthDigest(authDigest))),
    ])),
  ]);
  const updated = new xdr.SorobanAddressCredentials({
    ...entry.credentials.value, signatureExpirationLedger: expiration, signature,
  });
  return new xdr.SorobanAuthorizationEntry({
    rootInvocation: entry.rootInvocation,
    credentials: xdr.SorobanCredentials[entry.credentials.type](updated),
  });
}

export function transfer(from, to, units) {
  return new Contract(token).call("transfer", address(from), address(to), amount(units));
}

export function signTransfer(entries, account, to, units, spender, expiration) {
  const entry = validateEntry(entries, account, transfer(account, to, units));
  return signAuthEntryWithSigners(entry, [spender], {
    networkPassphrase: network, authDigestScheme: scheme, contextRuleIds: [1], expiration,
  });
}
