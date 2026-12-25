# PermitLab Studio design brief

## Interface revision · 25 December

The first screen presents an interactive example. Switch between a Testnet recording and two local cap settings while the same YAML excerpt stays visible. On narrow screens the changing results come first. Open the selected report to see the specification and observation in separate columns for every scenario. Compatible comparisons show both sets of decisions. Edited drafts have their own preview and cannot change the signed recordings.

The vermilion printer in `apps/web/printer.webp` is AI-generated artwork. The receipt is selectable HTML populated from the verified report. The stamp grades the selected payment against the developer’s rule. It can show PASS when the wallet denies a request and FAIL when it approves one. Printing and stamping run once when a selection changes, with a static version for reduced motion. The landing page pairs Geist with a system serif for the italic line. The workspace uses Geist and Geist Mono with bundled licenses, visible navigation, keyboard controls and mobile payment rows. See [Studio](../studio.md) for shipped behavior. The initial brief below records the original targets.

## Original proposal · 24 December

## First visit

Use the wordmark **PermitLab** beside a small cobalt P. Draw its bowl as an open right bracket with a square point just past the opening. Repeat that point at the spending boundary in the example. Keep the mark legible in one color at 16 px. Reuse it for the favicon and app icon. Build the social preview from the wordmark, headline and actual example after the interface exists.

**Test permissions before trusting them.**

For Stellar smart account developers. Compare the payments a signer should be able to make with what the account allowed.

Lead with **Open recorded run** and **Read the quickstart**. Beside the introduction, show the [captured Testnet experiment](../architecture/authorization-proof.md) as a compact payment statement. Render from the source file. Label it “Recorded on Stellar Testnet” with its capture date. Show a 5 XLM allowance, a confirmed 2 XLM payment, then an attempted 3.0000001 XLM against the remaining 3 XLM. Align decimal places and underline the final digit. Explain that one stroop exceeded the allowance and label the rejection “Enforced simulation”. Only the confirmed payment has a transaction link. Give the same information in text. Never invent a run count, score or live indicator.

## Studio

Use a static TypeScript application with shared validation, comparison and evidence logic. Bundle the example and styles locally. Files stay in browser memory. Do not request a wallet, accept secrets, use analytics, fetch imported URLs or send transactions. Inspection of captured data must show its timestamp. If current network checks require the CLI, show the exact tested command and explain how to import its result.

Use a persistent project name, active view and source label such as “Imported report” or “Recorded example”. Keep execution mode on each result. A 216 px navigation column anchors the following views. Combine related tasks and omit links until their destination works.

| View | Primary decision and action |
| --- | --- |
| Runs | Start with the selected report. Show incomplete coverage before successful outcomes. Filter by verdict and open a scenario for expected and observed decisions, execution mode, ledger, state changes, diagnostics and reproduction steps. List only runs actually loaded. |
| Account | Inspect the recorded implementation, full contract ID, rule, signer, policy and window. Distinguish unavailable fields from absent rules. Pair abbreviated addresses with accessible full values and explicit copy actions. |
| Specification | Import or edit text. Validate against the shared schema, link errors to fields, preview ordered scenarios and download the edited specification. Preserve the draft on errors. Show a local execution command only for a valid plan. |
| Compare | Label baseline and candidate by name, source and capture time. State incompatibilities before changes. Separate new failures, resolved failures, lost coverage, unsupported cases and uncertain outcomes. Compare the same scenario side by side, stacked in that order on mobile. |
| Evidence | Import or download a report. Distinguish format validity, checksum match, network lookup and interpretation. Give each check its own result or reason it was unavailable. Include transaction links only for validated Testnet references. |
| Quickstart | Use the documented installation, execution and CI commands. Give feedback on copy success or failure. Link to security limits and supported accounts. |

When empty, offer **Import report** or **Open recorded run**. During processing, announce the current task. For malformed input, say what to correct and preserve the last usable report. When a filter excludes every row, offer **Clear filters**. Keep a rejected payment separate from the test verdict. An expected policy denial can pass the test.

## Tokens and accessibility

| Role | Values |
| --- | --- |
| Surface | Paper `#FFFFFF`, canvas `#F5F7FC`, selected row `#EBF1FF` |
| Text and actions | Ink `#111D36`, secondary `#475974`, cobalt `#1848CE`, hover `#1038A7`. White text on cobalt. Underline inline links. |
| Status | Pass `#17623F`, fail `#A02228`, inconclusive `#8C330D`, error `#6B3F90`, unsupported `#475974`. Always include a visible word. |
| Lines and focus | 1 px `#D9E0ED` decorative dividers. Use `#738199` for required control boundaries. Use a 3 px cobalt focus outline with a 2 px white separation. Keep outlines visible under sticky controls. |
| Type | `system-ui, sans-serif` for native interface text. `ui-monospace, Consolas, monospace` for exact amounts, commands and IDs. Use rem units equivalent to 14/20 px for metadata, 16/24 for body and inputs, 24/32 for view titles and 36–52 for the landing headline. Weights 400 and 600. |
| Rhythm | 4, 8, 12, 16, 24, 32, 48 and 64 px. Radius 4 px for controls and 8 px for panels. No elevation except overlays with `0 8px 24px #111D361A`. State transitions 120 ms, disabled under reduced motion. |
| Layout | 320–767 px uses one column, 16 px gutters, an expandable navigation menu and labeled result rows. At 768 px use 24 px gutters and a wider comparison when it fits. At 1024 px show the navigation column. At 1280 px allow a detail pane. Cap total width at 1440 px. Wrap IDs and allow local scrolling for code. |

Calculated using [WCAG relative luminance](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance) across all three solid surfaces. Minimum unrounded ratios exceed 6.29:1 for text, 6.49:1 for cobalt focus and 3.48:1 for control borders. White on cobalt exceeds 7.34:1. The divider alone is insufficient as a control boundary. Recheck actual rendered colors, states and overlays.

Before release, inspect screenshots at 320, 375, 390, 428, 768, 1024 and 1440 px, including long addresses and errors. Test 400% zoom and keyboard-only use, skip link, heading order, visible focus, return focus after closing details, announced updates and reduced motion. Aim for 44 px action targets. Check [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) including [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).

## Design references

Primary documentation reviewed 24 December 2026. [Primer navigation](https://primer.style/product/ui-patterns/navigation/) informed project orientation. [Carbon tables](https://carbondesignsystem.com/components/data-table/usage/) informed nearby filters and progressive detail. [GitHub Actions logs](https://docs.github.com/en/actions/how-tos/monitor-workflows/use-workflow-run-logs) informed the path from result to diagnostics. [GitLab test reports](https://docs.gitlab.com/ci/testing/unit_test_reports/) informed comparison categories. [MDN font families](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/generic-family) informed the offline type choices. Review native font metrics on multiple platforms.
