import { execFile } from "node:child_process";
import { constants, copyFile, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import type { ExecutionAdapter, Request, Run } from "../shared/index.ts";

const proof = fileURLToPath(new URL("../../scripts/deploy-testnet/", import.meta.url));
const integer = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,38})$/)
  .refine(
    (x) => x.length < 39 || (x.length === 39 && x <= "170141183460469231731687303715884105727"),
  );
const state = z.strictObject({ wallet: integer, recipient: integer, spent: integer });
const contract = z.string().regex(/^C[A-Z2-7]{55}$/);
const key = z.string().regex(/^[a-f0-9]{64}$/);
const output = z.strictObject({
  identity: z.strictObject({
    account: contract,
    policy: contract,
    verifier: contract,
    token: contract,
    recipient: z.string().regex(/^[CG][A-Z2-7]{55}$/),
    admin: key,
    spender: key,
    protocol: z.literal(30),
    hashes: z.strictObject({
      account: z.literal("c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1"),
      policy: z.literal("9bc17db0a804d6c82231a268c43bac1413650ea92cac0022e0d0a3b66ddc8189"),
      verifier: z.literal("60e8798db610bdaf3370d39ebda56ee1dc2c15ce1c3a9e28b528bfa24a06b477"),
    }),
  }),
  steps: z
    .array(
      z.strictObject({
        amount: integer,
        observed: z.enum(["allow", "deny"]),
        code: z.literal(3221).nullable(),
        before: state,
        after: state,
        ledger: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(64),
});

function invoke(
  bin: string,
  args: string[],
  input: string,
  cwd: string,
  timeout: number,
  isolated = false,
) {
  return new Promise<string>((accept, reject) => {
    const p = execFile(
      bin,
      args,
      {
        cwd,
        timeout,
        windowsHide: true,
        maxBuffer: isolated ? 32768 : 262144,
        encoding: "utf8",
        ...(isolated
          ? {
              killSignal: "SIGKILL" as const,
              env: process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {},
            }
          : {}),
      },
      (error, stdout, stderr) => {
        if (!error) return accept(stdout);
        // Retain transaction IDs for reconciliation, never dump SDK diagnostics or process arguments.
        const refs = stderr.match(/submitting [a-f0-9]{64}/g) ?? [];
        reject(
          new Error(
            `Runner failed (${error.code ?? "timeout"}). ${refs.length ? `Check these submissions before retrying: ${refs.join(", ")}` : "Check installation, funding and execution preconditions."}`,
          ),
        );
      },
    );
    p.stdin?.on("error", () => {
      /* execFile handles startup failures */
    });
    p.stdin?.end(input);
  });
}

function checkSequence(requests: readonly Request[]) {
  if (
    requests.length < 1 ||
    requests.length > 64 ||
    requests.some(
      (r) =>
        r.actor !== "spender" ||
        r.action !== "transfer" ||
        !integer.safeParse(r.amount).success ||
        r.amount === "0",
    )
  ) {
    throw new Error("Expected 1 to 64 positive spender transfers");
  }
}

// Only the repository source and its tsc build have a sibling Rust project.
// Never discover an executable under the caller's working directory.
export function repositoryRunner(moduleUrl: string): string {
  const url = new URL(moduleUrl);
  const root = url.pathname.endsWith("/packages/stellar-adapter/index.ts")
    ? "../../"
    : url.pathname.endsWith("/dist/packages/stellar-adapter/index.js")
      ? "../../../"
      : null;
  if (!root || url.protocol !== "file:") {
    throw new Error("Supply a trusted absolute --runner path for local execution.");
  }
  const binary = process.platform === "win32" ? "permitlab-local.exe" : "permitlab-local";
  return fileURLToPath(new URL(`${root}runners/soroban-local/target/debug/${binary}`, url));
}

function wslLauncher(): string {
  const system = process.env.SystemRoot;
  if (process.platform !== "win32" || !system || !isAbsolute(system)) {
    throw new Error("WSL execution requires Windows and an absolute system root.");
  }
  return join(system, "System32", "wsl.exe");
}

export function localAdapter(
  limit: string,
  runner = repositoryRunner(import.meta.url),
): ExecutionAdapter {
  return hostAdapter(limit, runner, false);
}

// The Playground passes a fixed deployment path. Its child gets no application
// secrets, a smaller output budget and a hard deadline. No shell is involved.
export function playgroundAdapter(limit: string, runner: string): ExecutionAdapter {
  return hostAdapter(limit, runner, true);
}

function hostAdapter(limit: string, runner: string, isolated: boolean): ExecutionAdapter {
  if (!integer.safeParse(limit).success || limit === "0")
    throw new Error("Invalid local fixture cap");
  const wsl = runner.startsWith("wsl:/");
  const path = wsl ? runner.slice(4) : runner;
  if (!(wsl || isAbsolute(path)) || /[\r\n\0]/.test(path))
    throw new Error("Choose an absolute trusted runner path");
  return {
    environment: "local",
    async execute(requests) {
      checkSequence(requests);
      const input = JSON.stringify({ limit, amounts: requests.map((r) => r.amount) });
      const raw = await invoke(
        wsl ? wslLauncher() : path,
        wsl ? ["-d", "Ubuntu-24.04", "--exec", path] : [],
        input,
        process.cwd(),
        isolated ? (wsl ? 14000 : 6000) : 120000,
        isolated,
      );
      const run = output.parse(JSON.parse(raw));
      if (
        run.steps.length !== requests.length ||
        run.steps.some((step, i) => step.amount !== requests[i]?.amount)
      )
        throw new Error("Runner returned a different sequence");
      return {
        identity: run.identity,
        steps: run.steps.map((s) => ({ ...s, mode: "local" as const })),
      };
    },
  };
}

const readback = z.object({
  account: contract,
  actors: z.object({ admin: z.string(), spender: z.string(), receiver: z.string() }),
  identity: z.object({
    policy: contract,
    verifier: contract,
    token: contract,
    protocol: z.literal(30),
    pins: z.object({ account: key, policy: key, verifier: key }),
  }),
  transactions: z.array(z.object({ ledger: z.number() })),
  before: snapshot(),
  steps: z.array(
    z.object({
      amount: integer,
      after: snapshot(),
      ledger: z.number().optional(),
      hash: key.optional(),
    }),
  ),
});
function snapshot() {
  return z
    .object({
      wallet: integer,
      recipient: integer,
      policy: z.object({ cached_total_spent: integer }),
    })
    .transform((v) => ({
      wallet: v.wallet,
      recipient: v.recipient,
      spent: v.policy.cached_total_spent,
    }));
}

export async function experiment(path: string, verifyNetwork = false): Promise<Run> {
  return (await readExperiment(path, verifyNetwork)).run;
}

export async function readExperiment(
  path: string,
  verifyNetwork = false,
): Promise<{ capturedAt: string; run: Run }> {
  const checker = await import(pathToFileURL(join(proof, "verify-refs.mjs")).href);
  const raw: unknown = await checker.loadReport(path);
  const { capturedAt } = z.object({ capturedAt: z.iso.datetime() }).parse(raw);
  if (verifyNetwork) await checker.verifyReferences(raw);
  else checker.validateReport(raw);
  const { account, actors, identity, transactions, before, steps } = readback.parse(raw);
  const [a, b] = steps;
  const payment = transactions[4];
  if (!a?.hash || !b?.ledger || !payment) throw new Error("Missing Testnet reference");
  return {
    capturedAt,
    run: {
      identity: {
        account,
        admin: actors.admin,
        spender: actors.spender,
        recipient: actors.receiver,
        token: identity.token,
        policy: identity.policy,
        verifier: identity.verifier,
        protocol: identity.protocol,
        hashes: identity.pins,
      },
      steps: [
        {
          amount: a.amount,
          observed: "allow",
          code: null,
          before,
          after: a.after,
          mode: "confirmed-testnet",
          ledger: payment.ledger,
          hash: a.hash,
        },
        {
          amount: b.amount,
          observed: "deny",
          code: 3221,
          before: a.after,
          after: b.after,
          mode: "enforced-simulation",
          ledger: b.ledger,
        },
      ],
    },
  };
}

export function testnetAdapter(write: boolean): ExecutionAdapter {
  return {
    environment: "testnet",
    async execute(requests) {
      if (write !== true || process.env.CI || process.env.GITHUB_ACTIONS)
        throw new Error("Explicit Testnet opt-in outside CI is required");
      checkSequence(requests);
      if (requests.map((r) => r.amount).join(",") !== "20000000,30000001")
        throw new Error("Unsupported Testnet sequence");
      const dir = await mkdtemp(join(tmpdir(), "permitlab-"));
      try {
        await invoke(
          process.execPath,
          [join(proof, "proof.mjs"), "--write-testnet"],
          "",
          dir,
          600000,
        );
        const [file] = await readdir(dir);
        if (!file || !/^experiment-C[A-Z2-7]{55}\.json$/.test(file))
          throw new Error("Missing Testnet observations");
        const path = join(dir, file);

        // Keep the public record available for independent transaction verification.
        await copyFile(path, resolve(file), constants.COPYFILE_EXCL);
        return await experiment(resolve(file), true);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}
