import type { Report } from "../../packages/evidence/index.ts";
import {
  exportRegression,
  type PaymentCase,
  paymentCases,
  prepareTrial,
  type Trial,
  trialYaml,
} from "../../packages/playground/index.ts";
import { PlaygroundUnavailable, runTrial } from "./playground-api.ts";
import { saveReceipt } from "./share-receipt.ts";
import { glyph, reportBarcode } from "./visuals.ts";

type Money = (stroops: string) => string;
type Result = { report: Report; before?: Report };
const sample = (): Trial => ({ budget: "5", cap: "6", amounts: ["2", "3.0000001"] });
// This tab holds the editable sequence and its last result. A new attempt
// hides all old actions, even if the new request fails or gets cancelled.
let draft = sample();
let saved: Result | undefined;
let visible = false;
let search: { cases: PaymentCase[]; index: number } | undefined;
let originalPayments: string[] | undefined;

function amountInput(id: string, label: string) {
  return `<label><span>${label}</span><span class="trial-amount"><input type="text" id="${id}" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="${label}" placeholder="0.00"><span aria-hidden="true">XLM</span></span></label>`;
}
export function playgroundPage() {
  return `<p class="trial-lead">Set a bot’s budget and test whether the wallet enforces it.</p>
  <div id="trial-playground">
   <form id="trial-form" autocomplete="off">
    <fieldset id="trial-fields">
     <div class="trial-head"><h2>Spending rules</h2><button type="button" id="trial-reset">${glyph("history", 15)}Reset</button></div>
     <div class="trial-limits">${amountInput("trial-budget", "Expected budget")}${amountInput("trial-cap", "Wallet limit")}</div>
     <p>Each limit must be above zero and below 10 XLM.</p>
     <div class="trial-head"><h2>Payments <span id="trial-count"></span></h2><button type="button" id="trial-add"><span aria-hidden="true">+</span> Add payment</button></div>
     <div id="trial-payments"></div>
     <p>Up to 8 payments totaling at most 10 XLM. Use up to 7 decimal places.</p>
     <div class="trial-commands">
      <button type="submit" class="primary" id="trial-run">${glyph("play", 16)}<span id="trial-run-label">Run my payments</span></button>
      <button type="button" id="trial-find" aria-describedby="trial-find-note">${glyph("lab", 17)}<span id="trial-find-label"></span></button>
     </div>
     <p id="trial-find-note">Run the list above or let PermitLab try a different sequence. Matching limits should pass.</p>
    </fieldset>
    <p class="trial-privacy">${glyph("network", 16)}<span>The limits and amounts go to an isolated Soroban runner. It signs with test keys and uses a test asset in XLM units. No real funds or Testnet transactions. This tab keeps up to 20 Playground runs until reload.</span></p>
   </form>
   <div class="trial-output">
    <p id="trial-message" role="status" aria-live="polite"></p>
    <section id="trial-case" hidden aria-label="Generated payment sequence">
      <div id="trial-description">
       <div class="case-heading"><span id="trial-position"></span><b id="trial-strategy"></b></div>
       <p id="trial-sequence"></p>
      </div>
      <div class="case-actions"><button type="button" id="trial-next"></button><button type="button" id="trial-restore">Restore my payments</button></div>
    </section>
    <div id="trial-result"></div>
    <details id="trial-local" class="terms" hidden><summary>Run locally</summary>
    <section id="trial-fallback">
     <p>Save <code>permit.yaml</code> in the repository root. Follow the <a href="#guide">local runner setup</a> and use a new output filename for each run.</p>
     <button type="button" id="trial-yaml">${glyph("download")}Download PermitSpec</button>
     <pre id="trial-cli"></pre>
     <p>Using a downloaded runner or Windows with WSL? Append <code>--runner</code> with the trusted path from the <a href="https://github.com/T-kesh/permit-lab/tree/HEAD/runners/soroban-local">runner instructions</a>.</p>
     <p>Open <a href="#run">Test run</a> and import the JSON report, or <a href="#demo">explore the recorded example</a>.</p>
    </section></details>
   </div>
  </div>`;
}

