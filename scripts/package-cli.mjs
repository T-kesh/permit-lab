import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync, copyFileSync, globSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  rmSync, writeFileSync,
} from "node:fs";
import { isBuiltin } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
assert.match(revision, /^[0-9a-f]{40}$/);
const source = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
// Only the staged, self-contained CLI is publishable. The workspace stays private.
assert.equal(source.private, true);
const packageName = "permitlab";
assert.equal(source.name, packageName);
const distribution = `${packageName}-${source.version}.tgz`;
const repository = "https://github.com/T-kesh/permit-lab";
const temporary = mkdtempSync(join(tmpdir(), "permitlab-pack-"));
const stage = join(temporary, "package");
const consumer = join(temporary, "consumer");
const win = process.platform === "win32";
const tsc = join(root, "node_modules/typescript/bin/tsc");
const experiment = "scripts/deploy-testnet/experiment-CBOFPA4IUMLQ32G63HEX2TVOCHUTYFLWYETZ53FKJ7AOFB6T5KRAWV65.json";
const bin = "apps/cli/index.mjs";
const sdk = "packages/sdk/index.mjs";

function npm(args, cwd) {
  const options = { cwd, encoding: "utf8", windowsHide: true,
    env: { ...process.env, npm_config_cache: join(temporary, "npm-cache") } };
  const flags = ["--ignore-scripts", "--offline", "--no-audit", "--no-fund"];
  return win
    ? execFileSync(process.execPath, [join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"), ...args, ...flags], options)
    : execFileSync("npm", [...args, ...flags], options);
}

function copy(file, from = root, to = file) {
  const target = join(stage, to);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(from, file), target);
}

function licenses(inputs) {
  const modules = new Map();
  for (const file of Object.keys(inputs)) {
    const match = /^(.*\bnode_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file);
    if (!match || modules.has(match[1])) continue;
    const folder = resolve(root, match[1]);
    const { name, version, license } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    const notices = readdirSync(folder).filter(f => /^(licen[cs]e|notice|copying)(\..*)?$/i.test(f));
    const files = notices.map(f => readFileSync(join(folder, f), "utf8"));
    // The generated bindings' npm archive declares MIT but omits its upstream notice.
    if (name === "smart-account-kit-bindings" && version === "0.6.0" && !files.length) {
      files.push(readFileSync(join(root, "contracts/test-fixtures/README.md"), "utf8")
        .split("\nMIT License\n").map((text, i) => i === 1 ? "MIT License\n" + text : "").join(""));
    }
    assert.ok(name && license && files.some(s => s.trim()), `Missing license for ${match[1]}`);
    modules.set(match[1], `${name}@${version} (${license})\n${files.join("\n")}`);
  }
  const text = [...new Set(modules.values())].sort().join("\n\n");
  writeFileSync(join(stage, "THIRD_PARTY_NOTICES.txt"), text);
}

function declarations() {
  const out = join(temporary, "types");
  const config = join(temporary, "sdk.json");
  writeFileSync(config, JSON.stringify({
    extends: join(root, "tsconfig.json"), include: [join(root, "packages/sdk/index.ts")],
    compilerOptions: { emitDeclarationOnly: true, outDir: out, typeRoots: [join(root, "node_modules/@types")] },
  }));
  execFileSync(process.execPath, [tsc, "-p", config], { cwd: root, stdio: "inherit" });
  for (const file of globSync("packages/**/*.d.ts", { cwd: out })) {
    const target = join(stage, file);
    mkdirSync(dirname(target), { recursive: true });
    const types = readFileSync(join(out, file), "utf8")
      .replaceAll('.ts"', '.js"')
      .replaceAll('from "zod"', 'from "../vendor/zod/index.js"');
    writeFileSync(target, types);
  }
  // Spec is inferred from its Zod schema. Ship the matching declarations for offline consumers.
  const zod = join(root, "node_modules/zod");
  for (const file of ["index.d.ts", ...globSync("v4/**/*.d.ts", { cwd: zod })]) {
    copy(file, zod, join("packages/vendor/zod", file));
  }
}

async function bundle() {
  const { metafile } = await build({
    absWorkingDir: root,
    entryPoints: ["apps/cli/index.ts", "packages/sdk/index.ts", "scripts/deploy-testnet/proof.mjs",
      "scripts/deploy-testnet/verify-refs.mjs"],
    outdir: stage, outbase: ".", outExtension: { ".js": ".mjs" },
    platform: "node", target: "node24", format: "esm", bundle: true, metafile: true,
    legalComments: "inline", keepNames: true,
    banner: { js: 'import { createRequire as makeRequire } from "node:module"; const require = makeRequire(import.meta.url);' },
    define: { __PERMITLAB_COMMIT__: JSON.stringify(revision) },
  });
  for (const output of Object.values(metafile.outputs)) {
    for (const ref of output.imports) assert.ok(!ref.external || isBuiltin(ref.path), ref.path);
  }
  licenses(metafile.inputs);
  chmodSync(join(stage, bin), 0o755);
  for (const file of ["LICENSE", experiment, "examples/payment-account/permit.yaml",
    ...["corrected", "raised", "testnet", "seed-42"].map(id => `examples/regression-demo/${id}.json`)]) copy(file);
  copy("docs/cli-packaging.md", root, "README.md");
  writeFileSync(join(stage, "package.json"), JSON.stringify({
    name: packageName, version: source.version, license: "MIT",
    description: "Test Stellar smart account spending limits, compare signed runs and check evidence offline.",
    keywords: ["stellar", "soroban", "smart-accounts", "authorization", "regression-testing"],
    repository: { type: "git", url: `git+${repository}.git` },
    homepage: "https://permitlab.vercel.app/", bugs: { url: `${repository}/issues` },
    publishConfig: { access: "public", registry: "https://registry.npmjs.org/" },
    type: "module", engines: source.engines, bin: { permitlab: bin },
    exports: { ".": { types: "./packages/sdk/index.d.ts", import: "./" + sdk } },
    types: "./packages/sdk/index.d.ts", gitHead: revision,
  }, null, 2) + "\n");
}

function smoke(archive) {
  mkdirSync(consumer);
  writeFileSync(join(consumer, "package.json"), '{"private":true,"type":"module"}');
  npm(["install", "--no-save", archive], consumer);
  const options = { cwd: consumer, encoding: "utf8", windowsHide: true };
  const invoke = (...args) => win
    ? execFileSync("cmd.exe", ["/d", "/c", "node_modules\\.bin\\permitlab.cmd", ...args], options)
    : execFileSync("./node_modules/.bin/permitlab", args, options);
  const cli = (...args) => JSON.parse(invoke(...args, "--json"));
  const pkg = `node_modules/${packageName}/`;
  const manifest = JSON.parse(readFileSync(join(consumer, pkg, "package.json"), "utf8"));
  assert.equal(manifest.name, packageName);
  assert.equal(manifest.gitHead, revision);
  assert.equal(manifest.version, source.version);
  assert.equal(invoke("--version").trim(), source.version);
  assert.deepEqual(manifest.bin, { permitlab: bin });
  assert.equal(manifest.scripts, undefined);
  assert.equal(manifest.private, undefined);
  assert.equal(manifest.publishConfig.access, "public");
  assert.equal(manifest.publishConfig.registry, "https://registry.npmjs.org/");
  assert.equal(manifest.dependencies, undefined);
  assert.equal(manifest.devDependencies, undefined);
  assert.match(readFileSync(join(consumer, pkg, "README.md"), "utf8"), /npx permitlab demo/);
  assert.equal(cli("doctor").commit, revision);
  const demoResult = cli("demo");
  assert.equal(demoResult.offline, true);
  assert.equal(demoResult.regression.exitCode, 2);
  assert.equal(demoResult.correction.exitCode, 0);
  cli("init", "permit.yaml");
  assert.equal(cli("validate", "permit.yaml").spec.version, 1);
  assert.equal(cli("plan", "permit.yaml").requests.length, 2);
  const report = cli("test", "permit.yaml", "--recording", pkg + experiment, "--out", "report.json");
  assert.equal(report.origin, "recording");
  assert.deepEqual(report.results.map(r => r.verdict), ["PASS", "PASS"]);
  assert.equal(cli("verify", "report.json").integrity, true);
  const demo = pkg + "examples/regression-demo/";
  assert.equal(cli("diff", demo + "raised.json", demo + "corrected.json").exitCode, 0);
  writeFileSync(join(consumer, "consumer.mts"),
    `import { parseSpec, plan, type Spec } from "${packageName}";\n` +
    'import { readFileSync } from "node:fs";\n' +
    'const spec: Spec = parseSpec(readFileSync("permit.yaml", "utf8"));\n' +
    'if (plan(spec, "local").requests.length !== 2) throw Error("SDK plan failed");\n');
  execFileSync(process.execPath, ["consumer.mts"], options);
  execFileSync(process.execPath, [tsc, "--noEmit", "--strict", "--module", "nodenext",
    "--target", "es2023", "--types", "node", "--typeRoots", join(root, "node_modules/@types"),
    "consumer.mts"], { ...options, stdio: "inherit" });
}

try {
  await bundle();
  declarations();
  const [{ filename, files }] = JSON.parse(npm(["pack", "--json", "--pack-destination", temporary], stage));
  assert.equal(filename, distribution);
  for (const {path} of files) {
    assert.ok(["LICENSE","README.md","THIRD_PARTY_NOTICES.txt","package.json",experiment,
      "examples/payment-account/permit.yaml"].includes(path) ||
      /^examples\/regression-demo\/(corrected|raised|testnet|seed-42)\.json$/.test(path) ||
      /^(apps\/cli\/index|packages\/sdk\/index|scripts\/deploy-testnet\/(proof|verify-refs))\.mjs(\.LEGAL\.txt)?$/.test(path) ||
      /^packages\/[\w./-]+\.d\.ts$/.test(path), `Unexpected distribution file: ${path}`);
  }
  const archive = join(temporary, filename);
  smoke(archive);
  mkdirSync(join(root, "dist"), { recursive: true });
  copyFileSync(archive, join(root, "dist", distribution));
  console.log(`Verified offline CLI and SDK installation from dist/${distribution} at ${revision}`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
