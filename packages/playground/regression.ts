import type { Report } from "../evidence/index.ts";

const cli = "permitlab-cli-0.1.0.tgz";
const runner = "permitlab-local-0.1.0-linux-x64";
// v0.1.0 release SHA256SUMS.txt. Do not trust a replacement manifest fetched
// from the same location as the binaries when executing the generated job.
const cliDigest = "8258b56365af86fc8bc786056d174dfb0fe9a3ed0a629f5fcda9871ec2d02b20";
const runnerDigest = "4d80862c5880b19553564c84871219f4a97fcaca495fefea92bcbfc03a448dd1";

function workflow(limit: string) {
  if (!/^[1-9][0-9]{0,7}$/.test(limit)) throw new Error("Invalid fixture cap.");
  return `name: PermitLab spending check
on:
  workflow_dispatch:
  pull_request:
    paths:
      - permit.yaml
      - evidence.json
      - .github/workflows/permitlab.yml
permissions:
  contents: read
jobs:
  spending:
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    env:
      FIXTURE_LIMIT: "${limit}" # stroops
    steps:
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803
        with:
          persist-credentials: false
      - uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38
        with:
          node-version: 24.22.1
          package-manager-cache: false
      - name: Check release files and rerun signed local payments
        shell: bash
        run: |
          set -euo pipefail
          cd "$(mktemp -d)"
          release=https://github.com/T-kesh/permit-lab/releases/download/v0.1.0
          for file in ${cli} ${runner}.tar.gz; do
            curl --fail --silent --show-error --location --proto '=https' "$release/$file" -o "$file"
          done
          sha256sum --check --strict <<'CHECKSUMS'
          ${cliDigest}  ${cli}
          ${runnerDigest}  ${runner}.tar.gz
          CHECKSUMS
          tar -xzf ${cli}
          tar -xzf ${runner}.tar.gz
          cli=package/apps/cli/index.mjs
          node "$cli" verify "$GITHUB_WORKSPACE/evidence.json"
          status=0
          node "$cli" test "$GITHUB_WORKSPACE/permit.yaml" --runner "$PWD/${runner}/permitlab-local" --fixture-limit "$FIXTURE_LIMIT" --out current.json || status=$?
          if [[ $status != 0 && $status != 2 ]]; then exit "$status"; fi
          node "$cli" diff "$GITHUB_WORKSPACE/evidence.json" current.json
          exit "$status"
`;
}

function readme(report: Report) {
  const outcome = report.results.some((r) => r.verdict === "FAIL")
    ? "The recording contains a mismatch. Expect the unchanged check to fail with exit 2."
    : "All recorded checks passed. Expect the unchanged check to pass with exit 0.";
  return `# PermitLab spending check

This export contains a signed local Soroban test recording. The account uses
a local test asset with seven decimal places. The network field names the
Stellar asset reference. Testnet execution is disabled in this specification.

## Run the check in GitHub Actions

1. Review the files. Copy permit.yaml, evidence.json and the hidden
   .github/workflows/permitlab.yml into a repository at its root.
2. Commit the files on the default branch. In Actions, open PermitLab spending
   check and select Run workflow. Pull requests touching these files also run it.
3. The workflow verifies the recorded evidence, reruns the sequence and compares
   the reports. ${outcome}

## Check the correction

The wallet cap is ${report.fixtureLimit} stroops. Set FIXTURE_LIMIT to
"${report.spec.limit}" in the workflow to match the declared budget.
Keep the original permit.yaml and evidence.json unchanged. If the cap already
matches, the same value repeats the control. One XLM equals 10,000,000 stroops.
For a different payment sequence or budget, export a new set of files.

For a local run, install the [v0.1.0 CLI and Ubuntu 24.04 x64 runner](https://github.com/T-kesh/permit-lab/releases/tag/v0.1.0)
and check the release digests in the workflow. Run each command separately.

~~~sh
npm exec --offline -- permitlab verify evidence.json
npm exec --offline -- permitlab test permit.yaml --runner /absolute/path/to/permitlab-local --fixture-limit ${report.fixtureLimit} --out current.json
npm exec --offline -- permitlab diff evidence.json current.json
~~~

Use a new output filename for each run. Exit 1 indicates a setup or execution
error. Exit 3 means coverage is incomplete or incompatible. A digest verifies
file consistency and cannot authenticate who produced a report. No wallet keys
are needed. This workflow tests the isolated fixture only. Require independent
review of changes to the workflow, specification and recorded evidence before
using the outcome for a release decision.
`;
}

export function regressionZip(yaml: string, report: Report): Uint8Array<ArrayBuffer> {
  return zip({
    "permit.yaml": yaml,
    "evidence.json": `${JSON.stringify(report, null, 2)}\n`,
    "README.md": readme(report),
    ".github/workflows/permitlab.yml": workflow(report.fixtureLimit),
  });
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// ZIP STORE, fixed member paths and deterministic DOS date (1980-01-01).
// All four small files are already available, so sizes and CRCs precede data.
function zip(files: Record<string, string>) {
  const utf8 = new TextEncoder();
  const entries = Object.entries(files).map(([name, text]) => {
    const data = utf8.encode(text);
    return { name: utf8.encode(name), data, crc: crc32(data), offset: 0 };
  });
  const size = entries.reduce((n, e) => n + 30 + 46 + 2 * e.name.length + e.data.length, 22);
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let cursor = 0;
  function u16(value: number) {
    view.setUint16(cursor, value, true);
    cursor += 2;
  }
  function u32(value: number) {
    view.setUint32(cursor, value, true);
    cursor += 4;
  }
  function append(part: Uint8Array) {
    bytes.set(part, cursor);
    cursor += part.length;
  }
  function header(entry: (typeof entries)[number]) {
    u16(20);
    u16(0x800); // UTF-8
    u16(0); // stored
    u16(0);
    u16(0x21);
    u32(entry.crc);
    u32(entry.data.length);
    u32(entry.data.length);
    u16(entry.name.length);
    u16(0);
  }
  for (const entry of entries) {
    entry.offset = cursor;
    u32(0x04034b50);
    header(entry);
    append(entry.name);
    append(entry.data);
  }
  const directory = cursor;
  for (const entry of entries) {
    u32(0x02014b50);
    u16(20);
    header(entry);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(entry.offset);
    append(entry.name);
  }
  const length = cursor - directory;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(entries.length);
  u16(entries.length);
  u32(length);
  u32(directory);
  u16(0);
  return bytes;
}
