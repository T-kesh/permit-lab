import { execFileSync } from "node:child_process";
import { open, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Command, CommanderError } from "commander";
import manifest from "../../package.json" with { type: "json" };
import {
  compare,
  createReport,
  digest,
  exitCode,
  experiment,
  generate,
  inspectAccount,
  localAdapter,
  parseSpec,
  plan,
  type Report,
  readExperiment,
  testnetAdapter,
  verifyReport,
} from "../../packages/sdk/index.ts";
import { describeDemo, replayDemo } from "./demo.ts";
import { diagnose } from "./doctor.ts";

declare const __PERMITLAB_COMMIT__: string;
function revision() {
  return typeof __PERMITLAB_COMMIT__ !== "undefined"
    ? __PERMITLAB_COMMIT__
    : execFileSync("git", ["rev-parse", "HEAD"], {
        cwd: fileURLToPath(new URL("../../", import.meta.url)),
        encoding: "utf8",
      }).trim();
}
async function read(path: string | URL, max = 262144) {
  const file = await open(path, "r");
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > max)
      throw new Error(`Expected a regular file of at most ${max} bytes.`);
    const bytes = Buffer.alloc(max + 1);
    const { bytesRead } = await file.read(bytes);
    if (bytesRead !== stat.size) throw new Error("File changed or incomplete.");
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, bytesRead));
  } finally {
    await file.close();
  }
}

