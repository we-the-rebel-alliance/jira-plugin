// Account wiring: the mcp mechanism's one vendor server per alias, the alias profile's `site`, and the status signals
// read from each server's state.
//
// A user may already have an entry named `jira` (or `jira-<alias>`). When it points at Atlassian's endpoint with the
// `?tools=all` query it is adopted unchanged: the plugin adds nothing and never touches it. Any other entry is a
// conflict, and the plugin adds nothing for that alias. Of the user's entry only its `type` and `url` are read, never
// its headers.
import type { Plugin } from "@opencode/plugin"
import {
  accountName,
  accountsOf,
  createDynamicAccountsManager,
  DEFAULT_ALIAS,
  isAlias,
  oauthClientOptions,
  openCodeOAuthConfig,
  registerAccounts,
  type AccountProfile,
  type AccountSignal,
  type AccountStorage,
  type DynamicAccountsManager,
  type OAuthClientConfig,
} from "@we-the-rebel-alliance/plugin-contract/accounts"
import type { Manifest } from "@we-the-rebel-alliance/plugin-contract/manifest"
import type { DynamicAccountsController } from "./handlers/accounts-manage.ts"
import {
  conflictUrl,
  displayUrl,
  ENDPOINT,
  sameServer,
  serverConfig,
  serverName,
  type ServerEntry,
} from "./provider/atlassian.ts"
import { safeReason } from "./redact.ts"

/** The markers that turn an expected skip (an adopted entry or a conflict) into a problem the plugin filters out. */
const ADOPTED = "jira:account-adopted"
const CONFLICT = "jira:account-conflict"

/** One MCP server as OpenCode reports it, and its state as the contract names it. */
type ServerInfo = Awaited<ReturnType<Plugin.Context["mcp"]["list"]>>["data"][number]

/** The aliases and profiles the options declare, or why they cannot be read. */
export function accountPlan(manifest: Manifest, options: Readonly<Record<string, unknown>>) {
  return accountsOf(manifest, options)
}

/** Each alias's server name, in the options' order. */
export function serverNames(aliases: readonly string[]): ReadonlyMap<string, string> {
  return new Map(aliases.map((alias) => [alias, serverName(alias, aliases)]))
}

/** The `site` cloud id an alias's profile names in `options.accounts`, or undefined when it reads every site. */
export function siteOf(options: Readonly<Record<string, unknown>>, alias: string): string | undefined {
  const accounts = options.accounts
  if (typeof accounts !== "object" || accounts === null || Array.isArray(accounts)) return undefined
  const profile = (accounts as Record<string, unknown>)[alias]
  if (typeof profile !== "object" || profile === null || Array.isArray(profile)) return undefined
  const site = (profile as Record<string, unknown>).site
  return typeof site === "string" && site.trim() !== "" ? site.trim() : undefined
}

/** The `site` cloud id an alias's live profile names (covering static and dynamic accounts), or undefined. */
export function siteOfProfile(profiles: readonly AccountProfile[], alias: string): string | undefined {
  const entry = profiles.find((profile) => profile.alias === alias)
  const site = entry?.profile?.site
  return typeof site === "string" && site.trim() !== "" ? site.trim() : undefined
}

/** The `site` cloud id for a static account in `options.accounts`, or a dynamic account in `profiles`. */
export function siteOfAccount(
  options: Readonly<Record<string, unknown>>,
  profiles: readonly AccountProfile[],
  alias: string,
): string | undefined {
  const accounts = options.accounts
  if (typeof accounts === "object" && accounts !== null && !Array.isArray(accounts) && Object.hasOwn(accounts, alias)) {
    return siteOf(options, alias)
  }
  return siteOfProfile(profiles, alias)
}

/**
 * Validate `options.oauth` and return the OpenCode MCP `oauth` fields (`redirect_uri` only, because Atlassian MCP uses
 * dynamic client registration and any supplied `clientId` is ignored), or undefined when `options.oauth` is absent.
 * Refuses client secrets and fixed callback ports.
 */
export function resolveOAuthOptions(options: Readonly<Record<string, unknown>>): Readonly<OAuthClientConfig> | undefined {
  const checked = oauthClientOptions(options)
  if (!checked.ok) {
    throw new Error(`OPTIONS_INVALID: ${checked.problems.join("; ")}. Next step: fix options.oauth in the plugin configuration.`)
  }
  return checked.value === undefined ? undefined : openCodeOAuthConfig({ redirectUri: checked.value.redirectUri })
}

/** Narrowed host context required for dynamic MCP account registration and reload. */
export interface JiraAccountsContext {
  readonly integration: {
    readonly transform: (callback: (editor: unknown) => void) => Promise<unknown>
    readonly reload?: (() => Promise<unknown>) | undefined
  }
  readonly mcp: {
    readonly transform: (callback: (editor: unknown) => void) => Promise<unknown>
    readonly reload?: (() => Promise<unknown>) | undefined
  }
  readonly storage: AccountStorage
}

/**
 * What each alias's server entry is before the plugin registers anything: ours (no entry), the user's own at the same
 * address (adopted), or another server entirely (conflict). The transform replays on a config reload, so the map is
 * rewritten each time and stays current for the server factory that runs after it.
 */
