// The one provider client: every Jira call runs through OpenCode's own executor for an MCP tool of the account's
// server. The plugin holds no credential, and this module is the only place the Atlassian endpoint is named.
//
// One vendor MCP server per alias (`jira`, `jira-work`, …): the alias selects the server, and OpenCode keys that
// server's OAuth separately. A call names the vendor tool (such as `searchJiraIssuesUsingJql`) and the provider
// derives the host's tool id from the server name with the contract's `toolAction`, never by hand.
import { randomUUID } from "node:crypto"
import type { Plugin } from "@opencode/plugin"
import { serverOf, toolAction } from "@we-the-rebel-alliance/plugin-contract/access"
import type { OAuthClientConfig } from "@we-the-rebel-alliance/plugin-contract/accounts"
import { SourceError, type ErrorCode } from "@we-the-rebel-alliance/plugin-contract/events"
import { DECLINED_NEXT_STEP } from "@we-the-rebel-alliance/plugin-contract/register"
import { safeReason, upstreamText } from "../redact.ts"
import type { McpActionAllowance } from "@we-the-rebel-alliance/plugin-contract/register"
import { isRecord } from "../values.ts"

/** The plugin's name, as contract §3 derives it, and the vendor's endpoint. */
export const PLUGIN = "jira"
/** The provider identity namespace of Atlassian account ids, independent of the Jira product. */
export const IDENTITY_SERVICE = "atlassian"
export const ENDPOINT = "https://mcp.atlassian.com/v2/mcp?tools=all"
/**
 * The scopes the sign-in asks for: the plugin's second deny list. Atlassian's 401 names no scope and its protected
 * resource metadata lists every scope it offers, including delete and management; without this pin OpenCode would
 * request all of them, and the grant itself would cover deletes and project settings. Pinned, the sign-in is Jira
 * agent-interface read, write and search, and Atlassian loads no delete or management tool at all.
 */
export const OAUTH_SCOPE =
  "read:me read:account offline_access read:jira:agent-interface write:jira:agent-interface search:jira:agent-interface"

/**
 * A remote MCP server config, as `ctx.mcp.transform` takes it. The scope is pinned for every alias, and any validated
 * `options.oauth` `redirect_uri` is merged in with no `client_id`, client secret or fixed callback port.
 */
export function serverConfig(oauth?: Readonly<OAuthClientConfig>) {
  return {
    type: "remote" as const,
    url: ENDPOINT,
    oauth: oauth === undefined ? { scope: OAUTH_SCOPE } : { scope: OAUTH_SCOPE, ...oauth },
  }
}

const parsed = (url: string) => {
  try {
    return new URL(url)
  } catch {
    return undefined
  }
}

const pathOf = (url: URL) => url.pathname.replace(/\/+$/, "")
/** A query as a comparable string; an absent query and an empty one are the same. */
const queryOf = (url: URL) => new URLSearchParams([...url.searchParams].sort(([a], [b]) => a.localeCompare(b))).toString()

/** The query this server's identity rests on: `tools=all` makes the vendor send one named tool per Jira tool. */
const TOOL_LIST_QUERY = "tools=all"

/**
 * Origin, path and query: the same server. A trailing slash still matches, and so does a reordered query; a missing or
 * different `?tools=all` does not, because that is another server's tool list.
 */
export function sameServer(url: string, expected: string): boolean {
  const left = parsed(url)
  const right = parsed(expected)
  return left !== undefined && right !== undefined && left.origin === right.origin && pathOf(left) === pathOf(right) && queryOf(left) === queryOf(right)
}

/**
 * A server's address for status: origin and path, and the query only when it is the one this server's identity rests
 * on. Any other query can hold a token, so it never reaches status.
 */
export function displayUrl(url: string): string {
  const target = parsed(url)
  if (target === undefined) return "an invalid URL"
  const base = `${target.origin}${pathOf(target)}`
  return queryOf(target) === TOOL_LIST_QUERY ? `${base}?${TOOL_LIST_QUERY}` : base
}

/**
 * A conflicting server's address for status. Another origin shows only its origin, because its path can hold a secret,
 * as some servers' URLs do. Atlassian's own origin keeps its path and its `?tools=all`, so a wrong path or a missing
 * query there is visible.
 */
export function conflictUrl(url: string, expected: string): string {
  const target = parsed(url)
  const expectedUrl = parsed(expected)
  if (target === undefined || expectedUrl === undefined) return "an invalid URL"
  if (target.origin === expectedUrl.origin) return displayUrl(url)
  return pathOf(target) === "" ? target.origin : `${target.origin}/…`
}

