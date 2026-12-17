import { TRUST } from "@we-the-rebel-alliance/plugin-contract/events"
import { COMMIT_INPUT, refusal, RegisterError, type MethodCall } from "@we-the-rebel-alliance/plugin-contract/register"
import { EMPTY_INPUT, type HandlerDeps } from "./deps.ts"

const REVOKE_RESULT = {
  type: "object",
  properties: {
    account: { type: "string", minLength: 1 },
    revoked: { type: "boolean" },
  },
  required: ["account", "revoked"],
  additionalProperties: false,
} as const

const REVOKE_OUTPUT = {
  type: "object",
  properties: {
    output: REVOKE_RESULT,
    trust: { type: "string", enum: [TRUST] },
  },
  required: ["output", "trust"],
  additionalProperties: false,
} as const

const PLAN_REVOKE_OUTPUT = {
  type: "object",
  properties: {
    method: { type: "string", enum: ["revoke"] },
    output: REVOKE_RESULT,
    changes: { type: "array", maxItems: 20, items: { type: "string", minLength: 1, maxLength: 500 } },
    cost: { type: "string" },
    trust: { type: "string", enum: [TRUST] },
  },
  required: ["method", "output", "changes", "cost", "trust"],
  additionalProperties: false,
} as const

/** Preview revoking one Jira account alias. */
export function planRevokeHandler() {
  return {
    description: "Preview revoking the Jira sign-in state for one account alias.",
    input: EMPTY_INPUT,
    output: PLAN_REVOKE_OUTPUT,
    async run(_input: Readonly<Record<string, unknown>>, call: MethodCall) {
      return {
        method: "revoke",
        output: { account: call.account, revoked: true },
        changes: [`Revoke the Jira sign-in state for account "${call.account}" only.`],
        cost: "Revoking local sign-in state is free.",
        trust: TRUST,
      }
    },
  }
}

/** Commit revoking one Jira account alias: clears cached owner and resets only that alias's connection. */
export function revokeHandler(deps: HandlerDeps) {
  return {
    description: "Revoke the Jira sign-in state for one account alias after preview confirmation.",
    input: COMMIT_INPUT,
    output: REVOKE_OUTPUT,
    async run(_input: Readonly<Record<string, unknown>>, call: MethodCall) {
      const plan = typeof call.plan === "object" && call.plan !== null && !Array.isArray(call.plan) ? (call.plan as Record<string, unknown>) : {}
      const output = typeof plan["output"] === "object" && plan["output"] !== null && !Array.isArray(plan["output"]) ? (plan["output"] as Record<string, unknown>) : {}
      if (plan["method"] !== "revoke" || output["account"] !== call.account) {
        throw new RegisterError(refusal("PLAN_INVALID", "The stored plan is not the preview plan_revoke answered", "Plan the revoke again, then commit the new planId."))
      }
      deps.owners.delete(call.account)
      await deps.revokeAccount?.(call.account, call.signal)
      return { output: { account: call.account, revoked: true }, trust: TRUST }
    },
  }
}
