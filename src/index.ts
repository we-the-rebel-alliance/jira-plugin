import { Plugin } from "@opencode/plugin"
import { accessLevel, rulesFor } from "@we-the-rebel-alliance/plugin-contract/access"
import { createAccountTelemetry } from "@we-the-rebel-alliance/plugin-contract/accounts"
import { assertHost, createMcpActionAllowance, register, type HostRegistration } from "@we-the-rebel-alliance/plugin-contract/register"
import { accountPlan, classifyServers, registerJiraAccounts, serverNames } from "./accounts.ts"
import { agentsFromHost, registerJiraCommand } from "./command.ts"
import type { HandlerDeps } from "./handlers/deps.ts"
import { createHandlers } from "./handlers/index.ts"
import { manifest, version } from "./manifest.ts"
import { classifyMcpCall } from "./mcp-classify.ts"
import { OwnerCache } from "./owners.ts"
import { createProvider, type ServerEntry } from "./provider/atlassian.ts"
import { registerSkills } from "./skills.ts"
import { buildStatus } from "./status.ts"
import { watchAccountStatus } from "./watch.ts"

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
 * The plugin: assert the host, register one vendor MCP server per alias, build the provider, the handlers and the
 * skills, then wire the doors with one `register` call. The bus writer comes from that registration; the status
 * command and the account watcher are set up after it.
 */
export default Plugin.define({
  id: manifest.plugin.name,
  async setup(ctx: Plugin.Context, hostRegister?: HostRegistration["register"]) {
    assertHost(ctx, manifest)
    const options = (ctx.options ?? {}) as Readonly<Record<string, unknown>>
    const plan = accountPlan(manifest, options)
    if (!plan.ok) throw new Error(`OPTIONS_INVALID: ${plan.problems.join("; ")}. Next step: fix the plugin's accounts option.`)
    const profiles = plan.value.accounts
    const aliases = profiles.map((profile) => profile.alias)
    const names = serverNames(aliases)

    // What each alias's server entry already is, before this plugin adds one.
    const found = new Map<string, ServerEntry>()
    await classifyServers(ctx, names, found)
    const servers = found
    const accounts = await registerJiraAccounts(ctx, { manifest, options, servers })
    const accountProblems = [...accounts.problems]

    const mcpAllowance = createMcpActionAllowance({
      plugin: manifest.plugin.name,
      aliases,
      manifest,
      routes: {
        addOrEditJiraIssueComment: "jira.comment",
        createJiraIssue: "jira.issue-create",
        editJiraIssue: "jira.issue-update",
        transitionJiraIssue: "jira.issue-transition",
        addOrEditJiraIssueWorklog: "jira.worklog-add",
        createJiraIssueLink: "jira.issue-link",
        watchJiraIssue: "jira.issue-watch",
        deleteJiraIssue: "jira.issue-delete",
      },
    })
    const deps: HandlerDeps = {
      manifest,
      version,
      hostVersion: ctx.app.version,
      profiles,
      aliases,
      names,
      servers,
      options,
      provider: createProvider(ctx, { aliases, servers }, mcpAllowance),
      owners: new OwnerCache(),
      accountEvents: createAccountTelemetry(manifest, { version }),
      mcp: ctx.mcp,
      problems: () => [...accountProblems, ...conflictProblems(names, servers)],
      now: () => Date.now(),
    }
    const handlers = createHandlers(deps)
    const registration = await (hostRegister ?? register)(ctx, manifest, handlers, { telemetry: { version }, mcpGuard: mcpAllowance, classifyMcpCall })
    const skillsRegistration = await registerSkills(ctx)

    const watcher = watchAccountStatus(ctx, (event, data) => registration.bus.emit(event, data), { names })
    // The command view is not a handler: it derives the same rules from the public access functions.
    const level = accessLevel(options)
    const rules = level.ok ? rulesFor(manifest, level.value, aliases) : []
    const command = await registerJiraCommand(ctx, async () => buildStatus(deps, await agentsFromHost(ctx, rules)))

    return async () => {
      await watcher.stop()
      await command.dispose()
      await skillsRegistration.dispose()
      await registration.dispose()
    }
  },
})
