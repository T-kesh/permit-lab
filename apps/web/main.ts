import sample from "../../examples/payment-account/permit.yaml";
import fixed from "../../examples/regression-demo/corrected.json";
import raised from "../../examples/regression-demo/raised.json";
import seeded from "../../examples/regression-demo/seed-42.json";
import recorded from "../../examples/regression-demo/testnet.json";
import { plan } from "../../packages/engine/index.ts";
import { type Report, verifyReport } from "../../packages/evidence/index.ts";
import { compare } from "../../packages/reporting/index.ts";
import { digest, parseSpec } from "../../packages/spec/index.ts";

const root = document.querySelector<HTMLDivElement>("#app") as HTMLDivElement;
const repo = "https://github.com/T-kesh/permit-lab";
const esc = (s: unknown) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const mono = (s: unknown) => `<code>${esc(s)}</code>`;
const money = (s: string) =>
  `${BigInt(s) / 10000000n}.${s.padStart(7, "0").slice(-7)}`.replace(/0+$/, "").replace(/\.$/, "");
const brand = `<a class="brand" href="#home"><img alt="" src="./mark.svg" width="33" height="33">PermitLab</a>`;
const nav = {
  run: "Test run",
  spec: "PermitSpec",
  inspect: "Inspector",
  compare: "Compare",
  evidence: "Evidence",
  guide: "Guide",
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
  `<button id="${id}" class="${primary ? "primary" : ""}">${title}</button>`;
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
  return `<label>${label}<select id="${id}">${reports.map((_, i) => `<option ${value === i ? "selected" : ""} value="${i}">${esc(names[i])}</option>`).join("")}</select></label>`;
}
const file = (id: string, label: string, accept = ".json") =>
  `<label class="file">${label}<input type="file" id="${id}" accept="${accept}"></label>`;
const pair = (key: string, value: unknown) =>
  `<div class="pair"><dt>${esc(key)}</dt><dd>${mono(value)}</dd></div>`;
const runSource = (r: Report) =>
  `${selected > 3 ? "Imported report" : "Recorded example"} · ${r.environment === "local" ? "Local Soroban (test asset in XLM units)" : "Stellar Testnet"} · ${new Date(r.capturedAt).toISOString().slice(0, 10)} UTC`;
