import type { Plugin } from "@opencode/plugin"
import type { AccountProfile, AccountTelemetry } from "@we-the-rebel-alliance/plugin-contract/accounts"
import type { Manifest } from "@we-the-rebel-alliance/plugin-contract/manifest"
import type { ExecutorContext, Provider, Read, ServerEntry } from "../provider/atlassian.ts"
import type { MethodCall } from "@we-the-rebel-alliance/plugin-contract/register"
import type { OwnerCache } from "../owners.ts"
import type { DynamicAccountsController } from "./accounts-manage.ts"

/** What the handler table is built from, all resolved in setup. Nothing is filled after `register` returns. */
export interface HandlerDeps {
  readonly manifest: Manifest
  readonly version: string
  readonly hostVersion: string
  readonly profiles: readonly AccountProfile[]
  readonly aliases: readonly string[]
  readonly names: ReadonlyMap<string, string>
  readonly servers: ReadonlyMap<string, ServerEntry>
  readonly options: Readonly<Record<string, unknown>>
  readonly provider: Provider
  readonly owners: OwnerCache
  /** The one account recorder: every status list goes to it, so a changed account writes its event. */
  readonly accountEvents: AccountTelemetry
  readonly mcp: Pick<Plugin.Context["mcp"], "list">
  /** Why registering the accounts was not complete; status names it. */
  readonly problems: () => readonly string[]
  /** Optional runtime dynamic account add/remove hooks backed by `createDynamicAccountsManager`. */
  readonly dynamicAccounts?: DynamicAccountsController
  /** The clock; tests fix it. */
  readonly now: () => number
}

export function readerFor(deps: HandlerDeps, call: MethodCall): Read {
  return (tool, input) => deps.provider.call(call.account, tool, input, call as unknown as ExecutorContext)
}

/** A method's input with no fields: `status` takes nothing. */
export const EMPTY_INPUT = { type: "object", properties: {}, additionalProperties: false } as const

/** A Jira work item's key: a project key of capital letters and digits, a hyphen, and the number. */
export const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-[0-9]+$/
