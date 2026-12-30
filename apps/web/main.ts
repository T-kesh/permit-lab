import sample from "../../examples/payment-account/permit.yaml";
import fixed from "../../examples/regression-demo/corrected.json";
import raised from "../../examples/regression-demo/raised.json";
import seeded from "../../examples/regression-demo/seed-42.json";
import recorded from "../../examples/regression-demo/testnet.json";
import { evaluate, plan } from "../../packages/engine/index.ts";
import { type Report, verifyReport } from "../../packages/evidence/index.ts";
import { compare } from "../../packages/reporting/index.ts";
import { canonical, digest, parseSpec, type Spec } from "../../packages/spec/index.ts";
import { mountPlayground, playgroundPage } from "./playground.ts";
import { glyph, reportBarcode } from "./visuals.ts";

const root = document.querySelector<HTMLDivElement>("#app") as HTMLDivElement;
const repo = "https://github.com/T-kesh/permit-lab";
const npmPackage = "https://www.npmjs.com/package/permitlab";
const installCli = "npm install --save-exact permitlab@0.1.1";
const runnerSetup = `${repo}/tree/v0.1.0/runners/soroban-local`;
const esc = (s: unknown) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const mono = (s: unknown) => `<code>${esc(s)}</code>`;
const money = (s: string) =>
  `${BigInt(s) / 10000000n}.${s.padStart(7, "0").slice(-7)}`.replace(/0+$/, "").replace(/\.$/, "");
const brand = `<a class="brand" href="#home"><img alt="" src="./mark.svg" width="31" height="31">PermitLab</a>`;
const nav = {
  run: "Test run",
  spec: "PermitSpec",
  inspect: "Inspector",
  compare: "Compare",
  evidence: "Evidence",
  guide: "Guide",
  playground: "Playground",
};
const paths = [
  "M3 5h18M3 12h18M3 19h18M7 3v4m10 3v4M9 17v4",
  "M8 3H4v18h4m8-18h4v18h-4M11 8h3m-3 5h3",
  "M19 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M17 16l5 6",
  "M3 7h17l-4-4m5 14H4l4 4",
  "M12 2l9 4v6q0 6-9 10-9-4-9-10V6ZM8 12l3 3 5-6",
  "M12 6Q7 2 2 5v15q5-3 10 1 5-4 10-1V5q-5-3-10 1v15",
];
const icon = (i: number) =>
  `<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[i]}"/></svg>`;
const reports: Report[] = [];
const fresh = new Set<Report>();
let trialNumber = 0;
const names = ["Recorded Testnet", "Corrected cap", "Raised cap", "Seed 42"];
let selected = 0,
  base = 1,
  candidate = 2,
  draft = sample,
  filter = "all",
  view = "home",
  generation = 0;
const get = (i: number) => reports[i];
const q = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const btn = (id: string, title: string, primary = false) =>
  `<button id="${id}" class="${primary ? "primary" : ""}">${id === "save" || id === "export" ? glyph("download") : id === "copyhash" ? glyph("copy") : ""}${title}</button>`;
const on = (id: string, fn: () => void) => q(id)?.addEventListener("click", fn);
const status = '<p id="feedback" role="status" aria-live="polite"></p>';
function feedback(message: string, error = false) {
  const el = q("feedback");
  if (!el) return;
  el.className = error ? "problem" : "ok";
  el.textContent = message;
}
const pill = (result: string) =>
  `<span class="verdict ${result === "PASS" ? "ok" : result === "FAIL" ? "problem" : "wait"}">${result === "PASS" ? "✓ " : result === "FAIL" ? "× " : ""}${esc(result)}</span>`;
function field(id: string, label: string, value: number) {
  const prompt =
    value < 0
      ? `<option value="-1" selected disabled>Choose a ${label.toLowerCase()}</option>`
      : "";
  return `<label>${label}<select id="${id}">${prompt}${reports.map((_, i) => `<option ${value === i ? "selected" : ""} value="${i}">${esc(names[i])}</option>`).join("")}</select></label>`;
}
const file = (id: string, label: string, accept = ".json") =>
  `<label class="file">${glyph("upload")}${label}<input type="file" id="${id}" accept="${accept}"></label>`;
const pair = (key: string, value: unknown) =>
  `<div class="pair"><dt>${esc(key)}</dt><dd>${mono(value)}</dd></div>`;
const reportSource = (index: number) =>
  fresh.has(get(index)) ? "Playground" : index > 3 ? "Imported" : "Recorded";
const runSource = (r: Report) =>
  `${reportSource(selected)} ${selected > 3 ? "report" : "example"} · ${r.environment === "local" ? "Local Soroban (test asset in XLM units)" : "Stellar Testnet"} · ${new Date(r.capturedAt).toISOString().slice(0, 10)} UTC`;
let previewIndex = 0;
const prettyMode = (mode?: string) =>
  ({
    local: "Local Soroban",
    "enforced-simulation": "Enforced simulation",
    "confirmed-testnet": "Confirmed on Testnet",
  })[mode as "local" | "confirmed-testnet" | "enforced-simulation"] ?? "Incomplete";

function codeExcerpt() {
  const lines = sample.trimEnd().split(/\r?\n/);
  return lines
    .map((line, i) => {
      if (!/^(limit:|steps:| {2}- id:| {4}amount:| {4}expected:)/.test(line)) return "";
      const k = line.indexOf(":") + 1;
      return `<div><span>${i + 1}</span><code>${esc(line.slice(0, k))}<b>${esc(line.slice(k))}</b></code></div>`;
    })
    .join("");
}
function previewBody() {
  const r = get(previewIndex);
  const denied = r.run.steps[1].observed === "deny";
  return `<div class="example-grid">
 <section class="codebox"><div class="pane-heading">${glyph("file")}permit.yaml <a href="#spec">Edit spec</a></div><div class="excerpt" aria-label="Excerpt of payment specification">${codeExcerpt()}</div></section>
 <section class="output"><div class="pane-heading">${glyph("run")}Test results <span class="count">${r.results.filter((s) => s.verdict === "PASS").length} of ${r.results.length} passed</span></div>
 ${r.results.map((s, i) => `<div class="event"><span class="symbol ${s.verdict === "PASS" ? "success" : "failure"}">${glyph(s.verdict === "PASS" ? "check" : "cross", 15)}</span><div><strong>${money(r.run.steps[i].amount)} XLM</strong> <small>${prettyMode(s.observation?.mode)}</small></div><span class="decision">${s.observation?.observed === "allow" ? "Allowed" : "Denied"}</span></div>`).join("")}
 <div class="insight ${denied ? "" : "failure"}">${denied ? "The test passed. The account blocked the second payment, which would have put the bot 0.0000001 XLM over budget." : "The test failed. With a 6 XLM limit, the account allowed both payments. The bot spent 5.0000001 XLM."}</div>
 </section></div><div class="panel-foot"><span>${glyph("history", 16)}Recorded ${r.environment === "local" ? "locally" : "on Stellar Testnet"} · <time>${esc(r.capturedAt.slice(0, 10))}</time></span><a id="details" href="#run">Inspect this run</a></div>`;
}
let payment = 1;