function download(name: string, contents: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Templates below use only normalized amounts, verified enums and report IDs.
// Raw form values and transport messages are assigned as plain text.
function receipt(
  model: ReturnType<typeof prepareTrial>,
  money: Money,
  result?: Result,
  animate = false,
) {
  const { spec, fixtureLimit } = model;
  const report = result?.report;
  const passed = report?.results.filter((r) => r.verdict === "PASS").length;
  const failure = report?.results.find((r) => r.verdict === "FAIL");
  const prefix = report?.hash.slice(0, 8);
  const verdict = report && passed === spec.steps.length ? "PASS" : "FAIL";
  const lastSpent = report?.run.steps.at(-1)?.after.spent;
  const over = BigInt(lastSpent ?? "0") - BigInt(spec.limit);
  const overage = over === 1n ? "1 stroop" : over > 0n ? `${money(String(over))} XLM` : "";
  const hasFix = report && failure && fixtureLimit !== spec.limit;
  const detail = failure?.observation;
  let summary = "";
  if (detail) {
    const amount = money(detail.amount);
    summary =
      detail.observed !== failure?.expected
        ? `The wallet ${detail.observed === "allow" ? "approved" : "blocked"} ${amount} XLM. The budget required it to ${failure?.expected} that payment.`
        : "The wallet decision matched the rule, but a required state check failed. Open the run to inspect the balances.";
  } else if (report) {
    summary =
      fixtureLimit !== spec.limit
        ? "These payments passed despite different limits. Try another sequence to test the boundary."
        : report.results.some((r) => r.expected === "deny")
          ? "The wallet blocked the payments it should deny. The balance checks passed."
          : "All payments matched the budget and balance checks.";
  }
  const headline = failure
    ? overage
      ? `The bot spent ${overage} over budget.`
      : "The wallet failed a payment check."
    : "All payment checks passed.";
  return `${
    report
      ? `<section class="trial-outcome ${failure ? "trial-failure" : "trial-success"}">
      <p><b>${headline}</b>${summary}</p>
      ${hasFix ? `<button id="trial-fix" class="primary">Fix limit to ${money(spec.limit)} XLM &amp; rerun</button><p class="trial-hint">Only the wallet limit changes. The budget and payment sequence stay the same.</p>` : ""}
     </section>`
      : ""
  }
   <div class="trial-machine">
   <div class="trial-slot" aria-hidden="true"><b>PermitLab</b><span></span></div>
   <section class="trial-slip${animate ? " trial-print" : ""}" aria-label="${report ? "Signed test receipt" : "Expected payment decisions"}">
    <div class="trial-slug"><b>${report ? "Signed test" : "Payment plan"}</b><span>${report ? "Local Soroban" : "Not run"}</span></div>
    <dl>
     <div><dt>Budget</dt><dd>${money(spec.limit)} XLM</dd></div>
     <div><dt>Wallet limit</dt><dd>${money(fixtureLimit)} XLM</dd></div>
    </dl>
    <table><thead><tr><th>Payment</th><th>Expected</th><th>Actual</th></tr></thead>
    <tbody>${spec.steps
      .map((step, i) => {
        const entry = report?.results[i];
        return `<tr${entry?.verdict === "FAIL" ? ' class="trial-miss"' : ""}><td>${money(step.amount)}</td><td>${step.expected}</td><td>${entry?.observation?.observed ?? "—"}</td></tr>`;
      })
      .join("")}</tbody></table>
    ${
      report && prefix
        ? `<dl>
      <div><dt>Total spent</dt><dd class="${overage ? "trial-over" : ""}">${lastSpent ? `${money(lastSpent)} XLM` : "—"}</dd></div>
      <div><dt>Checks passed</dt><dd>${passed} of ${spec.steps.length}</dd></div>
    </dl>
    <div class="trial-proof"><div>${reportBarcode(prefix)}<span>Report ${prefix}</span></div><strong class="stamp ${failure ? "failure" : "success"}">${verdict}</strong></div>`
        : "<p>Run a signed test to print the wallet’s decisions here.</p>"
    }
   </section>
  </div>
  ${
    report
      ? `<section class="trial-downloads">
     <div class="trial-tools">
       ${result?.before ? `<a id="trial-compare" class="button ink" href="#compare">Compare before and after ${glyph("arrow", 15)}</a>` : ""}
       <a id="trial-open" href="#run">Open test run ${glyph("arrow", 14)}</a>
       <button id="trial-receipt" aria-describedby="trial-share-note">${glyph("download", 15)}Save receipt</button>
       <button id="trial-export">${glyph("download", 15)}Export regression ZIP</button>
     </div>
     <p id="trial-share-note">The PNG includes amounts and decisions without account addresses. The ZIP contains the full report, rule and CI workflow.</p>
   </section>`
      : ""
  }`;
}

export function mountPlayground(
  selectReport: (report: Report, before?: Report) => void,
  money: Money,
) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(`trial-${id}`) as T;
  const shell = el("playground");
  const fields = el<HTMLFieldSetElement>("fields");
  const result = el("result");
  const status = el("message");
  const offline = el<HTMLDetailsElement>("local");
  const next = el<HTMLButtonElement>("next");
  const restore = el<HTMLButtonElement>("restore");
  const local = new AbortController();
  let receiptJob: AbortController | undefined;
  let pending = false;
  let revision = 0;
  const model = () => prepareTrial(draft);
  function showCase() {
    el("case").hidden = !originalPayments;
    el("description").hidden = !search;
    next.hidden = !search;
    next.disabled = pending;
    restore.disabled = pending;
    el("run-label").textContent = pending
      ? "Running…"
      : originalPayments
        ? "Run these payments"
        : "Run my payments";
    if (!search) {
      el("find-label").textContent = "Find a failing payment";
      return;
    }
    const { cases, index } = search;
    const title = index === cases.length - 1 ? "Restart search" : "Try another case";
    el("find-label").textContent = title;
    next.textContent = title;
    el("position").textContent = `Case ${index + 1} of ${cases.length}`;
    el("strategy").textContent = cases[index].title;
    el("sequence").textContent = `${cases[index].amounts.join(" → ")} XLM`;
  }
  function message(text: string, error = false) {
    status.classList.toggle("trial-error", error);
    status.textContent = text;
  }
  function focusStatus() {
    status.focus({ preventScroll: true });
    status.scrollIntoView({ block: "start" });
  }
  function localCommand(cap: string) {
    el("cli").textContent =
      `node apps/cli/index.ts test permit.yaml --fixture-limit ${cap} --out playground.json`;
    offline.hidden = false;
  }
  function invalidate() {
    receiptJob?.abort();
    visible = false;
    revision++;
    result.replaceChildren();
    offline.open = false;
    offline.hidden = true;
    message("");
  }
  function manualEdit(changedPayments = true) {
    search = undefined;
    if (changedPayments) originalPayments = undefined;
    invalidate();
    showCase();
  }
  function input(id: string, value: string, change: (next: string) => void) {
    const field = el<HTMLInputElement>(id);
    field.value = value;
    field.oninput = () => {
      change(field.value);
      manualEdit(id.startsWith("payment-"));
      preview();
    };
  }
  function rows() {
    input("budget", draft.budget, (v) => {
      draft.budget = v;
    });
    input("cap", draft.cap, (v) => {
      draft.cap = v;
    });
    const n = draft.amounts.length;
    el("count").textContent = `${n} / 8`;
    el<HTMLButtonElement>("add").disabled = n === 8;
    el("payments").innerHTML = draft.amounts
      .map(
        (_, i) => `<div class="trial-row">
       <b aria-hidden="true">0${i + 1}</b>
       ${amountInput(`trial-payment-${i + 1}`, `Payment ${i + 1}`)}
       <button type="button" aria-label="Remove payment ${i + 1}" ${n === 1 ? "disabled" : ""}>${glyph("cross", 16)}</button>
      </div>`,
      )
      .join("");
    draft.amounts.forEach((amount, i) => {
      input(`payment-${i + 1}`, amount, (v) => {
        draft.amounts[i] = v;
      });
    });
    el("payments")
      .querySelectorAll("button")
      .forEach((button, i) => {
        button.onclick = () => {
          if (pending || draft.amounts.length === 1) return;
          draft.amounts.splice(i, 1);
          edit(Math.min(i + 1, draft.amounts.length));
        };
      });
  }
  function edit(focus?: number) {
    manualEdit();
    rows();
    preview();
    if (focus) el(`payment-${focus}`).focus();
  }
  function preview(animate = false) {
    try {
      const active = visible ? saved : undefined;
      const plan = model();
      localCommand(plan.fixtureLimit);
      result.innerHTML = receipt(plan, money, active, animate);
      if (!active) return;
      const { report, before } = active;
      const open = () => selectReport(report, before);
      open();
      el("open").onclick = open;
      if (before) el("compare").onclick = open;
      const fix = el("fix");
      if (fix) fix.onclick = () => execute("fix");
      const save = el<HTMLButtonElement>("receipt");
      save.onclick = async () => {
        const job = new AbortController();
        receiptJob = job;
        save.disabled = true;
        try {
          await saveReceipt(report, job.signal);
        } catch {
          if (!job.signal.aborted && shell.isConnected)
            message(
              "Could not save this receipt. Try again or download the report in Test run.",
              true,
            );
        } finally {
          save.disabled = false;
        }
      };
      const zip = el<HTMLButtonElement>("export");
      zip.onclick = async () => {
        const request = revision;
        zip.disabled = true;
        try {
          const bytes = await exportRegression(report);
          if (request === revision && shell.isConnected)
            download(`permitlab-${report.hash.slice(0, 10)}.zip`, bytes, "application/zip");
        } catch {
          if (request === revision && shell.isConnected)
            message(
              "Could not prepare this ZIP. Retry the export or download the report in Test run.",
              true,
            );
        } finally {
          zip.disabled = false;
        }
      };
    } catch (e) {
      result.replaceChildren();
      message(e instanceof Error ? e.message : "Check the amounts before running.", true);
    }
  }
  async function execute(mode: "run" | "find" | "fix") {
    if (pending) return;
    invalidate();
    try {
      if (mode === "find") {
        if (!search) {
          search = { cases: paymentCases(draft), index: 0 };
          originalPayments ??= [...draft.amounts];
        } else {
          search.index = (search.index + 1) % search.cases.length;
        }
        draft = { ...draft, amounts: [...search.cases[search.index].amounts] };
      }
      if (mode === "fix") {
        draft = { ...draft, cap: draft.budget };
        search = undefined;
      }
      if (mode !== "run") rows();
      model();
    } catch (e) {
      message(e instanceof Error ? e.message : "Check the limits and payments.", true);
      focusStatus();
      return;
    }
    pending = true;
    showCase();
    fields.disabled = true;
    result.setAttribute("aria-busy", "true");
    message("Running signed payments on the isolated Soroban host…");
    try {
      const report = await runTrial(structuredClone(draft), local.signal);
      if (local.signal.aborted || !shell.isConnected) return;
      const prior = saved?.report;
      const before =
        prior && prior.specHash === report.specHash && prior.fixtureLimit !== report.fixtureLimit
          ? prior
          : undefined;
      saved = { report, before };
      visible = true;
      const failed = report.results.findIndex((r) => r.verdict === "FAIL");
      const note = failed >= 0 ? `Policy mismatch on payment ${failed + 1}` : "Signed run complete";
      const passed = report.results.filter((r) => r.verdict === "PASS").length;
      const summary =
        report.results.length === 1
          ? `Wallet ${report.run.steps[0].observed === "allow" ? "approved" : "denied"} the payment`
          : `${passed} of ${report.results.length} checks passed`;
      message(`${note} · ${summary}.`);
      preview(true);
    } catch (e) {
      if (local.signal.aborted || !shell.isConnected) return;
      message(e instanceof Error ? e.message : "The test did not finish. Try again.", true);
      localCommand(model().fixtureLimit);
      offline.open = e instanceof PlaygroundUnavailable;
    } finally {
      pending = false;
      if (!local.signal.aborted && shell.isConnected) showCase();
      fields.disabled = false;
      result.removeAttribute("aria-busy");
      if (!local.signal.aborted && shell.isConnected) {
        focusStatus();
      }
    }
  }
  el<HTMLFormElement>("form").onsubmit = (e) => {
    e.preventDefault();
    void execute("run");
  };
  el("find").onclick = next.onclick = () => execute("find");
  restore.onclick = () => {
    if (!originalPayments || pending) return;
    draft = { ...draft, amounts: originalPayments };
    edit(1);
  };
  el("add").onclick = () => {
    if (pending || draft.amounts.length >= 8) return;
    draft.amounts.push("");
    edit(draft.amounts.length);
  };
  el("reset").onclick = () => {
    draft = sample();
    edit();
    el("budget").focus();
  };
  el("yaml").onclick = () => download("permit.yaml", trialYaml(draft), "application/yaml");
  status.tabIndex = -1;
  rows();
  showCase();
  preview();
  return () => {
    receiptJob?.abort();
    local.abort();
  };
}