/** A flight of the failure that stops a read; the handler maps it to the contract's refusal. */
export class ProviderError extends SourceError {
  override readonly code: ErrorCode
  constructor(code: ErrorCode, what: string, next: string, retryAfterSec?: number) {
    super({ code, what, next, ...(retryAfterSec === undefined ? {} : { retryAfterSec }) })
    this.name = "ProviderError"
    this.code = code
  }
}

/** What an alias's server entry is: ours, the user's own at the same address (adopted), or another server entirely. */
export interface ServerEntry {
  readonly kind: "plugin" | "adopted" | "conflict"
  readonly url?: string
}

/** One tool executor and the context a host tool waits for. Both are structural: the provider never imports host code. */
type ToolExecutor = Awaited<ReturnType<Plugin.Context["tool"]["list"]>>[number]
export type ExecutorContext = Parameters<ToolExecutor["execute"]>[1]

/** What the provider is built for: the declared aliases (or a live getter) and each alias server's entry. */
interface ProviderOptions {
  /** The declared aliases, in the options' order. */
  readonly aliases?: readonly string[]
  /** Live getter for dynamic aliases, taking precedence over `aliases` when supplied. */
  readonly getAliases?: () => readonly string[]
  /** Each alias server's entry, keyed by the server name, as the setup found it. */
  readonly servers: ReadonlyMap<string, ServerEntry>
}

/** One read through the provider: the vendor tool's name and its input, answered by Atlassian. */
export type Read = (tool: string, input: Readonly<Record<string, unknown>>) => Promise<unknown>

/** The provider the handlers call: one aliased read through that alias's MCP server. */
export interface Provider {
  /** Read one vendor tool through the alias's MCP server, with the caller's session and signal. */
  call(alias: string, tool: string, input: Readonly<Record<string, unknown>>, context: ExecutorContext): Promise<unknown>
  /** Assert the alias can call the vendor tool now without running it; throws the same coded refusal `call` would when unavailable. */
  available(alias: string, tool: string): Promise<void>
}

const MAX_RATE_LIMIT_SCAN = 4096
const RATE_LIMIT_WORD = /\brate[-_ ]?limit|too[ \t]+many[ \t]+requests/i
const RATE_LIMIT_STATUS =
  /\b(?:http(?:\/\d(?:\.\d)?)?(?:[ \t]+status)?|http_status|status(?:[ \t]+code)?|statuscode|error(?:[ \t]+code)?)(?:[ \t]*[:=][ \t]*|[ \t]+)429\b/i
const RATE_LIMIT_JSON = /"(?:status(?:code)?|code)"[ \t]*:[ \t]*429\b/i
const RATE_LIMIT_LINE = /^[ \t]*429(?:[ \t]*(?:[:—–\r\n-]|$)|[ \t]+too[ \t]+many[ \t]+requests\b)/i
const MAX_RETRY_AFTER_CHARS = 256
const PLAIN_SECONDS = /^\d+(?:\.\d+)?$/
const MONTHS: Readonly<Record<string, number>> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
}
const IMF_FIXDATE =
  /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})\s+(\d{2}):(\d{2}):(\d{2})\s+GMT$/i
const RFC850_DATE =
  /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+(\d{1,2})-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})\s+GMT$/i
const ASCTIME_DATE =
  /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})\s+(\d{4})$/i
const DMY_GMT_DATE =
  /^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})\s+(\d{2}):(\d{2}):(\d{2})\s+GMT$/i
const ISO_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):?(\d{2}))$/i
const RETRY_AFTER_PREFIX = /retry[-_ ]after[ \t]*[:=][ \t]*/i
const EXPLICIT_SECONDS = /^(\d+(?:\.\d+)?)[ \t]*(?:s|sec|secs|second|seconds)(?=$|[,);]|\.(?!\d))/i
const RETRY_AFTER_PHRASE =
  /\bretry[ \t]+after[ \t]+(\d+(?:\.\d+)?)(?:[ \t]*(?:s|sec|secs|second|seconds)(?=$|[,);]|\.(?!\d))|(?=$|[,);]|\.(?!\d)))/i
const HOST_DENIAL = /^Permission\.(?:Blocked|Declined|Corrected)Error$/

const normalizeZero = (value: number) => (value === 0 ? 0 : value)