function receipt(r: Report) {
  const step = r.run.steps[payment];
  const result = r.results[payment];
  const prefix = r.hash.slice(0, 8);
  const row = (label: string, value: string) =>
    `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
  const xlm = (value: string) => `${money(value)} XLM`;
  const failed = result.verdict === "FAIL";
  return `<div class="printout${failed ? " over-budget" : ""}">
    <div class="slip-heading"><b>PermitLab</b>Test receipt</div>
    <div class="slip-meta"><time>${esc(r.capturedAt.slice(0, 10))}</time><span>${r.environment === "local" ? "Local Soroban" : "Stellar Testnet"}</span></div>
    <dl class="slip-amounts">
      ${row("Bot budget", xlm(r.spec.limit))}
      ${row("Wallet limit", xlm(r.fixtureLimit))}
      ${row("Already spent", xlm(step.before.spent))}
      ${row("Request", xlm(step.amount))}
    </dl>
    <dl class="slip-checks">
      ${row("Expected", result.expected)}
      ${row("Wallet decision", step.observed)}
    </dl>
    <div class="slip-mode">${step.mode === "local" ? `Total spent · <span${failed ? ' class="excess-value"' : ""}>${xlm(step.after.spent)}</span>` : prettyMode(step.mode)}</div>
    <div class="slip-foot">
      <div class="report-id">${reportBarcode(prefix)}<span>Report ${esc(prefix)}</span></div>
      <strong class="stamp ${result.verdict === "PASS" ? "success" : "failure"}">${esc(result.verdict)}</strong>
    </div>
  </div>`;
}

// All three recordings use the same intended budget and ordered payments.
// Read the account's actual limit and decision from the selected report.
function replay() {
  const r = get(previewIndex);
  const step = r.run.steps[payment];
  const allowed = step.observed === "allow";
  const total = BigInt(step.before.spent) + BigInt(step.amount);
  const excess = total - BigInt(r.spec.limit);
  const spent = money(step.after.spent);
  const unspent = BigInt(r.spec.limit) - BigInt(step.after.spent);
  const remaining = money(String(unspent > 0n ? unspent : 0n));
  const reason =
    excess > 0n
      ? allowed
        ? `Test failed. The bot spent ${spent} XLM, one stroop over budget.`
        : `Only ${remaining} XLM left. The wallet denied the payment as expected, so the test passes.`
      : `${spent} XLM spent. The bot has ${remaining} XLM left to spend.`;
  return {
    source: r.environment === "local" ? "Local replay" : "Testnet replay",
    switchLabel: previewIndex === 2 ? "Restore 5 XLM limit" : "Try 6 XLM limit",
    decision: `<strong>${allowed ? "Allowed" : "Denied"} · ${prettyMode(step.mode)}</strong><span>${reason}</span>`,
  };
}

function landing() {
  const run = get(previewIndex);
  const frame = replay();
  return `<div class="home"><header><div class="wrap">${brand}
 <nav><a href="#demo">Example</a><a href="#workflow">How it works</a><a href="#guide">Documentation</a><a href="${repo}">GitHub</a></nav>
 <div class="home-tools"><a class="button guide-link" href="#run">Open Studio</a><a class="button ink" href="#playground">${glyph("lab")}Try playground</a></div></div></header>
 <main>
 <section class="intro">
 <div class="wrap"><div class="pitch">
 <h1>Test the limits<br><em>of your wallet.</em></h1>
 <p>PermitLab helps Stellar wallet developers test spending limits. See what happens when a bot tries to spend one stroop too much.</p>
 <div class="actions"><button class="button ink" id="launch-tour" aria-controls="walkthrough">${glyph("play", 18)}Walk me through it</button><button class="button guide-link" id="switch-limit" aria-controls="receipt decision">${frame.switchLabel}</button></div>
 <div class="entry-links"><a id="recorded" href="#run">Open recorded run</a><a href="#guide">Test my wallet</a></div>
 </div></div>
 <div class="printer">
   <img width="1254" height="1254" alt="" fetchpriority="high" src="./printer.webp">
   <div class="imprint" aria-hidden="true">PermitLab</div>
   <section id="receipt" aria-label="Recorded payment test receipt">${receipt(run)}</section>
 </div>
 </section>
 <section class="playback" aria-label="Replay a recorded spending test"><div class="wrap">
 <div class="replay-label">${glyph("history", 19)}<span id="replay-source">${frame.source}</span></div>
 <div class="amounts" role="group" aria-label="View a recorded payment">${run.run.steps.map((step, i) => `<button data-payment="${i}" aria-pressed="${payment === i}">${money(step.amount)} XLM</button>`).join("")}</div>
 <div id="decision" role="status">${frame.decision}</div>
 <a id="quickstart" class="button" href="#guide">${glyph("book")}Read quickstart</a>
 </div></section>
 <section id="demo" class="demo wrap" aria-label="Recorded payment example">
 <div class="demo-top"><div class="example-title"><h2>One stroop over<span>.</span></h2>
 <p class="scenario">A bot has a 5 XLM budget. It spends 2 XLM and asks for 3.0000001 more. That last digit is one stroop, the smallest unit of XLM. The wallet should deny the request. Try the 6 XLM limit to see why an approval fails the test.</p></div>
 <div class="choices" role="group" aria-label="Select a recorded run">${[0, 2, 1].map((i) => `<button data-run="${i}" aria-pressed="${previewIndex === i}">${["Testnet", "Fixed · 5 XLM", "Raised · 6 XLM"][i]}</button>`).join("")}</div></div>
 <div id="walkthrough">
 <div aria-live="polite" aria-atomic="true"><b id="step-title">Follow the payment</b><p id="step-note">See how one extra stroop can block a release in three recorded steps.</p></div>
 <div class="actions"><button id="stop-tour" hidden>Exit</button><button class="ink" id="next-step">Start walkthrough</button><a id="finish-tour" class="button ink" href="#compare" hidden>Compare the limits</a></div>
 </div>
 <div id="output" aria-live="polite">${previewBody()}</div></section>
 <section id="workflow" class="workflow wrap" aria-labelledby="how"><div><h2 id="how" tabindex="-1">How PermitLab works<span>.</span></h2>
 <p>A wallet update can quietly give a bot more spending power than its owner intended. A normal payment still works. Testing the first amount the wallet should refuse exposes the mistake.</p>
 <p>Explore the recordings without connecting a wallet. For a new payment sequence, <a href="#playground">open the playground</a> or use the CLI.</p>
 <a class="button ink" href="#guide">${glyph("book")}Read the setup guide</a></div>
 <ol class="next-steps">
 <li>${icon(1)}<div><h3><a href="#spec">Write the spending rule</a></h3><p>Set the limit in YAML or JSON and list the payments you expect the account to allow or deny.</p></div></li>
 <li>${icon(0)}<div><h3><a href="#run">Check the payment results</a></h3><p>The CLI runs signed payments on an isolated test account. It checks each decision and the changes to both balances.</p></div></li>
 <li>${icon(3)}<div><h3><a href="#compare">Compare two runs</a></h3><p>See which payment changed after a wallet update. The CLI can fail your CI build when a payment breaks your rule.</p></div></li>
 </ol></section>
 </main><footer><div class="wrap">${brand}<span>Open source under MIT</span><a href="${repo}">GitHub</a></div></footer></div>`;
}
function landingEvents() {
  const payments = document.querySelectorAll<HTMLButtonElement>("[data-payment]");
  const runs = document.querySelectorAll<HTMLButtonElement>("[data-run]");
  function showPayment(index: number) {
    payment = index;
    const frame = replay();
    for (const item of payments)
      item.setAttribute("aria-pressed", String(Number(item.dataset.payment) === payment));
    q("decision").innerHTML = frame.decision;
    q("replay-source").textContent = frame.source;
    q("switch-limit").textContent = frame.switchLabel;
    q("receipt").innerHTML = receipt(get(previewIndex));
  }
  function showRun(index: number) {
    previewIndex = index;
    for (const item of runs)
      item.setAttribute("aria-pressed", String(Number(item.dataset.run) === previewIndex));
    q("output").innerHTML = previewBody();
    showPayment(1);
  }
  const steps = [
    {
      run: 0,
      title: "Check the original rule",
      note: "The first 2 XLM payment confirmed on Testnet. We expected the next request to be denied. A signed simulation blocked it, so the test passes.",
      next: "Raise the limit",
    },
    {
      run: 2,
      title: "Catch the unexpected approval",
      note: "The local wallet allows 6 XLM. The bot spends 5.0000001 XLM, exceeding the unchanged 5 XLM budget.",
      next: "Restore the limit",
    },
    {
      run: 1,
      title: "Confirm the correction",
      note: "We restored the local wallet’s spending policy to 5 XLM and kept the test rule unchanged. Compare the two runs, then swap them to see the fix.",
      next: "",
    },
  ];
  let position = -1;
  const tour = q("walkthrough");
  const next = q("next-step");
  const finish = q("finish-tour");
  const initialTitle = q("step-title").textContent;
  const initialNote = q("step-note").textContent;
  function updateTour(index: number) {
    if (position === index) return;
    position = index;
    const step = steps[index];
    q("step-title").textContent = step
      ? `${index + 1} / ${steps.length}  ·  ${step.title}`
      : initialTitle;
    q("step-note").textContent = step?.note ?? initialNote;
    q("stop-tour").hidden = !step;
    next.textContent = step?.next ?? "Start walkthrough";
    finish.hidden = index !== steps.length - 1;
    next.hidden = !finish.hidden;
    if (step) {
      showRun(step.run);
      tour.scrollIntoView({ block: "start" });
    }
    if (step) (next.hidden ? finish : next).focus({ preventScroll: true });
  }
  on("next-step", () => updateTour(position + 1));
  on("launch-tour", () => {
    updateTour(-1);
    updateTour(0);
  });
  on("stop-tour", () => {
    updateTour(-1);
    next.focus();
  });
  for (const button of payments)
    button.onclick = () => {
      updateTour(-1);
      showPayment(Number(button.dataset.payment));
    };
  for (const button of runs)
    button.onclick = () => {
      updateTour(-1);
      showRun(Number(button.dataset.run));
    };
  on("switch-limit", () => {
    updateTour(-1);
    showRun(previewIndex === 2 ? 1 : 2);
  });
  if (location.hash === "#workflow") {
    q("workflow").scrollIntoView();
    q("how").focus({ preventScroll: true });
  } else if (location.hash === "#demo") {
    q("demo").scrollIntoView();
    q("demo").querySelector("button")?.focus({ preventScroll: true });
  }
}
function context() {
  return `<div class="context">${field("selected", "Run", selected)}<div class="actions">${file("report-file", "Import report")}${btn("save", "Download report")}</div></div><p class="small source-line">${glyph("history", 16)}<span>${runSource(get(selected))}</span></p>${status}`;
}
function runPage() {
  const r = get(selected);
  const passed = r.results.filter((i) => i.verdict === "PASS").length;
  const valid = passed === r.results.length;
  const exceeded = BigInt(r.fixtureLimit) > BigInt(r.spec.limit);
  const mark = valid ? "success" : "failure";
  const verdicts = [...new Set(r.results.map((result) => result.verdict))];
  const filters =
    verdicts.length > 1
      ? `<label>Filter<select id="filter"><option value="all">All results</option>${verdicts.map((v) => `<option ${v === filter ? "selected" : ""} value="${v}">${v}</option>`).join("")}</select></label>`
      : "";
  return `${context()}
 <section class="run-overview"><div class="stats">
 <div><span>Required checks</span><strong class="${mark}"><span class="symbol ${mark}">${glyph(valid ? "check" : "cross")}</span>${passed} of ${r.results.length} passed</strong></div>
 <div><span>Expected cap</span><strong>${money(r.spec.limit)} <small>XLM</small></strong></div>
 <div><span>Test account limit</span><strong${exceeded ? ' class="failure"' : ""}>${money(r.fixtureLimit)} <small>XLM</small></strong></div>
 </div>
 ${runAdvice(r)}
 <div class="section-heading"><h2>Payment sequence</h2>${filters}</div>
 <div class="grid-head"><span>Scenario</span><span>Amount</span><span>Expected</span><span>Observed</span><span>Result</span></div>
 <div class="rows">${r.results
   .filter((i) => filter === "all" || filter === i.verdict)
   .map((i) => {
     const o = i.observation;
     return `<details data-scenario="${esc(i.id)}"><summary>
 <span class="case"><b>${esc(i.id)}</b><small>${prettyMode(o?.mode)}</small></span><code>${o ? `${money(o.amount)} XLM` : "—"}</code>
 <span class="expected"><small>Expected</small>${esc(i.expected)}</span><span class="observed"><small>Observed</small>${esc(o?.observed ?? "unknown")}</span>${pill(i.verdict)}${glyph("down", 16)}</summary>
 <div class="details"><p>${esc(i.reason)}</p>
 ${o && i.verdict === "FAIL" && o.observed === "allow" && BigInt(o.after.spent) > BigInt(r.spec.limit) ? `<p class="overspend">The signer spent ${money(o.after.spent)} XLM against a ${money(r.spec.limit)} XLM budget. The extra ${money(String(BigInt(o.after.spent) - BigInt(r.spec.limit)))} XLM should have been blocked.</p>` : ""}
 ${
   o
     ? `<dl>${pair("Ledger", o.ledger)}${pair("Policy error", o.code ?? "None")}</dl>
 <div class="balance">${[
   ["Wallet", "wallet"],
   ["Recipient", "recipient"],
   ["Spent", "spent"],
 ]
   .map(
     ([label, key]) =>
       `<div>${label} · XLM<code>${money(o.before[key as keyof typeof o.before])} → ${money(o.after[key as keyof typeof o.after])}</code></div>`,
   )
   .join("")}</div>`
     : ""
 }
 </div></details>`;
   })
   .join("")}</div>
 <div class="panel-foot"><span>Expand a payment to check balances.</span><a href="#evidence">Review evidence</a></div></section>
 <div class="actions"><a class="button primary" href="#compare">Compare runs</a><a href="#guide">Reproduce with the CLI</a></div>`;
}
function runAdvice(report: Report) {
  const approvedOverBudget = report.results.some(
    (i) =>
      i.verdict === "FAIL" &&
      i.observation?.observed === "allow" &&
      BigInt(i.observation.after.spent) > BigInt(report.spec.limit),
  );
  if (approvedOverBudget && BigInt(report.fixtureLimit) > BigInt(report.spec.limit)) {
    return `<p class="run-advice repair"><b>Fix the spending policy.</b> The test account allows ${money(report.fixtureLimit)} XLM. Restore its limit to ${money(report.spec.limit)} XLM and rerun the same PermitSpec. Raising the expected budget would hide the failure. <a href="#guide">See how to rerun</a></p>`;
  }
  if (report.results.some((i) => i.verdict === "PASS" && i.expected === "deny")) {
    return '<p class="run-advice"><b>Why does a denial pass?</b> The test expected the wallet to block that payment. It did, and the balances and spending total stayed unchanged.</p>';
  }
  return "";
}
// Only suggest another report when the engine can compare it. A saved
// copy of the candidate has the same digest, even under a different name.
function suggestBaseline() {
  const current = get(candidate);
  const matches = (report: Report) =>
    report.hash !== current.hash && compare(report, current).compatible;
  if (base < 0 || !matches(get(base))) base = reports.findIndex(matches);
}

function comparePage() {
  const canSwap = base >= 0 && get(base).hash !== get(candidate).hash;
  const controls = `<p>Studio compares reports offline. The baseline is your reference. The candidate is the run you’re checking.</p>
 <div class="actions context">${field("baseline", "Baseline", base)}${field("candidate", "Candidate", candidate)}
 <div class="actions">${file("report-file", "Import baseline")}${canSwap ? btn("swap", "Swap runs") : ""}</div></div>${status}`;
  if (base < 0) {
    return `${controls}<section id="comparison"><h2>No matching baseline loaded</h2><p>Import a report with the same specification, seed and environment, or choose Raised cap as the candidate to try the example.</p></section>`;
  }
  if (get(base).hash === get(candidate).hash) {
    return `${controls}<section id="comparison"><h2>Both selections are the same report</h2><p>The report hashes match. Choose a different run to check for changes.</p></section>`;
  }
  const diff = compare(get(base), get(candidate));
  return `${controls}
 <section id="comparison"><h2>${!diff.compatible ? "Incompatible runs" : diff.exitCode === 2 ? "Hold this release. The candidate failed a required check" : "All candidate checks passed"}</h2>
 ${diff.compatible && diff.exitCode === 0 && diff.changes.some((c) => c.kind === "resolved") ? "<p>The candidate fixed a failing check under the same rules.</p>" : ""}
 ${diff.compatible && diff.exitCode === 2 ? runAdvice(get(candidate)) : ""}
 <div class="compare-caps">${[base, candidate]
   .map(
     (index, i) =>
       `<div><strong>${i === 0 ? "Baseline" : "Candidate"} · ${money(get(index).fixtureLimit)} XLM</strong><p class="small">${reportSource(index)} · ${esc(get(index).environment)} · ${esc(get(index).capturedAt)}</p>${
         diff.compatible
           ? `<div class="change-list">${get(index)
               .results.map(
                 (item) =>
                   `<div class="${item.verdict === "FAIL" ? "miss" : ""}"><code>${esc(item.id)}</code><span class="observed">${esc(item.observation?.observed ?? "unknown")}</span>${pill(item.verdict)}</div>`,
               )
               .join("")}</div>`
           : ""
       }</div>`,
   )
   .join("")}</div>
 <div class="panel-foot"><span>${esc(names[base])} → ${esc(names[candidate])}</span><code>Exit ${diff.exitCode}</code></div>
 ${diff.warnings.map((w) => `<p class="wait">${esc(w)}</p>`).join("")}
 ${diff.changes.map((c) => `<div class="change"><b class="${c.kind === "regression" ? "problem" : c.kind === "resolved" ? "ok" : ""}">${esc(c.kind)}</b><div>${c.kind === "configuration" ? "" : mono(c.id)}<p>${c.kind === "configuration" ? `The cap changed from ${money(get(base).fixtureLimit)} to ${money(get(candidate).fixtureLimit)} XLM.` : esc(c.detail)}</p></div></div>`).join("") || (diff.compatible ? "No changes detected." : "")}</section>`;
}
function evidencePage() {
  const r = get(selected),
    id = r.run.identity;
  const methods = [...new Set(r.run.steps.map((o) => prettyMode(o.mode)))];
  const testnet = r.environment === "testnet";
  return `${context()}
 <div class="verification"><div><b>Report check</b><span id="file-check">Integrity and verdicts verified offline</span></div><div><b>Network confirmation</b><span>${testnet ? "Not checked · use the CLI" : "Local run · no network transaction"}</span></div></div>
 <p>Studio checks each report when it loads. This cannot identify the author or confirm a transaction.</p>
 ${
   testnet
     ? `${r.run.steps.map((o) => (o.hash ? `<a class="tx" href="https://stellar.expert/explorer/testnet/tx/${o.hash}">View Testnet transaction ↗ ${mono(o.hash)}</a>` : "")).join("")}
 <p>Only submitted transactions have explorer links. Simulations stay off the ledger. Opening a link shares the transaction hash with Stellar Expert.</p>`
     : ""
 }
 <section class="report-info">
 <div class="flex"><h2>Report details</h2>${btn("copyhash", "Copy hash")}</div>
 <dl>${pair("SHA-256", r.hash)}${pair("Methods", methods.join(", "))}${pair("Captured", r.capturedAt)}${r.seed === null ? "" : pair("Seed", r.seed)}</dl>
 <details class="terms"><summary>Contract addresses, hashes and revision</summary>
 <dl>${pair("Spec digest", r.specHash)}${pair("Git revision", r.commit)}${pair("Account", id.account)}${pair("Policy", id.policy)}${pair("Verifier", id.verifier)}${pair("Account WASM", id.hashes.account)}${pair("Policy WASM", id.hashes.policy)}${pair("Verifier WASM", id.hashes.verifier)}</dl></details></section>`;
}
function snippet(label: string, cmd: string) {
  return `<section class="snippet"><div class="flex"><strong>${esc(label)}</strong><button data-copy>Copy command</button></div><pre>${esc(cmd)}</pre></section>`;
}

function specPage() {
  return `<p>Set the expected decisions in YAML or JSON. Quote XLM amounts. Edits stay in this tab and leave saved reports unchanged. <a href="${repo}/blob/HEAD/docs/spec.md">Field guide</a></p>
 <div class="actions">${btn("validate", "Validate spec", true)}${file("spec-file", "Import spec", ".yaml,.yml,.json")}${btn("export", "Download spec")}</div>${status}
 <div class="editor-grid"><label><span class="pane-heading">${glyph("file")}permit.yaml</span><textarea id="spec-editor" spellcheck="false" autocomplete="off">${esc(draft)}</textarea></label>
 <div id="preview"></div></div>
 <p>For fresh payments, try a simple limit in the <a href="#playground">Playground</a> or run the full draft with the <a href="#guide">local testing guide</a>.</p>
 <section id="draft-run" hidden>
 <h2>Check against recorded payments</h2>
 <div class="fixture-options draft-controls">
   <label>Test account limit<select id="fixture-cap"></select></label>
   <span id="cap-note"></span>
 </div>
 <div id="draft-replay" role="status" aria-atomic="true"></div>
 <h2>Run fresh signed payments</h2>
 <div class="fixture-options draft-controls"><label>CLI setup<select id="cli-mode"><option value="source">Source checkout</option><option value="package">Installed npm package</option></select></label></div>
 <p id="source-setup">Save <code>permit.yaml</code> in the repository root and build the local runner. Run the command from that directory.</p>
 <p id="package-setup" hidden>Save <code>permit.yaml</code> in your project and install the <a href="${npmPackage}">CLI from npm</a> with <code>${installCli}</code>. Replace the example path with the absolute path to your trusted <a href="${runnerSetup}">v0.1.0 runner</a>. For Windows with Ubuntu-24.04, use <code>npm.cmd</code> and a path such as <code>wsl:/home/dev/permitlab-local-0.1.0-linux-x64/permitlab-local</code>.</p>
 ${snippet("Run the downloaded draft", "")}
 <div class="fixture-options">${file("report-file", "Import test result")}<span id="report-note"></span></div>
 <p id="draft-note" role="status"></p>
 </section>`;
}
// Only the assertions may differ. Never use a recording for a different request sequence.
function draftReplay(spec: Spec, cap: string) {
  const inputs = ({ limit: _limit, steps, ...rest }: Spec) =>
    canonical({ ...rest, steps: steps.map(({ expected: _expected, ...request }) => request) });
  const recording = [get(1), get(2)].find(
    (report) =>
      report.environment === "local" &&
      report.fixtureLimit === cap &&
      inputs(report.spec) === inputs(spec),
  );
  if (!recording)
    return "<p>No matching recording for these payments, settings and account limit. Run the draft below and import its result.</p>";
  const results = evaluate(spec, recording.run, "local");
  const passed = results.filter((r) => r.verdict === "PASS").length;
  return `<p><b>${passed} of ${results.length} passed</b> · Recorded local payments. No new signatures or changes to the original report.</p>
  ${results.map((result, i) => `<div class="draft-result">${pill(result.verdict)}<div><b>${money(spec.steps[i].amount)} XLM</b> · Expected ${result.expected} · Recorded ${esc(recording.run.steps[i].observed)}<p>${esc(result.reason)}</p></div></div>`).join("")}`;
}
function inspector() {
  const r = get(selected);
  return `<p>Paste your OpenZeppelin 0.8.0 smart account’s public Testnet contract address to read rules 0 and 1. Inspector sends it to Stellar Testnet RPC. It never signs a transaction. For payment tests, <a href="#spec">model the policy on an isolated account</a>.</p>
 <label>Contract address<input id="account" value="${r.environment === "testnet" ? r.run.identity.account : get(0).run.identity.account}" autocomplete="off"></label>
 <div class="actions">${btn("inspect", "Inspect account", true)}</div>${status}
 <div id="inspection"><h2>Recorded Testnet account</h2><p>24 December 2026 · Example from the signed experiment</p><dl>${pair("Account", get(0).run.identity.account)}${pair("Admin", get(0).run.identity.admin)}${pair("Spender", get(0).run.identity.spender)}${pair("Policy", get(0).run.identity.policy)}${pair("Limit", `${money(get(0).fixtureLimit)} XLM`)}${pair("Window", `${get(0).spec.windowLedgers} ledgers`)}</dl></div>`;
}
function guide() {
  const cli = "node apps/cli/index.ts";
  const demo = "examples/regression-demo";
  return `<h2>How do I test my wallet?</h2>
 <div class="guide-playground"><p><strong>Try a signed payment test</strong>Set a budget and see how an isolated Soroban account handles your payments. No wallet connection needed.</p><a class="button primary" href="#playground">${glyph("lab")}Open playground</a></div>
 <div class="guide-paths">
 <div><a href="#inspect">Inspect my Testnet account ↗</a><p>Enter a public contract address for a read-only check of signers, the limit and spending window.</p></div>
 <div><a href="#spec">Test my spending rule ↗</a><p>Write the rule in PermitSpec. Run signed payments on an isolated test account with the CLI.</p></div></div>
 <p>Tests cover the OpenZeppelin 0.8.0 policy. Other implementations need a <a href="${repo}/blob/HEAD/docs/stellar-adapter.md">compatible adapter</a>. Never enter a private key.</p>
 <h2>Replay the example</h2>
 <p>Follow the <a href="#demo">guided example</a> or run the <a href="${npmPackage}">CLI from npm</a> with Node 24.12 or later in the 24 series. In Windows PowerShell, use <code>npx.cmd</code> if scripts are blocked.</p>
 ${snippet("Run the packaged demo", "npx permitlab demo")}
 <p>After the download, the demo checks two recordings offline. Expect <b>FAIL</b> when the wallet approves an extra stroop and <b>PASS</b> when it blocks the same payment. You can replay both without a wallet or local runner.</p>
 <h2>Run your own checks with npm</h2><p>Install the CLI in your Node project. Follow the <a href="${runnerSetup}">v0.1.0 runner setup</a>, including checksum and WSL instructions. Choose <b>Installed npm package</b> in <a href="#spec">PermitSpec</a> to generate the command.</p>
 ${snippet("Install the CLI in your project", installCli)}
 <details class="terms setup"><summary>Quickstart from source</summary><div><p>Clone <a href="${repo}">the repository ↗</a> and open its root directory. Tested with Node 24.22.1, npm 11.19.1 and pnpm 12.21.0.</p>
 ${snippet("Install the workspace", "pnpm install --frozen-lockfile --ignore-scripts\nnpm ci --prefix scripts/deploy-testnet --ignore-scripts --no-audit --no-fund")}
 ${snippet("Validate expectations", `${cli} validate examples/payment-account/permit.yaml`)}
 <p>Run each <a href="#compare">comparison</a> separately, baseline first. Exit 2 flags the extra approval.</p>
 ${snippet("Catch the regression · 5 → 6 XLM · Exit 2", `${cli} diff ${demo}/corrected.json ${demo}/raised.json`)}
 ${snippet("Confirm the correction · 6 → 5 XLM · Exit 0", `${cli} diff ${demo}/raised.json ${demo}/corrected.json`)}
 ${snippet("Verify a saved report", `${cli} verify ${demo}/testnet.json`)}
 <p>For fresh payments, <a href="${repo}/tree/HEAD/runners/soroban-local">build the local runner</a> and save the validated draft as <code>permit.yaml</code> in the repository root. On Windows, follow the <a href="${repo}#signed-local-execution">WSL instructions</a>.</p>
 ${snippet("Run the downloaded draft", `${cli} test permit.yaml --out run.json`)}
 <p>The test account defaults to 5 XLM. To reproduce the failure on the sample, set <code>--fixture-limit 60000000</code> for 6 XLM in stroops. Restore <code>--fixture-limit 50000000</code> to fix it. Keep the intended rule in PermitSpec unchanged.</p>
 <p>Use a new output filename each time. In <a href="#run">Test run</a>, choose <b>Import report</b> and open <code>run.json</code>. Choose <b>Compare runs</b> to see what changed against a compatible baseline.</p>
 </div></details>
 <details class="terms"><summary>Payment test glossary</summary><dl>${pair("Stroop", "The smallest unit of XLM, equal to 0.0000001 XLM.")}${pair("Fixture", "An isolated test account with a known starting balance and spending limit.")}${pair("Ledger", "A numbered update to Stellar’s shared record. Spending windows count these updates.")}${pair("Enforced simulation", "A signed authorization check with the actual rules applied. The payment is never submitted.")}</dl></details>
 <p>Use the <a href="${repo}/blob/HEAD/docs/ci.md">GitHub Actions guide</a> to block regressions. A passing test covers only the payments you checked.</p>${status}`;
}
function download(name: string, body: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([body], { type: "application/octet-stream" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function events() {
  const gen = generation;
  const active = () => generation === gen;
  function select(id: string, fn: (v: string) => void) {
    q<HTMLSelectElement>(id)?.addEventListener("change", (event) =>
      fn((event.target as HTMLSelectElement).value),
    );
  }
  select("filter", (v) => {
    filter = v;
    render();
    q("filter").focus();
  });
  select("selected", (v) => {
    selected = Number(v);
    filter = "all";
    render();
    q("selected").focus();
  });
  function refreshComparison(focus: "baseline" | "candidate" | "swap") {
    render();
    q(focus).focus({ preventScroll: true });
    const headline = q("comparison").querySelector("h2")?.textContent;
    q("feedback").className = "announcement";
    q("feedback").textContent = `${focus === "swap" ? "Runs swapped. " : ""}${headline}.`;
  }
  select("baseline", (value) => {
    base = Number(value);
    refreshComparison("baseline");
  });
  select("candidate", (value) => {
    candidate = Number(value);
    if (base < 0) suggestBaseline();
    refreshComparison("candidate");
  });
  on("swap", () => {
    [base, candidate] = [candidate, base];
    refreshComparison("swap");
  });
  on("save", () =>
    download(
      `permitlab-${get(selected).hash.slice(0, 10)}.json`,
      JSON.stringify(get(selected), null, 2),
    ),
  );
  const copy = async (t: string) => {
    try {
      await navigator.clipboard.writeText(t);
      if (active() && view === "evidence") feedback("Report hash copied.");
      return true;
    } catch {
      if (active()) feedback("Copy unavailable. Select the text to copy it.", true);
      return false;
    }
  };
  on("copyhash", () => copy(get(selected).hash));
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-copy]"))
    b.onclick = async () => {
      const command = b.parentElement?.nextElementSibling?.textContent;
      if (!command) return;
      const copied = await copy(command);
      if (active() && b.parentElement?.nextElementSibling?.textContent === command)
        b.textContent = copied ? "Copied" : "Copy command";
    };
  let draftHash = "";
  const resetDraftRun = () => {
    draftHash = "";
    q("draft-run").hidden = true;
    q("draft-note").textContent = "";
  };
  const prepareDraftRun = (hash: string, spec: Spec) => {
    const expected = spec.limit;
    draftHash = hash;
    const limits = new Set(["50000000", "60000000", expected]);
    const select = q<HTMLSelectElement>("fixture-cap");
    const mode = q<HTMLSelectElement>("cli-mode");
    select.replaceChildren(
      ...Array.from(limits, (amount) => new Option(`${money(amount)} XLM`, amount)),
    );
    const refresh = () => {
      const cap = select.value;
      if (!limits.has(cap)) return;
      const filename = `run-${cap}.json`;
      q("cap-note").textContent =
        `PermitSpec expects a ${money(expected)} XLM limit. The test account enforces ${money(cap)} XLM.`;
      q("draft-replay").innerHTML = draftReplay(spec, cap);
      const command = q("draft-run").querySelector("pre");
      const copyButton = q("draft-run").querySelector("button");
      if (!command || !copyButton) return;
      const packaged = mode.value === "package";
      q("source-setup").hidden = packaged;
      q("package-setup").hidden = !packaged;
      const prefix = packaged
        ? "npm exec --offline -- permitlab test permit.yaml --runner /absolute/path/to/permitlab-local"
        : "node apps/cli/index.ts test permit.yaml";
      command.textContent = `${prefix} --fixture-limit ${cap} --out ${filename}`;
      copyButton.textContent = "Copy command";
      q("report-note").textContent =
        `Choose ${filename} here. Move any previous file with that name before running again.`;
      q("draft-note").textContent = "";
    };
    select.onchange = refresh;
    mode.onchange = refresh;
    refresh();
    q("draft-run").hidden = false;
  };
  const validate = async () => {
    resetDraftRun();
    try {
      const snapshot = draft,
        spec = parseSpec(snapshot),
        local = plan(spec, "local"),
        hash = await digest(spec);
      if (!active() || snapshot !== draft) return;
      feedback(`Valid PermitSpec · ${spec.steps.length} steps`);
      if (!local.unsupported) prepareDraftRun(hash, spec);
      q("preview").innerHTML =
        `<h2>Local plan</h2>${local.unsupported ? `<p class="wait">${esc(local.unsupported)}</p>` : `<p class="small">${money(spec.limit)} XLM limit · ${spec.windowLedgers.toLocaleString("en-US")} ledgers</p>${spec.steps.map((s) => `<div class="plan-step"><div class="flex"><b>${esc(s.id)}</b><small>Expect ${esc(s.expected)}</small></div><p>${esc(s.actor)} · ${esc(s.action)} ${money(s.amount)} XLM</p></div>`).join("")}`}<details class="terms"><summary>Spec digest</summary>${mono(hash)}</details>`;
    } catch (e) {
      if (active()) {
        const error = e instanceof Error ? e.message : "Invalid specification";
        const hint = error.startsWith("version:")
          ? "Set version to the number 1 without quotes."
          : /^(limit|steps\.\d+\.amount):/.test(error)
            ? 'Use a quoted positive XLM amount such as "2.5" with up to seven decimal places.'
            : error.startsWith("Invalid YAML")
              ? "Check indentation, quotes and commas."
              : "Compare the field with the PermitSpec field guide.";
        feedback(`${error} — ${hint}`, true);
        q("preview").textContent = "Correct the validation error to preview the scenario.";
      }
    }
  };
  if (view === "spec") {
    q<HTMLTextAreaElement>("spec-editor").oninput = (e) => {
      draft = (e.target as HTMLTextAreaElement).value;
      resetDraftRun();
      q("preview").textContent = "Validate your draft to see the payment sequence here.";
      feedback("Edited · Validate to preview changes.");
    };
    on("validate", validate);
    on("export", () => download("permit.yaml", draft));
    void validate();
  }
  for (const id of ["spec-file", "report-file"]) {
    q<HTMLInputElement>(id)?.addEventListener("change", async (event) => {
      const input = event.target as HTMLInputElement,
        f = input.files?.[0];
      if (!f) return;
      try {
        if (f.size > (id === "spec-file" ? 65536 : 262144)) throw Error();
        const text = await f.text();
        if (!active()) return;
        if (id === "spec-file") {
          draft = text;
          q<HTMLTextAreaElement>("spec-editor").value = text;
          await validate();
          return;
        }
        const report = await verifyReport(text);
        if (!active()) return;
        if (
          view === "spec" &&
          (report.specHash !== draftHash ||
            report.environment !== "local" ||
            report.fixtureLimit !== q<HTMLSelectElement>("fixture-cap").value)
        ) {
          q("draft-note").textContent =
            "This report does not match the validated draft and local test account limit. Check the selected limit or use Test run to open an unrelated report.";
          return;
        }
        if (reports.length - fresh.size >= 24) {
          const message =
            "This tab holds up to 20 imported reports. Open a new tab to import more.";
          if (view === "spec") q("draft-note").textContent = message;
          else feedback(message, true);
          return;
        }
        const imported = reports.push(report) - 1;
        names.push(`Imported · ${report.hash.slice(0, 10)}`);
        if (view === "compare") {
          base = imported;
          refreshComparison("baseline");
          return;
        }
        selected = imported;
        filter = "all";
        if (view === "spec") {
          location.hash = "#run";
          return;
        }
        render();
        feedback(
          view === "evidence"
            ? "Report imported."
            : "Report imported. Integrity and verdicts verified offline.",
        );
      } catch (error) {
        if (active() && view === "spec" && id === "report-file") {
          q("draft-note").textContent =
            "Use a verified local PermitLab report up to 256 KiB. You can also open other reports from Test run.";
          return;
        }
        if (active())
          feedback(
            id === "spec-file"
              ? "Could not import the spec. Maximum size is 64 KiB."
              : error instanceof Error && error.message === "Report checksum mismatch."
                ? "Report checksum mismatch. Selection unchanged. Choose the original report."
                : "Report rejected. Selection unchanged. Choose a valid PermitLab report up to 256 KiB.",
            true,
          );
      } finally {
        input.value = "";
      }
    });
  }
  on("inspect", async () => {
    const button = q<HTMLButtonElement>("inspect"),
      input = q<HTMLInputElement>("account");
    const address = input.value.trim();
    button.disabled = true;
    input.disabled = true;
    q("inspection").replaceChildren();
    feedback("Reading Stellar Testnet…");
    try {
      if (!/^C[A-Z2-7]{55}$/.test(address))
        throw Error("Enter a Stellar contract address beginning with C.");
      const { inspectAccount } = await import("../../packages/stellar-adapter/inspect.ts");
      const data = await inspectAccount(address);
      if (!active()) return;
      q("inspection").innerHTML =
        `<h2>Testnet · ${esc(data.implementation)}</h2><dl>${pair("Account", data.account)}${data.rules.map((r) => pair(r.context, r.signer)).join("")}${pair("Limit", `${money(data.spending.limit)} XLM`)}${pair("Window", `${data.spending.periodLedgers} ledgers`)}${pair("Cached spending", `${money(data.spending.cachedSpent)} XLM`)}${pair("Policy", data.policy)}${pair("Account WASM", data.hashes.account)}</dl><p>${esc(data.scope.replace("Amounts are in stroops. ", ""))}</p>`;
      feedback(`Live policy read at ledger ${data.spending.ledger}`);
    } catch (e) {
      if (active())
        feedback(e instanceof Error ? e.message : "Unable to inspect this account.", true);
    } finally {
      button.disabled = false;
      input.disabled = false;
    }
  });
}
// A verified file import and a run made in this tab have different provenance,
// even if the imported file was exported from the playground.
function selectTrial(report: Report, before?: Report) {
  if (!fresh.has(report)) {
    // Retire only a playground run. The selectors are reassigned below
    // from report identities because removing an item shifts array indices.
    if (fresh.size >= 20) {
      for (const old of fresh) {
        if (old === before) continue;
        const index = reports.indexOf(old);
        reports.splice(index, 1);
        names.splice(index, 1);
        fresh.delete(old);
        break;
      }
    }
    fresh.add(report);
    reports.push(report);
    trialNumber++;
    names.push(`Playground ${trialNumber} · ${money(report.fixtureLimit)} XLM`);
  }
  selected = reports.indexOf(report);
  filter = "all";
  base = before ? reports.indexOf(before) : -1;
  candidate = selected;
}
let disposePlayground: (() => void) | undefined;
function render() {
  disposePlayground?.();
  disposePlayground = undefined;
  generation++;
  view = location.hash.slice(1);
  if (!Object.hasOwn(nav, view)) {
    view = "home";
    root.innerHTML = landing();
    landingEvents();
    document.title = "PermitLab · Stellar authorization tests";
    return;
  }
  const route = view as keyof typeof nav;
  const environment =
    route === "playground"
      ? "Isolated test account · No wallet needed"
      : route === "inspect"
        ? "Stellar Testnet · Read-only"
        : "";
  const pages = {
    run: runPage,
    spec: specPage,
    inspect: inspector,
    compare: comparePage,
    evidence: evidencePage,
    guide,
    playground: playgroundPage,
  };
  document.title = `${nav[route]} · PermitLab`;
  root.innerHTML = `<div class="shell"><button id="skip">Skip to content</button><aside>${brand}
 <nav aria-label="Workspace"><a class="play-link" href="#playground" ${view === "playground" ? 'aria-current="page"' : ""}>${glyph("lab", 19)}Playground</a>${Object.entries(
   nav,
 )
   .filter(([id]) => id !== "playground")
   .map(
     ([id, text], i) =>
       `<a href="#${id}" ${id === view ? 'aria-current="page"' : ""}>${icon(i)}${text}</a>`,
   )
   .join("")}</nav>
 <a href="${repo}" class="source">GitHub ↗</a></aside>
 <main><article><div class="flex page-heading"><h1 tabindex="-1">${nav[route]}</h1>
 ${environment ? `<span class="small">${glyph("network", 15)} ${environment}</span>` : ""}</div>${pages[route]()}</article></main></div>`;
  on("skip", () => root.querySelector("h1")?.focus());
  if (view === "playground") disposePlayground = mountPlayground(selectTrial, money);
  else events();
}
try {
  for (const data of [recorded, fixed, raised, seeded])
    reports.push(await verifyReport(JSON.stringify(data)));
  render();
  addEventListener("hashchange", () => {
    // The example panel is replaced whenever a recording changes.
    // All entry points, including replacement links, use the visible receipt.
    if (location.hash === "#run" && view === "home") {
      selected = previewIndex;
      filter = "all";
    }
    if (location.hash === "#compare") {
      if (view === "run" || view === "evidence") {
        candidate = selected;
        suggestBaseline();
      } else if (view === "home") {
        base = 1;
        candidate = 2;
      }
    }
    render();
    if (location.hash === "#demo" || location.hash === "#workflow") return;
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  });
} catch {
  root.textContent =
    "Could not verify the bundled examples. Open this page on localhost or HTTPS and reload.";
}