function landing() {
  const r = get(0);
  const [first, second] = r.run.steps;
  return `<div class="home"><header>${brand}<nav><a href="#guide">Guide</a><a href="${repo}">GitHub ↗</a><a class="button" href="#run">Studio <span aria-hidden="true">→</span></a></nav></header>
 <main><div class="intro"><div class="pitch">
 <div class="kicker"><i></i> Stellar smart accounts</div>
 <h1>Test permissions<br>before <em>trusting</em><br><em>them.</em></h1>
 <p>Define what a signer can spend. Run signed payments against a Stellar smart account and catch permission changes before release.</p>
 <div class="actions"><a id="recorded" class="button primary" href="#run">Open recorded run <span aria-hidden="true">→</span></a><a href="#guide">Read quickstart</a></div>
 </div>
 <div class="blueprint"><div class="ticket">
 <div class="flex"><strong>Spending limit</strong><span class="ref">RULE 01</span></div>
 <div class="big">${money(r.fixtureLimit)} <small>XLM</small></div>
 <div class="ruler"><b></b><i></i></div>
 <div class="flex small"><span>${money(first.after.spent)} spent</span><span>${money(String(BigInt(r.fixtureLimit) - BigInt(first.after.spent)))} remaining</span></div>
 <div class="receipt"><div><strong>First payment</strong><small>Confirmed on Testnet</small></div><code>${money(first.amount)} XLM</code></div>
 <div class="receipt"><div><strong>Next payment</strong><small>Enforced simulation</small></div><code>${money(second.amount).slice(0, -1)}<mark>${second.amount.slice(-1)}</mark> XLM</code></div>
 <div class="note"><strong>✓ Denied as expected</strong><span>One stroop over the limit</span></div>
 </div><div class="annotation">Recorded on Stellar Testnet · 24 Dec 2026</div></div></div>
 <section class="strip"><div><b>01</b><h2>Define the rule</h2><p>Write expected payments and denials in YAML or JSON.</p><a href="#spec">View PermitSpec →</a></div><div><b>02</b><h2>Compare behavior</h2><p>See how the same signer behaves under two different limits.</p><a href="#compare">Compare runs →</a></div><div><b>03</b><h2>Check the evidence</h2><p>Review balances, error codes and transaction references.</p><a href="#evidence">Verify evidence →</a></div></section>
 </main><footer>PermitLab · Open source under MIT<a href="${repo}">Source code ↗</a></footer></div>`;
}
function context() {
  return `<div class="actions context">${field("selected", "Run", selected)}${file("report-file", "Import report")}${btn("save", "Download report")}</div><p class="small">${runSource(get(selected))}</p>${status}`;
}
function runPage() {
  const r = get(selected);
  return `${context()}<div class="stats"><div>Required checks<strong>${r.results.filter((i) => i.verdict === "PASS").length} of ${r.results.length} passed</strong></div><div>Expected cap<strong>${money(r.spec.limit)} XLM</strong></div><div>Fixture cap<strong>${money(r.fixtureLimit)} XLM</strong></div></div>
 <div class="flex"><h2>Payment sequence</h2><label>Filter<select id="filter">${["all", "PASS", "FAIL", "INCONCLUSIVE", "UNSUPPORTED", "ERROR"].map((v) => `<option ${v === filter ? "selected" : ""} value="${v}">${v === "all" ? "All results" : v}</option>`).join("")}</select></label></div>
 <div class="rows">${
   r.results
     .filter((i) => filter === "all" || filter === i.verdict)
     .map((i) => {
       const o = i.observation;
       return `<details data-scenario="${i.id}"><summary><span>${pill(i.verdict)}<b>${esc(i.id)}</b></span><span>${o ? `${money(o.amount)} XLM` : ""} <code>${esc(o?.mode ?? "incomplete")}</code></span></summary>
 <p>${esc(i.reason)}</p><dl>${pair("Expected", i.expected)}${pair("Observed", o?.observed ?? "unknown")}${o ? pair("Ledger", o.ledger) + pair("Policy error", o.code ?? "None") + pair("Wallet · XLM", `${money(o.before.wallet)} → ${money(o.after.wallet)}`) + pair("Recipient · XLM", `${money(o.before.recipient)} → ${money(o.after.recipient)}`) + pair("Spent · XLM", `${money(o.before.spent)} → ${money(o.after.spent)}`) : ""}</dl></details>`;
     })
     .join("") || "<p>No results match this filter.</p><button id=clear>Clear filters</button>"
 }</div>
 <p class="small">Expand a payment for balances and diagnostics. <a href="#guide">Reproduce the sequence with the CLI</a>.</p>
 <div class="actions"><a href="#evidence">Review evidence →</a><a href="#compare">Compare runs →</a></div>`;
}
function comparePage() {
  const diff = compare(get(base), get(candidate));
  return `<p>Compare the same payment sequence before and after a change. Import other reports from <a href="#run">Test run</a>.</p>
 <div class="actions context">${field("baseline", "Baseline", base)}${field("candidate", "Candidate", candidate)}${btn("compare", "Compare runs", true)}${btn("swap", "Swap runs")}</div>
 <section id="comparison"><h2>${!diff.compatible ? "Incompatible runs" : diff.exitCode === 2 ? "Candidate failed a required check" : "All candidate checks passed"}</h2>
 <div class="compare-caps">${[base, candidate].map((index, i) => `<div><strong>${i === 0 ? "Baseline" : "Candidate"} · ${money(get(index).fixtureLimit)} XLM</strong><p class="small">${index > 3 ? "Imported" : "Recorded"} · ${esc(get(index).environment)} · ${esc(get(index).capturedAt)}</p></div>`).join("")}</div>
 <p>Exit ${diff.exitCode} · ${esc(names[base])} → ${esc(names[candidate])}</p>
 ${diff.warnings.map((w) => `<p class="wait">${esc(w)}</p>`).join("")}
 ${diff.changes.map((c) => `<div class="change"><b class="${c.kind === "regression" ? "problem" : c.kind === "resolved" ? "ok" : ""}">${esc(c.kind)}</b><div>${mono(c.id)}<p>${esc(c.detail)}</p></div></div>`).join("") || "No changes detected."}</section>${status}`;
}
function evidencePage() {
  const r = get(selected),
    id = r.run.identity;
  return `${context()}<div class="actions">${btn("verify", "Verify evidence", true)}${btn("copyhash", "Copy hash")}</div>
 <p>Recheck the file’s integrity and verdicts. A valid checksum cannot establish who produced a report or confirm a network transaction.</p>
 <dl>${pair("Methods", Array.from(new Set(r.run.steps.map((o) => o.mode))).join(", "))}${pair("SHA-256", r.hash)}${pair("Spec digest", r.specHash)}${pair("Git revision", r.commit)}${pair("Captured", r.capturedAt)}${pair("Account", id.account)}${pair("Policy", id.policy)}${pair("Verifier", id.verifier)}${pair("Account WASM", id.hashes.account)}${pair("Policy WASM", id.hashes.policy)}${pair("Verifier WASM", id.hashes.verifier)}${pair("Seed", r.seed ?? "None")}</dl>
 ${r.run.steps.map((o) => (o.hash ? `<a class="tx" href="https://stellar.expert/explorer/testnet/tx/${o.hash}">View Testnet transaction ↗ ${mono(o.hash)}</a>` : "")).join("")}
 ${r.environment === "testnet" ? "<p>The denial was simulated. Use the CLI to check confirmed transactions separately. The explorer link shares the transaction hash with Stellar Expert.</p>" : ""}`;
}
function specPage() {
  return `<p>Write independent expectations in YAML or JSON. Quote XLM amounts and set each expected decision to allow or deny. Changes stay in this tab. <a href="${repo}/blob/HEAD/docs/spec.md">Field guide</a></p>
 <div class="actions">${btn("validate", "Validate spec", true)}${file("spec-file", "Import spec", ".yaml,.yml,.json")}${btn("export", "Download spec")}</div>${status}
 <label>Specification<textarea id="spec-editor" spellcheck="false" autocomplete="off">${esc(draft)}</textarea></label>
 <div id="preview"></div>`;
}
function inspector() {
  const r = get(selected);
  return `<p>Read rules 0 and 1 on a compatible Testnet account. Inspect account sends the address to the Stellar Testnet RPC. It never signs a transaction.</p>
 <label>Contract address<input id="account" value="${r.environment === "testnet" ? r.run.identity.account : get(0).run.identity.account}" autocomplete="off"></label>
 <div class="actions">${btn("inspect", "Inspect account", true)}</div>${status}
 <div id="inspection"><h2>Recorded Testnet account</h2><p>24 December 2026 · Example from the signed experiment</p><dl>${pair("Account", get(0).run.identity.account)}${pair("Admin", get(0).run.identity.admin)}${pair("Spender", get(0).run.identity.spender)}${pair("Policy", get(0).run.identity.policy)}${pair("Limit", `${money(get(0).fixtureLimit)} XLM`)}${pair("Window", `${get(0).spec.windowLedgers} ledgers`)}</dl></div>`;
}
function guide() {
  return `<p>PermitLab Studio reads reports and checks specifications locally. For signed tests, use the CLI on your own machine.</p>
 <h2>Quickstart</h2><p>Clone <a href="${repo}">the repository ↗</a> and install Node 24 and pnpm 12.21.0.</p>
 ${[
   [
     "Install the workspace",
     "pnpm install --frozen-lockfile --ignore-scripts\nnpm ci --prefix scripts/deploy-testnet --ignore-scripts --no-audit --no-fund",
   ],
   [
     "Validate expectations",
     "node apps/cli/index.ts validate examples/payment-account/permit.yaml",
   ],
   [
     "Replay the comparison",
     "node apps/cli/index.ts diff examples/regression-demo/raised.json examples/regression-demo/corrected.json",
   ],
   ["Verify a saved report", "node apps/cli/index.ts verify examples/regression-demo/testnet.json"],
 ]
   .map(
     ([label, cmd]) =>
       `<section class="snippet"><div class="flex"><strong>${label}</strong><button data-copy>Copy command</button></div><pre>${esc(cmd)}</pre></section>`,
   )
   .join("")}
 <h2>Run your own checks</h2><p><a href="${repo}/tree/HEAD/runners/soroban-local">Build the local runner ↗</a>, then use the CLI to export a report. Open <a href="#run">Test run</a> and select Import report.</p>
 <pre>node apps/cli/index.ts test examples/payment-account/permit.yaml --out run.json</pre>
 <p>Read the <a href="${repo}/blob/HEAD/docs/ci.md">GitHub Actions guide</a> for an example of a signed regression check. Only isolated fixtures support execution. Passing checks cover the tested sequence. They cannot guarantee account security.</p>${status}`;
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
  on("clear", () => {
    filter = "all";
    render();
    q("filter").focus();
  });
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
  const choices = () => {
    base = Number(q<HTMLSelectElement>("baseline").value);
    candidate = Number(q<HTMLSelectElement>("candidate").value);
  };
  for (const id of ["baseline", "candidate"])
    select(id, () => {
      choices();
      q("comparison").hidden = true;
      feedback("Select Compare runs to update the results.");
    });
  on("compare", () => {
    choices();
    render();
    feedback("Comparison complete.");
    q("compare").focus();
  });
  on("swap", () => {
    choices();
    [base, candidate] = [candidate, base];
    render();
    feedback("Runs swapped and compared.");
    q("swap").focus();
  });
  on("save", () =>
    download(
      `permitlab-${get(selected).hash.slice(0, 10)}.json`,
      JSON.stringify(get(selected), null, 2),
    ),
  );
  on("verify", async () => {
    try {
      await verifyReport(JSON.stringify(get(selected)));
      if (active())
        feedback("Integrity and verdicts verified offline. Network references were not checked.");
    } catch {
      if (active()) feedback("Evidence verification failed.", true);
    }
  });
  const copy = async (t: string) => {
    try {
      await navigator.clipboard.writeText(t);
      feedback("Copied to clipboard.");
    } catch {
      feedback("Copy unavailable. Select the text to copy it.", true);
    }
  };
  on("copyhash", () => copy(get(selected).hash));
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-copy]"))
    b.onclick = async () => {
      await copy(b.parentElement?.nextElementSibling?.textContent ?? "");
      b.textContent = q("feedback").textContent?.startsWith("Copied") ? "Copied" : "Copy command";
    };
  const validate = async () => {
    try {
      const snapshot = draft,
        spec = parseSpec(snapshot),
        local = plan(spec, "local"),
        hash = await digest(spec);
      if (!active() || snapshot !== draft) return;
      feedback(`Valid PermitSpec · ${spec.steps.length} steps`);
      q("preview").innerHTML =
        `<h2>Local plan</h2>${local.unsupported ? `<p class="wait">${esc(local.unsupported)}</p>` : `<dl>${spec.steps.map((s) => pair(s.id, `${s.actor} · ${s.action} ${money(s.amount)} XLM · expect ${s.expected}`)).join("")}</dl>`}${mono(hash)}`;
    } catch (e) {
      if (active()) {
        feedback(e instanceof Error ? e.message : "Invalid specification", true);
        q("preview").replaceChildren();
      }
    }
  };
  if (view === "spec") {
    q<HTMLTextAreaElement>("spec-editor").oninput = (e) => {
      draft = (e.target as HTMLTextAreaElement).value;
      q("preview").replaceChildren();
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
        if (reports.length >= 24) throw Error();
        selected = reports.push(report) - 1;
        names.push(`Imported · ${report.hash.slice(0, 10)}`);
        filter = "all";
        render();
        feedback("Report imported. Integrity and verdicts verified offline.");
      } catch (error) {
        if (active())
          feedback(
            id === "spec-file"
              ? "Could not import the spec. Maximum size is 64 KiB."
              : error instanceof Error && error.message === "Report checksum mismatch."
                ? "Report checksum mismatch. Choose the original report."
                : "Report rejected. Choose a valid PermitLab report up to 256 KiB. The previous run remains selected.",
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
function render() {
  generation++;
  view = location.hash.slice(1);
  if (!Object.hasOwn(nav, view)) {
    view = "home";
    root.innerHTML = landing();
    on("recorded", () => {
      selected = 0;
      filter = "all";
    });
    document.title = "PermitLab · Stellar authorization tests";
    return;
  }
  const route = view as keyof typeof nav;
  const pages = {
    run: runPage,
    spec: specPage,
    inspect: inspector,
    compare: comparePage,
    evidence: evidencePage,
    guide,
  };
  document.title = `${nav[route]} · PermitLab`;
  root.innerHTML = `<div class="shell"><button id="skip">Skip to results</button><aside>${brand}<div class="small">Studio</div>
 <nav>${Object.entries(nav)
   .map(
     ([id, text], i) =>
       `<a href="#${id}" ${id === view ? 'aria-current="page"' : ""}>${icon(i)}${text}</a>`,
   )
   .join("")}</nav>
 <a href="${repo}" class="source">GitHub ↗</a></aside>
 <main><div class="flex bar"><strong>Payment account</strong><span class="small">Read-only Studio</span></div>
 <article><h1 tabindex="-1">${nav[route]}</h1>${pages[route]()}</article></main></div>`;
  on("skip", () => root.querySelector("h1")?.focus());
  events();
}
try {
  for (const data of [recorded, fixed, raised, seeded])
    reports.push(await verifyReport(JSON.stringify(data)));
  render();
  addEventListener("hashchange", () => {
    render();
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  });
} catch {
  root.textContent =
    "Could not verify the bundled examples. Open this page on localhost or HTTPS and reload.";
}