export async function classifyServers(ctx: Pick<Plugin.Context, "mcp">, names: ReadonlyMap<string, string>, found: Map<string, ServerEntry>): Promise<void> {
  await ctx.mcp.transform((editor) => {
    for (const name of names.values()) {
      try {
        const existing = editor.get(name)
        if (existing === undefined) {
          found.set(name, { kind: "plugin" })
          continue
        }
        if (existing.type !== "remote") {
          found.set(name, { kind: "conflict", url: "a local command" })
          continue
        }
        found.set(name, sameServer(existing.url, ENDPOINT) ? { kind: "adopted", url: displayUrl(existing.url) } : { kind: "conflict", url: conflictUrl(existing.url, ENDPOINT) })
      } catch {
        // An entry the host will not read is not ours to call: leave it out and let status name the alias as unavailable.
        found.set(name, { kind: "conflict", url: "an unreadable entry" })
      }
    }
  })
}

/** What registering the accounts did, with the expected skips taken out of `problems`. */
interface AccountsResult {
  readonly accounts: readonly { readonly alias: string; readonly name: string }[]
  readonly problems: readonly string[]
}

/**
 * Register one vendor MCP server per alias. An adopted entry stays as it is; a conflict adds nothing. Both are skipped
 * by refusing to set the entry, which `registerAccounts` records and this function removes from the problems the status
 * reports. The endpoint is named only in the provider's `serverConfig`.
 */
function buildServerFactory(servers: ReadonlyMap<string, ServerEntry>, oauth?: Readonly<OAuthClientConfig>) {
  return (_account: AccountProfile, name: string) => {
    const entry = servers.get(name)
    if (entry?.kind === "conflict") throw new Error(`${CONFLICT} ${entry.url ?? "an unknown address"}`)
    if (entry?.kind === "adopted") throw new Error(`${ADOPTED} ${entry.url ?? "the same address"}`)
    return serverConfig(oauth)
  }
}

export async function registerJiraAccounts(
  ctx: Pick<Plugin.Context, "integration" | "mcp">,
  request: {
    readonly manifest: Manifest
    readonly options: Readonly<Record<string, unknown>>
    readonly servers: ReadonlyMap<string, ServerEntry>
  },
): Promise<AccountsResult> {
  const oauth = resolveOAuthOptions(request.options)
  const result = await registerAccounts(ctx, {
    manifest: request.manifest,
    options: request.options,
    server: buildServerFactory(request.servers, oauth),
  })
  return {
    accounts: result.accounts,
    problems: result.problems.filter((problem) => !problem.includes(ADOPTED) && !problem.includes(CONFLICT)),
  }
}

/** Dynamic accounts manager backed by `ctx.storage` key `"accounts.dynamic.v1"` with expected skips filtered out. */
interface JiraDynamicAccounts {
  readonly manager: DynamicAccountsManager
  readonly oauth: Readonly<OAuthClientConfig> | undefined
  readonly profiles: () => readonly AccountProfile[]
  readonly aliases: () => readonly string[]
  readonly names: () => ReadonlyMap<string, string>
  readonly sync: () => Promise<AccountsResult>
}

export function createJiraDynamicAccounts(
  ctx: JiraAccountsContext,
  request: {
    readonly manifest: Manifest
    readonly options: Readonly<Record<string, unknown>>
    readonly servers: ReadonlyMap<string, ServerEntry>
  },
): JiraDynamicAccounts {
  const oauth = resolveOAuthOptions(request.options)
  const manager = createDynamicAccountsManager(ctx, {
    manifest: request.manifest,
    options: request.options,
    server: buildServerFactory(request.servers, oauth),
  })
  const profiles = () => manager.profiles()
  const aliases = () => profiles().map((profile) => profile.alias)
  const names = () => serverNames(aliases())
  return {
    manager,
    oauth,
    profiles,
    aliases,
    names,
    async sync(): Promise<AccountsResult> {
      const result = await manager.sync()
      return {
        accounts: result.accounts,
        problems: result.problems.filter((problem) => !problem.includes(ADOPTED) && !problem.includes(CONFLICT)),
      }
    },
  }
}

/** Filter expected adopted/conflict skip markers out of `problems` returned by `manager.add` / `manager.remove`. */
function filterExpectedProblems(problems: readonly string[]): string[] {
  return problems.filter((problem) => !problem.includes(ADOPTED) && !problem.includes(CONFLICT))
}

