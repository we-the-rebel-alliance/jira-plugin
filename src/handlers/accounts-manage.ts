/**
 * `accounts_add` and `accounts_remove`: runtime management of dynamic Jira accounts on the primary `jira` RPC door,
 * backed by `createDynamicAccountsManager` (`accounts.dynamic.v1` in plugin storage).
 */
import {
  ACCOUNTS_ADD_SCHEMA,
  ACCOUNTS_REMOVE_SCHEMA,
  type DynamicAccountAddInput,
  type DynamicAccountAddOutput,
  type DynamicAccountErrorCode,
  type DynamicAccountRemoveInput,
  type DynamicAccountRemoveOutput,
  type DynamicAccountResult,
} from "@we-the-rebel-alliance/plugin-contract/accounts"
import type { ErrorCode } from "@we-the-rebel-alliance/plugin-contract/events"
import type { JsonSchema } from "@we-the-rebel-alliance/plugin-contract/manifest"
import { refusal, RegisterError, type MethodHandler } from "@we-the-rebel-alliance/plugin-contract/register"
import { validateDynamicAccountProfile } from "../accounts.ts"
import type { HandlerDeps } from "./deps.ts"

const ADD_OUTPUT: JsonSchema = {
  type: "object",
  properties: {
    alias: { type: "string", minLength: 1 },
    name: { type: "string", minLength: 1 },
    addedAt: { type: "string", minLength: 1 },
    label: { type: "string", minLength: 1 },
    ownerId: { type: "string", minLength: 1 },
    problems: { type: "array", items: { type: "string" } },
  },
  required: ["alias", "name", "addedAt", "problems"],
  additionalProperties: false,
}

const REMOVE_OUTPUT: JsonSchema = {
  type: "object",
  properties: {
    alias: { type: "string", minLength: 1 },
    name: { type: "string", minLength: 1 },
    removed: { type: "boolean", const: true },
    problems: { type: "array", items: { type: "string" } },
  },
  required: ["alias", "name", "removed", "problems"],
  additionalProperties: false,
}

/** Dynamic account add/remove hooks wired into `HandlerDeps` by `setup`. */
export interface DynamicAccountsController {
  add(input: DynamicAccountAddInput): Promise<DynamicAccountResult<DynamicAccountAddOutput>>
  remove(input: DynamicAccountRemoveInput): Promise<DynamicAccountResult<DynamicAccountRemoveOutput>>
}

function errorCodeFor(code: DynamicAccountErrorCode): ErrorCode {
  if (code === "ACCOUNT_UNKNOWN") return "ACCOUNT_UNKNOWN"
  if (code === "UNSUPPORTED") return "UNAVAILABLE"
  return "INPUT_INVALID"
}

/** `accounts_add`: add a dynamic Jira account alias at runtime without restarting the plugin. */
export function accountsAddHandler(deps: HandlerDeps): MethodHandler {
  return {
    description:
      "Add a dynamic Jira account alias at runtime without restarting the plugin. Inputs: optional alias, empty profile, label and ownerId. Persists to plugin storage, registers the alias's MCP server, and leaves existing accounts untouched.",
    input: ACCOUNTS_ADD_SCHEMA,
    output: ADD_OUTPUT,
    async run(input) {
      if (deps.dynamicAccounts === undefined) {
        throw new RegisterError(
          refusal(
            "UNAVAILABLE",
            "dynamic account management is not enabled in this runtime",
            "Configure accounts in opencode.json, or start the plugin with storage support.",
          ),
        )
      }
      const profile = typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>).profile : undefined
      const profileCheck = validateDynamicAccountProfile(profile)
      if (!profileCheck.ok) {
        throw new RegisterError(refusal("INPUT_INVALID", profileCheck.what, profileCheck.next))
      }
      const result = await deps.dynamicAccounts.add(input as DynamicAccountAddInput)
      if (!result.ok) {
        throw new RegisterError(refusal(errorCodeFor(result.code), result.what, result.next))
      }
      return result.value
    },
  }
}

/** `accounts_remove`: remove one dynamic Jira account alias at runtime without disturbing sibling accounts. */
export function accountsRemoveHandler(deps: HandlerDeps): MethodHandler {
  return {
    description:
      "Remove one dynamic Jira account alias at runtime without disturbing other accounts. Input: alias. Static accounts from opencode.json cannot be removed here. Credentials remain owned by OpenCode and are removed separately.",
    input: ACCOUNTS_REMOVE_SCHEMA,
    output: REMOVE_OUTPUT,
    async run(input) {
      if (deps.dynamicAccounts === undefined) {
        throw new RegisterError(
          refusal(
            "UNAVAILABLE",
            "dynamic account management is not enabled in this runtime",
            "Configure accounts in opencode.json, or start the plugin with storage support.",
          ),
        )
      }
      const result = await deps.dynamicAccounts.remove(input as unknown as DynamicAccountRemoveInput)
      if (!result.ok) {
        throw new RegisterError(refusal(errorCodeFor(result.code), result.what, result.next))
      }
      return result.value
    },
  }
}