/** True when `rawMessage` carries a rate-limit error signal, bounded to avoid slow scans on large upstream text. */
export function isRateLimitMessage(rawMessage: string): boolean {
  const sample = rawMessage.slice(0, MAX_RATE_LIMIT_SCAN)
  return RATE_LIMIT_WORD.test(sample) || RATE_LIMIT_STATUS.test(sample) || RATE_LIMIT_JSON.test(sample) || RATE_LIMIT_LINE.test(sample)
}

/** Build a UTC epoch ms timestamp only when all calendar and clock fields are in range and do not roll over. */
function strictUtcMs(year: number, month: number, day: number, hour: number, minute: number, second: number, ms = 0): number | undefined {
  if (month < 0 || month > 11 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return undefined
  }
  const timestamp = Date.UTC(year, month, day, hour, minute, second, ms)
  if (!Number.isFinite(timestamp)) return undefined
  const check = new Date(timestamp)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute ||
    check.getUTCSeconds() !== second
  ) {
    return undefined
  }
  return timestamp
}

/** Parse a validated HTTP-date (all RFC 9110 forms in GMT) or ISO-8601 date-time into UTC epoch milliseconds. */
function parseDateHeader(value: string): number | undefined {
  const imf = IMF_FIXDATE.exec(value) ?? DMY_GMT_DATE.exec(value)
  if (imf !== null) {
    const month = MONTHS[(imf[2] ?? "").toLowerCase()]
    if (month === undefined) return undefined
    return strictUtcMs(Number(imf[3]), month, Number(imf[1]), Number(imf[4]), Number(imf[5]), Number(imf[6]))
  }
  const rfc850 = RFC850_DATE.exec(value)
  if (rfc850 !== null) {
    const month = MONTHS[(rfc850[2] ?? "").toLowerCase()]
    if (month === undefined) return undefined
    const shortYear = Number(rfc850[3])
    const year = shortYear >= 50 ? 1900 + shortYear : 2000 + shortYear
    return strictUtcMs(year, month, Number(rfc850[1]), Number(rfc850[4]), Number(rfc850[5]), Number(rfc850[6]))
  }
  const asctime = ASCTIME_DATE.exec(value)
  if (asctime !== null) {
    const month = MONTHS[(asctime[1] ?? "").toLowerCase()]
    if (month === undefined) return undefined
    // RFC 9110 §5.6.7: asctime() dates are always GMT regardless of host timezone.
    return strictUtcMs(Number(asctime[6]), month, Number(asctime[2]), Number(asctime[3]), Number(asctime[4]), Number(asctime[5]))
  }
  const iso = ISO_DATE_TIME.exec(value)
  if (iso !== null) {
    const frac = iso[7] === undefined ? 0 : Math.floor(Number(`0.${iso[7]}`) * 1000)
    const base = strictUtcMs(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), Number(iso[4]), Number(iso[5]), Number(iso[6]), frac)
    if (base === undefined) return undefined
    const zone = iso[8] ?? "Z"
    if (zone.toUpperCase() === "Z") return base
    const offsetHours = Number(iso[10])
    const offsetMinutes = Number(iso[11])
    if (offsetHours > 23 || offsetMinutes > 59) return undefined
    const offsetMs = (offsetHours * 60 + offsetMinutes) * 60_000
    return iso[9] === "+" ? base - offsetMs : base + offsetMs
  }
  return undefined
}

/** Strip trailing `.`, `)` and ASCII whitespace in O(n) without a backtracking regex. */
function trimTrailing(text: string): string {
  let end = text.length
  while (end > 0) {
    const ch = text.charCodeAt(end - 1)
    if (ch === 46 || ch === 41 || ch === 32 || ch === 9 || ch === 10 || ch === 13) end--
    else break
  }
  return text.slice(0, end)
}

/** Parse a `Retry-After` delay (seconds), HTTP-date, or ISO-8601 date-time into whole non-negative seconds from `now`. */
export function parseRetryAfter(value: unknown, now = Date.now()): number | undefined {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return undefined
    const seconds = Math.ceil(value)
    return Number.isSafeInteger(seconds) ? normalizeZero(seconds) : undefined
  }
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (trimmed === "" || trimmed.length > MAX_RETRY_AFTER_CHARS) return undefined
  if (PLAIN_SECONDS.test(trimmed)) {
    const seconds = Math.ceil(Number(trimmed))
    return Number.isSafeInteger(seconds) && seconds >= 0 ? normalizeZero(seconds) : undefined
  }
  const parsed = parseDateHeader(trimmed)
  if (parsed === undefined) return undefined
  const seconds = Math.max(0, Math.ceil((parsed - now) / 1000))
  return Number.isSafeInteger(seconds) ? normalizeZero(seconds) : undefined
}

