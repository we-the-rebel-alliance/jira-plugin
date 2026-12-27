import { TRUST } from "@we-the-rebel-alliance/plugin-contract/events"
import type { MethodCall } from "@we-the-rebel-alliance/plugin-contract/register"
import { readProbe } from "../provider/activity.ts"
import { IDENTITY_SERVICE, type ExecutorContext } from "../provider/atlassian.ts"
import { EMPTY_INPUT, type HandlerDeps } from "./deps.ts"

const ACCOUNTS_LIST_OUTPUT = {
  type: "object",
  properties: {
    accounts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          account: { type: "string", minLength: 1 },
          accountId: { type: "string", minLength: 1 },
          name: { type: "string", minLength: 1 },
          active: { type: "boolean" },
        },
        required: ["account", "accountId", "name", "active"],
        additionalProperties: false,
      },
    },
    trust: { type: "string", enum: [TRUST] },
  },
  required: ["accounts", "trust"],
  additionalProperties: false,
} as const

/** `accounts_list`: every connected Jira account alias, with its Atlassian account id and name. */
export function accountsListHandler(deps: HandlerDeps) {
  return {
    description: "List signed-in Jira account aliases with Atlassian account id, display name and active state; takes no input. Use to pick a Jira alias, not Linear, GitHub or Notion accounts.",
    input: EMPTY_INPUT,
    output: ACCOUNTS_LIST_OUTPUT,
    async run(_input: Readonly<Record<string, unknown>>, call: MethodCall) {
      const servers = (await deps.mcp.list().catch(() => ({ data: [] }))).data
      const byName = new Map(servers.map((server) => [server.name, server] as const))
      const accounts: Array<Record<string, unknown>> = []
      for (const alias of deps.aliases) {
        const name = deps.names.get(alias) ?? alias
        const entry = deps.servers.get(name)
        if (entry?.kind === "conflict") continue
        const server = byName.get(name)
        if (server !== undefined && server.status.status !== "connected") continue
        try {
          const answer = await readProbe((tool, input) => deps.provider.call(alias, tool, input, call as unknown as ExecutorContext), alias, { source: "jira" })
          deps.owners.set(alias, answer.owner)
          accounts.push({
            account: alias,
            accountId: answer.owner.id.slice(`${IDENTITY_SERVICE}:`.length),
            name: answer.owner.label,
            active: true,
          })
        } catch {
          // A signed-out or unreachable alias is omitted; status reports its state.
        }
      }
      return { accounts, trust: TRUST }
    },
  }
}
