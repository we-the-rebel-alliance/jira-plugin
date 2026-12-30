import { Plugin } from "@opencode/plugin"
import { accessLevel, rulesFor } from "@we-the-rebel-alliance/plugin-contract/access"
import {
  accountStatuses,
  createAccountTelemetry,
  createQuietSurface,
  hasConnectedAccount,
  type QuietSurface,
} from "@we-the-rebel-alliance/plugin-contract/accounts"
import {
  assertHost,
  createMcpActionAllowance,
  register,
  type HostRegistration,
  type McpActionAllowance,
} from "@we-the-rebel-alliance/plugin-contract/register"
import {
  accountPlan,
  accountSignals,
  classifyServers,
  createDynamicAccountsController,
  createJiraDynamicAccounts,
  serverNames,
} from "./accounts.ts"
import { agentsFromHost, registerJiraCommand } from "./command.ts"
import type { HandlerDeps } from "./handlers/deps.ts"
import { createHandlers } from "./handlers/index.ts"
import { manifest, version } from "./manifest.ts"
import { OwnerCache } from "./owners.ts"
import { createProvider, type ServerEntry } from "./provider/atlassian.ts"
import { registerSkills } from "./skills.ts"
import { buildStatus } from "./status.ts"
import { watchAccountStatus } from "./watch.ts"

const ACTION_ROUTES = {
  addOrEditJiraIssueComment: "jira.comment",
  createJiraIssue: "jira.issue-create",
  editJiraIssue: "jira.issue-update",
  transitionJiraIssue: "jira.issue-transition",
  addOrEditJiraIssueWorklog: "jira.worklog-add",
  createJiraIssueLink: "jira.issue-link",
  watchJiraIssue: "jira.issue-watch",
  deleteJiraIssue: "jira.issue-delete",
  manageJiraSprint: "jira.sprint-update",
  manageJiraProjectVersion: "jira.version-create",
} as const

/** Keep `createMcpActionAllowance` aligned with dynamically added or removed aliases without restarting. */
function liveMcpActionAllowance(getAliases: () => readonly string[]): McpActionAllowance {
  let cachedKey = ""
  let cached: McpActionAllowance | undefined
  const current = (): McpActionAllowance => {
    const aliases = getAliases()
    const key = aliases.join("\0")
    if (cached === undefined || key !== cachedKey) {
      cachedKey = key
      cached = createMcpActionAllowance({
        plugin: manifest.plugin.name,
        aliases,
        manifest,
        routes: ACTION_ROUTES,
      })
    }
    return cached
  }
  return {
    dispatch: (callId, action) => current().dispatch(callId, action),
    allows: (callId, action) => current().allows(callId, action),
    routeFor: (actionOrTool) => current().routeFor(actionOrTool),
    get actions() {
      return current().actions
    },
  }
}

/** Why an alias's entry made it unavailable, in the words status shows: one line, no headers, no query string. */
function conflictProblems(names: ReadonlyMap<string, string>, servers: ReadonlyMap<string, ServerEntry>): string[] {
  const problems: string[] = []
  for (const [alias, name] of names) {
    const entry = servers.get(name)
    if (entry?.kind === "conflict") problems.push(`mcp.servers.${name} is set to another address (${entry.url ?? "an unknown address"}), so the ${alias} account is unavailable`)
  }
  return problems
}

/**
 * The plugin: assert the host, validate options and `options.oauth`, sync static and dynamic MCP servers, build the
 * provider, the handlers and the quiet skills surface, then wire the doors with one `register` call. The bus writer
 * comes from that registration; the status command and the account watcher are set up after it.
 */
export default Plugin.define({
  id: manifest.plugin.name,
  async setup(ctx: Plugin.Context, hostRegister?: HostRegistration["register"]) {
    assertHost(ctx, manifest)
    const options = (ctx.options ?? {}) as Readonly<Record<string, unknown>>
    const plan = accountPlan(manifest, options)
    if (!plan.ok) throw new Error(`OPTIONS_INVALID: ${plan.problems.join("; ")}. Next step: fix the plugin's accounts option.`)

    // What each alias's server entry already is, before this plugin adds or syncs one.
    const servers = new Map<string, ServerEntry>()
    const dynamic = createJiraDynamicAccounts(ctx, { manifest, options, servers })
    const initialEntries = await dynamic.manager.list()
    const initialNames = serverNames(initialEntries.map((entry) => entry.alias))
    await classifyServers(ctx, initialNames, servers)
    const accounts = await dynamic.sync()
    const accountProblems = [...accounts.problems]

    const owners = new OwnerCache()
    const mcpAllowance = liveMcpActionAllowance(dynamic.aliases)
    let skillSurface: QuietSurface | undefined
    let watcher: ReturnType<typeof watchAccountStatus> | undefined

    const currentStatuses = async () => {
      const { signals } = await accountSignals(ctx.mcp, dynamic.aliases(), dynamic.names(), servers, owners)
      return accountStatuses(dynamic.profiles(), signals)
    }
    const refreshSkills = async () => {
      if (skillSurface === undefined) return
      await skillSurface.setConnected(hasConnectedAccount(await currentStatuses()))
    }

    const deps: HandlerDeps = {
      manifest,
      version,
      hostVersion: ctx.app.version,
      get profiles() {
        return dynamic.profiles()
      },
      get aliases() {
        return dynamic.aliases()
      },
      get names() {
        return dynamic.names()
      },
      servers,
      options,
      provider: createProvider(ctx, { getAliases: dynamic.aliases, servers }, mcpAllowance),
      owners,
      accountEvents: createAccountTelemetry(manifest, { version }),
      mcp: ctx.mcp,
      problems: () => [...accountProblems, ...conflictProblems(dynamic.names(), servers)],
      dynamicAccounts: createDynamicAccountsController(ctx, {
        plugin: manifest.plugin.name,
        dynamic,
        servers,
        onAdded: refreshSkills,
        onRemoved: async (alias) => {
          if (watcher !== undefined) watcher.forget(alias)
          else owners.delete(alias)
          await refreshSkills()
        },
      }),
      now: () => Date.now(),
    }

    const handlers = createHandlers(deps)
    const registration = await (hostRegister ?? register)(ctx, manifest, handlers, {
      telemetry: { version },
      mcpGuard: mcpAllowance,
      getAccounts: () => dynamic.profiles(),
    })

    skillSurface = await createQuietSurface({
      connected: hasConnectedAccount(await currentStatuses()),
      register: async () => {
        const reg = await registerSkills(ctx)
        return () => reg.dispose()
      },
    })

    watcher = watchAccountStatus(ctx, (event, data) => registration.bus.emit(event, data), {
      getNames: dynamic.names,
      owners,
      onChange: async () => {
        await refreshSkills()
      },
    })

    // The command view is not a handler: it derives the same rules from the public access functions.
    const level = accessLevel(options)
    const command = await registerJiraCommand(ctx, async () => {
      const rules = level.ok ? rulesFor(manifest, level.value, dynamic.aliases()) : []
      return buildStatus(deps, await agentsFromHost(ctx, rules))
    })

    return async () => {
      await watcher?.stop()
      await command.dispose()
      await skillSurface?.dispose()
      await registration.dispose()
    }
  },
})