function retryAfterHeader(headers: unknown, now: number): number | undefined {
  if (headers === null || typeof headers !== "object") return undefined
  if ("get" in headers && typeof headers.get === "function") {
    try {
      return parseRetryAfter((headers as { get(name: string): unknown }).get("retry-after"), now)
    } catch {
      return undefined
    }
  }
  if (!isRecord(headers)) return undefined
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === "retry-after") return parseRetryAfter(value, now)
  }
  return undefined
}

function retryAfterFromObject(value: unknown, now: number): number | undefined {
  if (!isRecord(value)) return undefined
  for (const key of ["retryAfterSec", "retryAfter", "retry_after_sec", "retry_after"]) {
    const parsed = parseRetryAfter(value[key], now)
    if (parsed !== undefined) return parsed
  }
  return retryAfterHeader(value.headers, now)
}

function retryAfterCandidate(rawMessage: string): string | undefined {
  const match = RETRY_AFTER_PREFIX.exec(rawMessage)
  if (match === null) return undefined
  const start = match.index + match[0].length
  let slice = rawMessage.slice(start, start + MAX_RETRY_AFTER_CHARS)
  const stop = slice.search(/[\r\n;]/)
  if (stop >= 0) slice = slice.slice(0, stop)
  const cleaned = trimTrailing(slice.trim())
  return cleaned === "" ? undefined : cleaned
}

/** Extract `Retry-After` seconds from a rate-limit error object or its message text. */
export function retryAfterFromError(error: unknown, rawMessage: string, now = Date.now()): number | undefined {
  const direct = retryAfterFromObject(error, now)
  if (direct !== undefined) return direct
  if (isRecord(error) && isRecord(error.data)) {
    const nested = retryAfterFromObject(error.data, now)
    if (nested !== undefined) return nested
  }
  const candidate = retryAfterCandidate(rawMessage)
  if (candidate !== undefined) {
    const exact = parseRetryAfter(candidate, now)
    if (exact !== undefined) return exact
    const explicit = EXPLICIT_SECONDS.exec(candidate)
    if (explicit?.[1] !== undefined) return parseRetryAfter(explicit[1], now)
    return undefined
  }
  const phrase = RETRY_AFTER_PHRASE.exec(rawMessage)
  if (phrase?.[1] !== undefined) return parseRetryAfter(phrase[1], now)
  return undefined
}

const rateLimitNext = (retryAfterSec: number | undefined) =>
  retryAfterSec !== undefined
    ? `Wait ${retryAfterSec}s, then call it again with the same cursor.`
    : "Wait a minute, then call it again with the same cursor."

/** The host's permission denial inside a nested tool error, with its reason, or undefined for any other failure. */
function hostDenial(error: unknown): string | undefined {
  let current: unknown = error
  for (let depth = 0; depth < 4; depth++) {
    if (!isRecord(current)) return undefined
    const tag = current._tag
    if (typeof tag === "string" && HOST_DENIAL.test(tag)) {
      const message = typeof current.message === "string" ? current.message : typeof current.feedback === "string" ? current.feedback : ""
      const reason = upstreamText(message)
      return reason === "" ? "permission denied" : reason
    }
    if (tag === "Tool.Error" && isRecord(current.error)) {
      current = current.error
      continue
    }
    return undefined
  }
  return undefined
}

/** The server name of an alias, through the contract's one derivation. */
export function serverName(alias: string, aliases: readonly string[]): string {
  const name = serverOf(PLUGIN, alias, aliases)
  if (!name.ok) throw new Error(`jira: ${name.problems.join("; ")}`)
  return name.value
}

/** The text an MCP result carries, when the server answered JSON as text instead of structured content. */
function resultJson(result: unknown, tool: string): unknown {
  const value = isRecord(result) ? result : {}
  if (isRecord(value.output) || Array.isArray(value.output)) return value.output
  const content = typeof value.content === "string"
    ? value.content
    : Array.isArray(value.content)
      ? value.content.flatMap((part) => (isRecord(part) && part.type === "text" && typeof part.text === "string" ? [part.text] : [])).join("\n")
      : ""
  const text = typeof value.output === "string" ? value.output : content
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new ProviderError("UNAVAILABLE", `Atlassian's ${tool} answered in a shape this plugin cannot read`, "Call the tool directly to see Atlassian's answer, and run /jira.")
  }
}

