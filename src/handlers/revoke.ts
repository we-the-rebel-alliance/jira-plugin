import { TRUST } from "@we-the-rebel-alliance/plugin-contract/events"
import { COMMIT_INPUT, refusal, RegisterError, type MethodCall } from "@we-the-rebel-alliance/plugin-contract/register"
import { EMPTY_INPUT } from "./deps.ts"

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

/** A refusal naming the real limitation: OpenCode owns the sign-in and exposes no plugin revocation. */
function cannotRevoke(account: string): RegisterError {
  return new RegisterError(
    refusal(
      "UNAVAILABLE",
      `This plugin cannot revoke the host-held Jira sign-in for ${account}: OpenCode 2.6.7 exposes no credential revocation to plugins`,
      "Sign out or remove the Jira credential in OpenCode's own connection settings, then reload OpenCode.",
    ),
  )
}

/** Preview revoking one Jira account alias: explicitly refused, never reported as a status mark. */
export function planRevokeHandler() {
  return {
    description:
      "Refuse revoking a Jira sign-in: OpenCode 2.6.7 holds the connection and exposes no plugin credential revocation, so nothing changes and no status is marked. Input: optional account alias. Use OpenCode's own sign-out instead.",
    input: EMPTY_INPUT,
    output: PLAN_REVOKE_OUTPUT,
    async run(_input: Readonly<Record<string, unknown>>, call: MethodCall) {
      throw cannotRevoke(call.account)
    },
  }
}

/** Commit revoking one Jira account alias: explicitly refused without touching the host or cached owner. */
export function revokeHandler() {
  return {
    description:
      "Refuse revoking a Jira sign-in after a revoke preview: the plugin holds no credential, changes nothing, never marks needs_auth and keeps cached owners. Input: only planId. Use OpenCode's connection settings.",
    input: COMMIT_INPUT,
    output: REVOKE_OUTPUT,
    async run(_input: Readonly<Record<string, unknown>>, call: MethodCall) {
      throw cannotRevoke(call.account)
    },
  }
}
