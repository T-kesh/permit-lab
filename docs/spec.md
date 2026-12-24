# PermitSpec v1

Write the intended behavior before inspecting the account. The [YAML](../examples/payment-account/permit.yaml) and [JSON](../examples/payment-account/permit.json) examples describe the same two requests. The spender should be able to transfer 2 test XLM. The next request for 3.0000001 test XLM would put cumulative spending one stroop above the 5 XLM cap, so the developer expects a denial. Changing the observed fixture cap must leave this expectation intact.

## Fields

Every field is required. Unknown fields fail validation.

| Field | Accepted value and meaning |
| --- | --- |
| `version`, `network`, `implementation` | The number `1`, `testnet` and `oz-0.8.0`. The implementation label describes the target. Verify the deployed code independently. |
| `account` | Use `fixture` for an isolated run. A checksummed Stellar contract address beginning with C is a read-only reference and requires both execution flags to be false. |
| `token.id`, `token.decimals` | Native Testnet asset contract `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` and the number `7`. A local fixture uses the same precision with its own identity. |
| `actors.admin`, `actors.spender` | Each actor declares `allow` and `deny` arrays. Put each of `transfer` and `admin` in exactly one array. A role may permit transfers while an individual request exceeds its allowance. An explicit role denial precludes an expected allow. |
| `limit` | Positive XLM amount string for the spender's cumulative cap. |
| `windowLedgers` | Integer from 1 to 4294967295 giving the intended spending window in ledgers. |
| `expiresAt` | Explicit `null` for no rule expiry or an absolute ledger number from 1 to 4294967295. Keep this distinct from a signature's expiry and the spending window. |
| `execution.local`, `execution.testnet` | Booleans restricting eligible runners. Testnet writes also require separate operator consent and an isolated fixture. Parsing a document cannot submit a transaction. |
| `steps` | One to 64 ordered requests for the same initial fixture and subsequent state. |
| `steps[].id` | Unique within the document. Use 1 to 64 lowercase ASCII letters, digits, underscores or hyphens, starting with a letter. |
| `steps[].actor`, `steps[].action` | Actor `spender` or `admin` and action `transfer` or `admin`. The latter describes administrative access. |
| `steps[].amount`, `steps[].expected` | A positive XLM amount string and an explicit `allow` or `deny`. The common step shape requires an amount even for reserved administrative scenarios. |

Schema support can exceed runner coverage. An adapter must identify unsupported roles, admin operations, expiry, windows or sequence shapes explicitly. See the [authorization experiment](architecture/authorization-proof.md) for the behavior demonstrated so far.

## Numeric and input boundaries

Quote monetary values in YAML and JSON. One XLM is 10,000,000 stroops. Write `"0.0000001"` for one stroop. Use decimal digits with an optional fractional part of one to seven digits. Signs, leading zeroes on multi-digit whole parts, exponents, zero and values above 17014118346046923173168730371588.4105727 XLM are rejected. Conversion pads the fraction and uses integer arithmetic.

Supply one document up to 65,536 UTF-8 bytes. The parser accepts JSON through the YAML 1.2 core schema, rejects duplicate or complex keys, aliases, anchors, explicit tags, merge keys, excessive nesting and parser warnings. Use literal lowercase booleans, explicit `null` and plain decimal integers for non-string scalars. Omitted expiry is invalid.

## Normalization and hashing

The browser-compatible [spec module](../packages/spec/index.ts) exposes the following operations.

- `parseSpec(text)` reads source XLM values once and returns a validated spec with amounts and cap represented as integer stroop strings. It sorts each capability array and preserves scenario order.
- `validateNormalized(value)` accepts the same shape from an evidence object, with positive integer stroop strings already in place. Use this entry point when rechecking a report. Passing a normalized spec back through the source parser would multiply its amounts by 10,000,000.
- `canonical(value)` serializes JSON with no extra whitespace, sorting object keys by UTF-16 code units at each level. Arrays keep their order. Numbers must be safe integers. Use plain JSON data at most 64 levels deep.
- `await digest(value)` returns lowercase hexadecimal SHA-256 over the UTF-8 canonical representation using Web Crypto. For the source examples, `await digest(parseSpec(text))` gives `d1a1331e4158a0389968067f6a49d9b236f907cffe7fe7e36261be632037a4a1`. Compare against a trusted digest. A digest alone cannot authenticate a report's author or prove what happened on Testnet.

From the repository root with dependencies installed, run `node --test packages/spec/index.test.ts` to check both examples, units, input rejection and hashing.