export function createProvider(ctx: Pick<Plugin.Context, "tool" | "mcp">, options: ProviderOptions, mcpAllowance?: McpActionAllowance): Provider {
  const currentAliases = () => options.getAliases?.() ?? options.aliases ?? []
  const state = async (alias: string) => {
    const name = serverName(alias, currentAliases())
    const servers = await ctx.mcp.list().catch(() => undefined)
    const entry = servers?.data.find((server) => server.name === name)
    if (entry === undefined) return undefined
    const status = entry.status
    return { status: status.status, ...("error" in status && typeof status.error === "string" ? { error: status.error } : {}) }
  }

  /** Why a tool of this alias cannot be called now, as the contract's code and a next step. */
  const cannotCall = async (alias: string, tool: string): Promise<ProviderError> => {
    const name = serverName(alias, currentAliases())
    const entry = options.servers.get(name)
    if (entry?.kind === "conflict") {
      return new ProviderError(
        "UNAVAILABLE",
        `The ${name} MCP server is set to another address (${entry.url ?? "an unknown address"}), so this plugin does not call it`,
        `Set mcp.servers.${name} to Atlassian's Jira server, or remove it, then reload OpenCode.`,
      )
    }
    const found = await state(alias)
    if (found === undefined) {
      return new ProviderError("UNAVAILABLE", `The ${name} MCP server is not registered`, "Reload OpenCode, then run /jira.")
    }
    if (found.status === "needs_auth") {
      return new ProviderError("NEEDS_SIGN_IN", `The ${name} MCP server needs a sign-in before ${tool} can run`, `Open /mcps, choose ${name} and sign in, or run: opencode mcp auth ${name}`)
    }
    if (found.status === "connected") {
      return new ProviderError(
        "UNAVAILABLE",
        `The ${name} MCP server is connected and OpenCode does not list ${tool} for it`,
        `The sign-in may not grant that tool; sign in again as ${alias}, or use a method this account may read, then run /jira.`,
      )
    }
    const why = found.status === "pending" ? "is still connecting" : found.status === "disabled" ? "is disabled" : `failed (${safeReason(found.error ?? "no reason given")})`
    return new ProviderError("UNAVAILABLE", `The ${name} MCP server ${why}`, "Run /jira, follow its next step, then call it again.")
  }

  const executorFor = async (alias: string, tool: string) => {
    const name = serverName(alias, currentAliases())
    if (options.servers.get(name)?.kind === "conflict") throw await cannotCall(alias, tool)
    const id = toolAction(name, tool)
    const executor = (await ctx.tool.list()).find((entry) => entry.id === id)
    if (executor === undefined) throw await cannotCall(alias, tool)
    return { name, executor }
  }

  return {
    async available(alias, tool) {
      await executorFor(alias, tool)
    },
    async call(alias, tool, input, context) {
      context.signal.throwIfAborted()
      const { name, executor } = await executorFor(alias, tool)
      const innerId = `call_${randomUUID()}`
      const release = mcpAllowance?.dispatch(innerId, toolAction(name, tool))
      let result: Awaited<ReturnType<ToolExecutor["execute"]>>
      try {
        result = await executor.execute(input as never, { ...context, id: innerId } as ExecutorContext)
      } catch (error) {
        if (context.signal.aborted) throw error
        if (error instanceof Error && error.message.startsWith(`MCP server "${name}" `)) throw await cannotCall(alias, tool)
        const denied = hostDenial(error)
        if (denied !== undefined) {
          throw new ProviderError("PERMISSION_DENIED", `OpenCode denied the nested ${tool} call for ${alias}: ${denied}`, DECLINED_NEXT_STEP)
        }
        // OpenCode's Tool.Error for a call the vendor refused (MCP isError) has no cause; host permission denial was handled above.
        if (isRecord(error) && error._tag === "Tool.Error" && error.error === undefined) {
          const rawMessage = String(error.message ?? "")
          const reason = upstreamText(rawMessage)
          const isRateLimited = isRateLimitMessage(rawMessage) || error.status === 429 || (isRecord(error.data) && error.data.status === 429)
          if (isRateLimited) {
            const retryAfterSec = retryAfterFromError(error, rawMessage)
            throw new ProviderError("RATE_LIMITED", `Atlassian's ${tool} is rate-limited: ${reason}`, rateLimitNext(retryAfterSec), retryAfterSec)
          }
          throw new ProviderError("UNAVAILABLE", `Atlassian's ${tool} failed: ${reason}`, "Run /jira, then call it again.")
        }
        throw error
      } finally {
        release?.()
      }
      return resultJson(result, tool)
    },
  }
}
