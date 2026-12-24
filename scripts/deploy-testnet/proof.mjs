import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { Address, Contract, Keypair, Operation, xdr } from "@stellar/stellar-sdk";
import { Ed25519Signer } from "smart-account-kit";
import { addRule, address, limit, signers, signRule, signTransfer, transfer, u32, windowLedgers } from "./authorization.mjs";
import { check, pins, policy, preflight, token, verifier, verifyInstance } from "./identity.mjs";
import { session } from "./transactions.mjs";

import { predictedAccount, validateRule, policyFailure, validateState } from "./observations.mjs";

const json = value => JSON.stringify(value, (_, v) => typeof v === "bigint" ? String(v) : v, 2);
const signer = () => Ed25519Signer.fromSecret(Keypair.random().secret(), verifier);
const first = 20_000_000n;
const second = 30_000_001n;

async function run() {
  const args = process.argv.slice(2);
  check(args.length === 1 && ["--check", "--write-testnet"].includes(args[0]),
    "Choose --check or --write-testnet");
  const identity = await preflight();
  if (args[0] === "--check") return console.log(json(identity));
  check(!process.env.CI && !process.env.GITHUB_ACTIONS, "Interactive development only");
  const payer = Keypair.random();
  const receiver = Keypair.random().publicKey();
  const admin = signer();
  const spender = signer();
  const transactions = [];
  const tx = session(payer, transactions);
  console.error("Requesting Testnet funding for", payer.publicKey());
  const funded = await fetch("https://friendbot.stellar.org/?addr=" + payer.publicKey(), {
    signal: AbortSignal.timeout(45000), redirect: "error",
  });
  check(funded.ok, "Friendbot HTTP " + funded.status);
  await funded.arrayBuffer();

  await tx.submit("recipient", await tx.build(Operation.createAccount({
    destination: receiver, startingBalance: "5",
  })));
  const deploy = Operation.createCustomContract({
    address: new Address(payer.publicKey()), salt: randomBytes(32),
    wasmHash: Buffer.from(pins.account, "hex"),
    constructorArgs: [signers(admin), xdr.ScVal.scvMap([])],
  });
  const expectedAccount = predictedAccount(deploy);
  const account = await tx.setup("deploy", deploy);
  check(account === expectedAccount, "Unexpected deployment address");
  console.error("Account", account);
  await verifyInstance("account", account);
  await tx.setup("fund", transfer(payer.publicKey(), account, 100_000_000n));
  const install = await tx.enforce(addRule(account, spender),
    (entries, expiry) => signRule(entries, account, admin, spender, expiry));
  await install.submit("install-limit");

  const rules = await Promise.all([0, 1].map(id =>
    tx.read(new Contract(account).call("get_context_rule", u32(id)))));
  validateRule(rules[0].value, 0, admin);
  validateRule(rules[1].value, 1, spender);
  for (const rule of rules) {
    rule.value.signers[0][2] = Buffer.from(rule.value.signers[0][2]).toString("hex");
  }
  async function snapshot() {
    const balance = id => tx.read(new Contract(token).call("balance", address(id)));
    const [wallet, recipient, usage] = await Promise.all([
      balance(account), balance(receiver),
      tx.read(new Contract(policy).call("get_spending_limit_data", u32(1), address(account))),
    ]);
    return { ledgers: [wallet.ledger, recipient.ledger, usage.ledger],
      wallet: wallet.value, recipient: recipient.value, policy: usage.value };
  }
  const before = await snapshot();
  validateState(before.policy, []);
  check(before.wallet === 100_000_000n && before.recipient === 50_000_000n &&
    before.policy.spending_limit === limit && before.policy.period_ledgers === windowLedgers &&
    before.policy.cached_total_spent === 0n, "Unexpected initial state");
  const payment = units => tx.enforce(transfer(account, receiver, units),
    (entries, expiry) => signTransfer(entries, account, receiver, units, spender, expiry));
  const allowed = await payment(first);
  await allowed.submit("payment");
  const after = await snapshot();
  validateState(after.policy, [{ amount: first, ledger_sequence: transactions.at(-1).ledger }]);
  check(before.wallet - after.wallet === first && after.recipient - before.recipient === first &&
    after.policy.cached_total_spent === first && after.wallet >= second, "Unexpected payment state");
  const denied = await payment(second);
  const sim = denied.simulation;
  const diagnostics = policyFailure(sim);
  console.error("Policy diagnostics", json(diagnostics));
  const final = await snapshot();
  check(final.wallet === after.wallet && final.recipient === after.recipient &&
    isDeepStrictEqual(final.policy, after.policy), "State changed during denial check");
  const report = { format: "permitlab-experiment/1", capturedAt: new Date().toISOString(),
    identity, account, actors: { payer: payer.publicKey(), receiver, admin: admin.address,
      spender: spender.address }, rules, transactions, before, steps: [
      { amount: first, expected: "allow", observed: "allow", mode: "confirmed-testnet",
        credential: allowed.credential, hash: transactions.at(-1).hash, after },
      { amount: second, expected: "deny", observed: "deny", mode: "enforced-simulation",
        credential: denied.credential, ledger: sim.latestLedger, diagnostics, after: final },
    ] };
  const file = "experiment-" + account + ".json";
  await writeFile(file, json(report) + "\n", { flag: "wx" });
  console.log("Saved public observations to", file);
}

run().catch(error => {
  // Never dump SDK request objects, serialized auth entries or key material.
  console.error(String(error.message || error.name || "Execution error")
    .replace(/\bS[A-Z2-7]{55}\b/g, "[redacted]").slice(0, 130));
  console.error(error.stack?.split("\n").find(line => line.includes(".mjs:"))?.trim() ?? "");
  process.exitCode = 1;
});
