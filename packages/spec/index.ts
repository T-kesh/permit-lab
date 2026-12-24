import { StrKey } from "@stellar/stellar-sdk/base";
import { isAlias, isNode, isPair, isScalar, parseDocument, visit } from "yaml";
import { z } from "zod";
import type { Step } from "../shared/index.ts";

export const NATIVE_TOKEN = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const MAX_UNITS = (1n << 127n) - 1n;
const encoder = new TextEncoder();
const action = z.enum(["transfer", "admin"]);
const ledger = z.number().int().min(1).max(0xffffffff);
const capabilities = z.array(action).max(2);
const role = z
  .strictObject({ allow: capabilities, deny: capabilities })
  .refine(({ allow, deny }) => {
    const rules = [...allow, ...deny];
    return rules.length === 2 && new Set(rules).size === 2;
  }, "Declare transfer and admin once each, in either allow or deny");

// Human input and report input have different units. Never infer units from a value.
const units = z
  .string()
  .regex(/^[1-9][0-9]{0,38}$/, "Expected a positive integer string in stroops")
  .refine(
    (value) => value.length < 39 || (value.length === 39 && value <= MAX_UNITS.toString()),
    "Amount exceeds signed i128",
  );
const xlm = z
  .string()
  .regex(
    /^(0|[1-9][0-9]{0,31})(\.[0-9]{1,7})?$/,
    "Use a quoted XLM decimal with up to seven fractional digits",
  )
  .transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(7, "0")).toString();
  })
  .pipe(units);

function schema(amount: z.ZodType<string>) {
  return z
    .strictObject({
      version: z.literal(1),
      network: z.literal("testnet"),
      implementation: z.literal("oz-0.8.0"),
      account: z
        .string()
        .refine(
          (id) => id === "fixture" || (/^C[A-Z2-7]{55}$/.test(id) && StrKey.isValidContract(id)),
          "Use fixture or a valid Stellar contract address",
        ),
      token: z.strictObject({ id: z.literal(NATIVE_TOKEN), decimals: z.literal(7) }),
      actors: z.strictObject({ admin: role, spender: role }),
      limit: amount,
      windowLedgers: ledger,
      expiresAt: ledger.nullable(),
      execution: z.strictObject({ local: z.boolean(), testnet: z.boolean() }),
      steps: z
        .array(
          z.strictObject({
            id: z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/, "Use a lowercase scenario ID"),
            actor: z.enum(["admin", "spender"]),
            action,
            amount,
            expected: z.enum(["allow", "deny"]),
          }),
        )
        .min(1)
        .max(64),
    })
    .superRefine((spec, ctx) => {
      if (spec.account !== "fixture" && (spec.execution.local || spec.execution.testnet)) {
        ctx.addIssue({
          code: "custom",
          path: ["execution"],
          message: "Contract addresses are read-only. Disable both execution modes.",
        });
      }
      const ids = new Set<string>();
      spec.steps.forEach((step, i) => {
        if (ids.has(step.id)) {
          ctx.addIssue({
            code: "custom",
            path: ["steps", i, "id"],
            message: "Duplicate scenario ID",
          });
        }
        ids.add(step.id);
        if (step.expected === "allow" && spec.actors[step.actor].deny.includes(step.action)) {
          ctx.addIssue({
            code: "custom",
            path: ["steps", i, "expected"],
            message: "The actor denies this action",
          });
        }
      });
    });
}

const source = schema(xlm);
const normalized = schema(units);
export type Spec = Omit<z.infer<typeof normalized>, "steps"> & { steps: Step[] };

function validate(value: unknown, validator: typeof normalized): Spec {
  const result = validator.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    const message = issue?.code === "unrecognized_keys" ? "Unknown field" : issue?.message;
    throw new Error(`${issue?.path.join(".") || "PermitSpec"}: ${message}`);
  }
  // Capability sets have no ordering. Scenario order is part of the test.
  for (const actor of Object.values(result.data.actors)) {
    actor.allow.sort();
    actor.deny.sort();
  }
  return result.data;
}

export function validateNormalized(value: unknown): Spec {
  return validate(value, normalized);
}

function readDocument(text: string): unknown {
  const doc = parseDocument(text, {
    schema: "core",
    resolveKnownTags: false,
    uniqueKeys: true,
    prettyErrors: false,
  });
  const problem = doc.errors[0] ?? doc.warnings[0];
  if (problem) throw new Error(`Invalid YAML or JSON (${problem.code})`);
  if (doc.directives?.yaml.explicit) throw new Error("YAML directives are unsupported");
  visit(doc, (_, node, path) => {
    if (path.length > 16) throw new Error("PermitSpec is too deeply nested");
    if (
      isPair(node) &&
      (!isScalar(node.key) ||
        typeof node.key.value !== "string" ||
        ["<<", "__proto__", "prototype", "constructor"].includes(node.key.value))
    ) {
      throw new Error("Invalid mapping key");
    }
    if (isNode(node) && (isAlias(node) || node.anchor || node.tag)) {
      throw new Error("YAML anchors, aliases and tags are unsupported");
    }
    if (
      isScalar(node) &&
      typeof node.value !== "string" &&
      (node.source !== String(node.value) ||
        (typeof node.value === "number" && !Number.isSafeInteger(node.value)))
    ) {
      throw new Error("Use plain integers, true, false or explicit null");
    }
  });
  return doc.toJS({ maxAliasCount: 0 });
}

export function parseSpec(text: string): Spec {
  if (typeof text !== "string" || text.length > 65536 || encoder.encode(text).length > 65536) {
    throw new Error("Expected up to 64 KiB of PermitSpec text");
  }
  try {
    return validate(readDocument(text), source);
  } catch (error) {
    if (error instanceof RangeError) throw new Error("PermitSpec is too deeply nested");
    throw error;
  }
}

// PermitLab canonical JSON uses UTF-16 key order and safe integer numbers only.
export function canonical(value: unknown): string {
  function encode(item: unknown, depth: number): string {
    if (depth > 64) throw new Error("JSON too deeply nested or cyclic");
    if (
      item === null ||
      typeof item === "string" ||
      typeof item === "boolean" ||
      (typeof item === "number" && Number.isSafeInteger(item))
    )
      return JSON.stringify(item);
    if (Array.isArray(item) && Object.keys(item).length === item.length) {
      return `[${Array.from(item, (child) => encode(child, depth + 1)).join(",")}]`;
    }
    if (
      typeof item === "object" &&
      (Object.getPrototypeOf(item) === Object.prototype || Object.getPrototypeOf(item) === null)
    ) {
      const record = item as Record<string, unknown>;
      const fields = Object.keys(record)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${encode(record[key], depth + 1)}`);
      return `{${fields.join(",")}}`;
    }
    throw new Error("Expected JSON with safe integer numbers");
  }
  return encode(value, 0);
}

export async function digest(value: unknown): Promise<string> {
  const bytes = await globalThis.crypto.subtle.digest("SHA-256", encoder.encode(canonical(value)));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