/** Check that an added account profile sets no fields (dynamic profile schema is empty and closed). */
export function validateDynamicAccountProfile(
  profile: unknown,
): { readonly ok: true } | { readonly ok: false; readonly what: string; readonly next: string } {
  if (profile === undefined) return { ok: true }
  if (typeof profile !== "object" || profile === null || Array.isArray(profile)) {
    return {
      ok: false,
      what: "profile must be an empty object",
      next: "Omit profile or pass {}, and configure site selection under options.accounts.<alias>.site.",
    }
  }
  const proto = Object.getPrototypeOf(profile)
  if (proto !== Object.prototype && proto !== null) {
    return {
      ok: false,
      what: "profile must be an empty plain object",
      next: "Omit profile or pass {}, and configure site selection under options.accounts.<alias>.site.",
    }
  }
  const keys = Object.keys(profile)
  if (keys.length > 0) {
    return {
      ok: false,
      what: `profile fields are not allowed on dynamically added accounts (${keys.join(", ")})`,
      next: "Omit profile or pass {}, and configure site selection under options.accounts.<alias>.site.",
    }
  }
  return { ok: true }
}

/**
 * Wrap a dynamic accounts manager with server classification for new candidate aliases only. Already-active static or
 * dynamic aliases and entries already owned by this plugin are never re-classified before `manager.add` validates
 * uniqueness, so duplicate adds cannot overwrite `{ kind: "plugin" }` or leak `ctx.mcp.transform` callbacks.
 */
export function createDynamicAccountsController(
  ctx: Pick<Plugin.Context, "mcp">,
  request: {
    readonly plugin: string
    readonly dynamic: Pick<JiraDynamicAccounts, "manager" | "aliases">
    readonly servers: Map<string, ServerEntry>
    readonly onAdded?: () => Promise<void> | void
    readonly onRemoved?: (alias: string) => Promise<void> | void
  },
): DynamicAccountsController {
  return {
    async add(input) {
      const profileCheck = validateDynamicAccountProfile(input.profile)
      if (!profileCheck.ok) {
        return { ok: false as const, code: "ACCOUNT_INVALID" as const, what: profileCheck.what, next: profileCheck.next }
      }
      if (
        typeof input.alias === "string" &&
        isAlias(input.alias) &&
        input.alias !== DEFAULT_ALIAS &&
        !request.dynamic.aliases().includes(input.alias)
      ) {
        const server = accountName(request.plugin, input.alias)
        if (request.servers.get(server)?.kind !== "plugin") {
          await classifyServers(ctx, new Map([[input.alias, server]]), request.servers)
        }
      }
      const result = await request.dynamic.manager.add(input)
      if (!result.ok) return result
      const filtered = { ...result.value, problems: filterExpectedProblems(result.value.problems) }
      await request.onAdded?.()
      return { ok: true as const, value: filtered }
    },
    async remove(input) {
      const result = await request.dynamic.manager.remove(input)
      if (!result.ok) return result
      const filtered = { ...result.value, problems: filterExpectedProblems(result.value.problems) }
      request.servers.delete(filtered.name)
      await request.onRemoved?.(filtered.alias)
      return { ok: true as const, value: filtered }
    },
  }
}

/** The signal one alias's server state gives status, and the watcher: no server yet is a sign-in still to do. */
export function signalOf(state: ServerInfo["status"] | undefined): { readonly state: "ready" | "needs_sign_in" | "error"; readonly reason?: string } {
  if (state === undefined) return { state: "needs_sign_in" }
  if (state.status === "connected") return { state: "ready" }
  if (state.status === "needs_auth") return { state: "needs_sign_in" }
  if (state.status === "failed") return { state: "error", reason: `the MCP server failed: ${safeReason(state.error)}` }
  if (state.status === "disabled") return { state: "error", reason: "the MCP server is disabled" }
  return { state: "error", reason: "the server is still connecting" }
}

/**
 * Every alias's signal for status: its server's state, its conflict, and the owner a probe last read. An MCP server list
 * the host will not answer is unknown, never "no server yet": every alias is an error, with the reason as a problem.
 */
export async function accountSignals(
  ctx: Pick<Plugin.Context["mcp"], "list">,
  aliases: readonly string[],
  names: ReadonlyMap<string, string>,
  servers: ReadonlyMap<string, ServerEntry>,
  owners: { get(alias: string): { readonly id: string; readonly label: string } | undefined; delete?(alias: string): void },
): Promise<{ readonly signals: Record<string, AccountSignal>; readonly problem?: string }> {
  let list: Awaited<ReturnType<typeof ctx.list>> | undefined
  try {
    list = await ctx.list()
  } catch (error) {
    const signals: Record<string, AccountSignal> = {}
    for (const alias of aliases) signals[alias] = { state: "error", reason: "the MCP server list could not be read" }
    return { signals, problem: `the MCP server list could not be read: ${safeReason(error)}` }
  }
  const signals: Record<string, AccountSignal> = {}
  for (const alias of aliases) {
    const name = names.get(alias) ?? alias
    const entry = servers.get(name)
    const serverStatus = list?.data.find((server: ServerInfo) => server.name === name)?.status
    const state = entry?.kind === "conflict" ? { state: "error" as const, reason: `mcp.servers.${name} is set to another address (${entry.url ?? "an unknown address"})` } : signalOf(serverStatus)
    if (entry?.kind !== "conflict" && serverStatus?.status === "needs_auth") owners.delete?.(alias)
    const owner = state.state === "ready" ? owners.get(alias) : undefined
    signals[alias] = { ...state, ...(owner === undefined ? {} : { owner }) }
  }
  return { signals }
}