function summary(report: Report) {
  return [
    `${report.origin} · ${report.run.identity.account}`,
    ...report.results.map(
      (r) => `${r.verdict}  ${r.id}  ${r.observation?.mode ?? "unconfirmed"}  ${r.reason}`,
    ),
    `SHA-256  ${report.hash}`,
  ].join("\n");
}
type Options = {
  seed?: string;
  runner?: string;
  fixtureLimit?: string;
  out?: string;
  recording?: string;
  testnet?: boolean;
  writeTestnet?: boolean;
};
const printable = (value: unknown) => JSON.stringify(value, null, 2);
export async function main(argv: string[], write: (line: string) => void): Promise<number> {
  let code = 0;
  const json = argv.includes("--json");
  const show = (data: unknown, human?: string) =>
    write(json ? JSON.stringify(data) : (human ?? printable(data)));
  const root = new Command()
    .name("permitlab")
    .version(manifest.version)
    .description("Test Stellar smart account permissions.")
    .option("--json", "Print a machine-readable result")
    .exitOverride()
    .configureOutput({ writeOut: (s) => write(s.trimEnd()), writeErr: () => {} });
  root
    .command("demo")
    .description("Replay a signed spending-limit regression and its fix offline")
    .addHelpText(
      "after",
      "\nChecks two bundled reports. Expect diff exits 2 then 0. No wallet, runner or network required.",
    )
    .action(async () => {
      const recordings = new URL("../../examples/regression-demo/", import.meta.url);
      const load = async (file: string) => {
        try {
          return await read(new URL(file, recordings));
        } catch {
          throw new Error(
            `Missing or unreadable demo report ${file}. Reinstall the CLI or rebuild from source.`,
          );
        }
      };
      const demo = await replayDemo(await load("corrected.json"), await load("raised.json"));
      const symbols = process.stdout.isTTY && process.env.TERM !== "dumb" && !process.env.NO_COLOR;
      show(demo, json ? undefined : describeDemo(demo, symbols));
    });
  root
    .command("init <destination>")
    .description("Create a payment specification without overwriting files")
    .action(async (path: string) => {
      await writeFile(
        path,
        await read(new URL("../../examples/payment-account/permit.yaml", import.meta.url)),
        { flag: "wx" },
      );
      show({ path }, `Created ${path}`);
    });
  root
    .command("validate <file>")
    .description("Validate a YAML or JSON specification")
    .action(async (path: string) => {
      const spec = parseSpec(await read(path, 65536));
      const specHash = await digest(spec);
      show(
        { specHash, spec },
        `Valid PermitSpec v1 · ${spec.steps.length} steps\nSHA-256  ${specHash}`,
      );
    });
  root
    .command("inspect <account>")
    .description("Read Testnet rules 0 and 1 without signing")
    .action(async (account: string) => {
      show(await inspectAccount(account));
    });
  for (const name of ["plan", "test"]) {
    const cmd = root
      .command(`${name} <file>`)
      .description(
        name === "plan"
          ? "Preview ordered requests without execution"
          : "Run a local fixture, replay a recording or opt into Testnet",
      )
      .option("--seed <uint32>", "Replace steps with generated local boundary checks")
      .option("--testnet", "Select the fixed two-step Testnet fixture");
    if (name === "test")
      cmd
        .option("--runner <path>", "Trusted absolute local binary, or wsl:/path")
        .option(
          "--fixture-limit <stroops>",
          "Local cap independent of PermitSpec (default 50000000)",
        )
        .option("--recording <file>", "Evaluate a saved experiment without signing")
        .option("--write-testnet", "Allow a new isolated Testnet fixture with --testnet")
        .option("--out <file>", "Write a new report without overwriting an existing file");
    cmd.action(async (path: string, options: Options) => {
      const { testnet, writeTestnet, recording, runner, fixtureLimit, out } = options;
      const online = Boolean(testnet || recording);
      if (
        (recording && (testnet || writeTestnet)) ||
        (online && (runner || fixtureLimit || options.seed !== undefined))
      )
        throw new Error("Select a single execution mode.");
      if (
        name === "test" &&
        (Boolean(testnet) !== Boolean(writeTestnet) ||
          (writeTestnet && (process.env.CI || process.env.GITHUB_ACTIONS)))
      )
        throw new Error("Testnet writes require --testnet --write-testnet outside CI.");
      const input = parseSpec(await read(path, 65536));
      if (options.seed !== undefined && !/^(0|[1-9]\d{0,9})$/.test(options.seed))
        throw new Error("Expected an unsigned integer seed.");
      const seed = options.seed === undefined ? null : Number(options.seed);
      const spec = seed === null ? input : generate(input, seed);
      const { requests, unsupported } = plan(spec, online ? "testnet" : "local");
      if (unsupported || name === "plan") {
        show(
          { requests, unsupported, specHash: await digest(spec), seed },
          unsupported ??
            spec.steps
              .map(
                (s) =>
                  `${s.id}  ${s.actor} · ${s.action} ${s.amount} stroops · expect ${s.expected}`,
              )
              .join("\n"),
        );
        code = unsupported ? 3 : 0;
        return;
      }
      const commit = revision();
      const cap = fixtureLimit ?? "50000000";
      const capture = recording ? await readExperiment(recording) : null;
      const run =
        capture?.run ??
        (await (testnet ? testnetAdapter(true) : localAdapter(cap, runner)).execute(requests));
      const capturedAt = capture?.capturedAt ?? new Date().toISOString();
      const report = await createReport({
        spec,
        run,
        seed,
        fixtureLimit: cap,
        commit,
        capturedAt,
        origin: recording ? "recording" : testnet ? "testnet" : "local",
      });
      if (out) await writeFile(out, `${printable(report)}\n`, { flag: "wx" });
      show(report, summary(report));
      code = exitCode(report.results.map((r) => r.verdict));
    });
  }
  root
    .command("verify <file>")
    .description("Check the report digest and recompute each verdict")
    .option(
      "--references <experiment>",
      "Retrieve confirmed Testnet transactions and match the raw recording",
    )
    .action(async (path: string, { references }: { references?: string }) => {
      const report = await verifyReport(await read(path));
      if (references) {
        if (report.environment !== "testnet")
          throw new Error("Local reports have no network transactions.");
        const verified = await experiment(references, true);
        if ((await digest(verified)) !== (await digest(report.run)))
          throw new Error("Transaction references do not match this report.");
      }
      show(
        { hash: report.hash, integrity: true, networkChecked: Boolean(references) },
        `Report integrity and verdicts verified. ${references ? "Confirmed transactions matched. Simulation and snapshots remain unverified." : "No network check performed."}\n${report.hash}`,
      );
    });
  root
    .command("report <file>")
    .description("Display a verified report")
    .action(async (path: string) => {
      const report = await verifyReport(await read(path));
      show(report, summary(report));
    });
  root
    .command("diff <baseline> <candidate>")
    .description("Compare two verified reports")
    .action(async (a: string, b: string) => {
      const result = compare(await verifyReport(await read(a)), await verifyReport(await read(b)));
      code = result.exitCode;
      show(
        result,
        [
          result.compatible ? "Compatible runs" : "Incompatible runs",
          ...result.warnings,
          ...result.changes.map((c) => `${c.id}  ${c.kind}  ${c.detail}`),
          `Exit ${code}`,
        ].join("\n"),
      );
    });
  root
    .command("doctor")
    .description("Check runtime and runner setup offline without executing the runner")
    .option("--runner <path>", "Check a trusted absolute local path or wsl:/path on Windows")
    .action(async ({ runner }: Options) => {
      const info = await diagnose(
        typeof __PERMITLAB_COMMIT__ === "undefined" ? undefined : __PERMITLAB_COMMIT__,
        runner,
      );
      code = info.details.exitCode;
      show(info.details, info.text);
    });
  try {
    await root.parseAsync(argv, { from: "user" });
    return code;
  } catch (e) {
    if (e instanceof CommanderError && e.exitCode === 0) return 0;
    const message = e instanceof Error ? e.message : "Execution failed";
    code =
      e instanceof Error &&
      (e.name === "HistoryUnavailable" ||
        ("code" in e && e.code === "UNSUPPORTED") ||
        e.constructor.name === "HistoryUnavailable")
        ? 3
        : 1;
    show({
      error: message
        .replace(/S[A-Z2-7]{55}/g, "[redacted]")
        .replace(/\p{Cc}/gu, " ")
        .slice(0, 520),
      exitCode: code,
    });
    return code;
  }
}
