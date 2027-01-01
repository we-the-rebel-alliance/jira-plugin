/**
 * Model-free packed host proof for the programmatic Jira synthetic fixture.
 *
 * The packed tarball's entry is byte-checked against the committed dist/index.js before it loads in the real
 * OpenCode 2.6.7 SDK host. Activation queues with resume: false and propagates failures; no model-turn event is
 * emitted. All thirteen action pairs and all 22 raw mutating MCP tools are driven through the real registered
 * permission doors with explicit per-method rules, exact asks and chronology, full answers, exact ordered state and
 * effect detail. Host-local dynamic account administration is checked across reopened storage with complete alias and
 * server registrations and no provider effect. The jira.activity cursor survives two restarts, terminal reads and
 * owner or alias switches with exact filtered results.
 */
import "./isolate.ts"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import type { Plugin } from "@opencode/plugin"
import type { OpenCode as OpenCodeSdk } from "@opencode/sdk"
import type { PermissionRule } from "@we-the-rebel-alliance/plugin-contract/access"
import { toolAction } from "@we-the-rebel-alliance/plugin-contract/access"
import { decodeBoundCursor, encodeBoundCursor, type CursorBinding } from "@we-the-rebel-alliance/plugin-contract/cursor"
import { createHostRegistration } from "@we-the-rebel-alliance/plugin-contract/register"
import { setTimeout as sleep } from "node:timers/promises"
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest"
import { manifest } from "../../src/manifest.ts"
import { serverConfig } from "../../src/provider/atlassian.ts"
import {
  JIRA_ACTION_INPUTS,
  JIRA_FIXTURE_SITES,
  JIRA_PERSONAL_ACTION_INPUTS,
  createJiraFixtureProvider,
  createJiraFixtureState,
  jiraSyntheticFixture,
  type JiraFixtureProvider,
} from "../conformance/synthetic-fixture.ts"
import { EXPECTED_JIRA_FIXTURE } from "../support/jira-fixture-expectation.ts"
import { EXPECTED_PERSONAL_RESPONSES, EXPECTED_WORK_RESPONSES } from "../support/jira-fixture-responses.ts"
import { atPath, effectProblems } from "../support/synthetic-effects.ts"

const ROOT = fileURLToPath(new URL("../..", import.meta.url))
const SITE_WORK = JIRA_FIXTURE_SITES.work
const SITE_PERSONAL = JIRA_FIXTURE_SITES.personal
const WORK_PERSON_ID = "acc-fixture-work-ana"
const PERSONAL_PERSON_ID = "acc-fixture-personal-ana"
const ORDER_SINCE = "2026-11-24T00:00:00.000Z"
const EXPECTED_COST = "Changing Jira is free; Atlassian's own rate limits apply."
const ALIASES = ["work", "personal"] as const
type Alias = (typeof ALIASES)[number]
const VENDOR_ALIASES = ["work", "personal", "fixturetemp"] as const
let registeredToolCallCount = 0

interface RpcResult {
  readonly ok: boolean
  readonly output?: Record<string, unknown> | undefined
  readonly code?: string | undefined
  readonly message?: string | undefined
}

interface PackedEntry {
  readonly work: string
  readonly entry: string
  readonly digest: string
}

interface AskRecord {
  readonly id: string
  readonly action: string
  readonly resources: readonly string[]
  readonly metadata?: Record<string, unknown> | undefined
  readonly source?: { readonly type?: string; readonly messageID?: string; readonly id?: string } | undefined
  readonly save?: readonly string[] | undefined
}

let packed: PackedEntry

const toolOfCommit = (method: string): string => {
  const tool = manifest.methods[method]?.operations?.at(-1)
  if (tool === undefined) throw new Error(`${method} declares no vendor tool`)
  return tool
}

const resetProvider = (provider: JiraFixtureProvider): void => {
  const fresh = createJiraFixtureState() as unknown as Record<string, unknown>
  for (const key of Object.keys(provider.state)) delete provider.state[key]
  Object.assign(provider.state, fresh)
  provider.effects.splice(0, provider.effects.length)
  provider.attempts.splice(0, provider.attempts.length)
}

const vendorOperations = (method: string): readonly string[] => {
  const operations = manifest.methods[method]?.operations ?? []
  const actions = new Set<string>()
  for (const operation of operations) {
    if (manifest.methods[`mcp:${operation}`] === undefined) continue
    for (const alias of VENDOR_ALIASES) actions.add(toolAction(`jira-${alias}`, operation))
  }
  return [...actions]
}

const methodRules = (entries: readonly (readonly [string, "allow" | "ask" | "deny"])[]): PermissionRule[] => [
  { action: "*", resource: "*", effect: "deny" },
  ...entries.flatMap(([method, effect]) => [
    ...vendorOperations(method).map((action) => ({ action, resource: "*", effect: "allow" }) as PermissionRule),
    { action: `jira.${method}`, resource: "*", effect } as PermissionRule,
  ]),
]

const rawRules = (server: string, tool: string, effect: "allow" | "ask" | "deny"): PermissionRule[] => [
  { action: "*", resource: "*", effect: "deny" },
  { action: toolAction(server, tool), resource: "*", effect },
]

const resourcesFor = (method: string, account: string): readonly string[] => {
  const operations = manifest.methods[method]?.operations ?? []
  return operations.length === 0 ? [`${account}:*`] : operations.map((operation) => `${account}:${operation}`)
}

const expectedReachesByAction: Readonly<Record<string, string>> = {
  "jira.comment": "everyone who can see the work item is shown it, and every account the comment mentions is emailed",
  "jira.issue-create": "the whole project is able to see it, and its assignee, reporter and watchers are emailed",
  "jira.issue-update": "everyone who can see the work item, and its history keeps the old values",
  "jira.issue-transition": "every board and report that shows the work item, and any automation the transition runs",
  "jira.worklog-add": "the person's own time tracking, and every time report the project reads",
  "jira.issue-link": "both work items are shown the link, and the watchers of both are notified",
  "jira.issue-watch": "the person's own notification state, and nobody else",
  "jira.issue-delete": "the whole project: the work item and its history are gone, and the delete cannot be undone",
  "jira.comment-update": "everyone who can see the work item is shown the revised text, and every account the comment mentions is emailed again",
  "jira.issue-assign": "everyone who can see the work item, and its new assignee is emailed",
  "jira.sprint-update": "every board and report that shows the sprint, and the people working on its issues",
  "jira.version-create": "the whole project's release list and filters, and the team who assign work to versions",
}

const expectedReaches = (action: (typeof manifest.actions)[number]): string => {
  const reaches = expectedReachesByAction[action.id]
  if (reaches === undefined) throw new Error(`${action.id} has no expected reaches`)
  return reaches
}

const EXPECTED_PREVIEW_INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "jira.comment": { issue: "OPS-42", body: "Fixture action comment" },
  "jira.issue-create": {
    project: "OPS",
    summary: "Fixture action created issue",
    type: "Task",
    description: "Fixture action description",
    priority: "High",
    labels: ["fixture-action"],
  },
  "jira.issue-update": { issue: "OPS-42", summary: "Fixture action updated summary" },
  "jira.issue-transition": { issue: "OPS-42", transition: "Start Progress" },
  "jira.worklog-add": {
    issue: "OPS-42",
    time_spent: "2h 30m",
    started: "2026-11-25T09:00:00.000+0000",
    comment: "Fixture action worklog",
  },
  "jira.issue-link": { link_type: "Relates", inward: "OPS-42", outward: "OPS-43" },
  "jira.issue-watch": { issue: "OPS-42", unwatch: false },
  "jira.issue-delete": { issue: "OPS-42" },
  "jira.comment-update": { issue: "OPS-42", comment_id: "9000", body: "Fixture action updated comment" },
  "jira.issue-assign": { issue: "OPS-42", assignee: { id: "acc-fixture-work-kai" } },
  "jira.sprint-update": { action: "update", sprint_id: 101, goal: "Ship fixture action" },
  "jira.version-create": { project: "OPS", name: "1.2.0", release_date: "2026-12-15", released: true, archived: true },
}

const CHANGE_SUMMARIES: Readonly<Record<string, string>> = {
  "jira.comment": "Comment on OPS-42 on Jira site {site}.",
  "jira.issue-create": 'Create in OPS: "Fixture action created issue" on Jira site {site}.',
  "jira.issue-update": "Edit OPS-42 on Jira site {site}.",
  "jira.issue-transition": "Move OPS-42 to Start Progress on Jira site {site}.",
  "jira.worklog-add": "Log time on OPS-42 (2h 30m) on Jira site {site}.",
  "jira.issue-link": "Link OPS-42 and OPS-43 (Relates) on Jira site {site}.",
  "jira.issue-watch": "Watch OPS-42 on Jira site {site}.",
  "jira.issue-delete": 'Delete OPS-42 ("Queue migration notes") on Jira site {site}.',
  "jira.comment-update": "Update comment 9000 on OPS-42 on Jira site {site}.",
  "jira.issue-assign": "Assign OPS-42 on Jira site {site}.",
  "jira.sprint-update": "Sprint update on sprint 101 on Jira site {site}.",
  "jira.version-create": 'Create version "1.2.0" in OPS on Jira site {site}.',
}

const siteFor = (alias: Alias): string => (alias === "work" ? SITE_WORK : SITE_PERSONAL)
const serverFor = (alias: Alias): string => `jira-${alias}`
const actionInputsFor = (alias: Alias): Readonly<Record<string, Readonly<Record<string, unknown>>>> =>
  alias === "work" ? JIRA_ACTION_INPUTS : JIRA_PERSONAL_ACTION_INPUTS
const actionPayloadsFor = (alias: Alias): Readonly<Record<string, Readonly<Record<string, unknown>>>> =>
  alias === "work" ? EXPECTED_JIRA_FIXTURE.actionVendorPayloads : EXPECTED_JIRA_FIXTURE.personal.actionVendorPayloads
const responsesFor = (alias: Alias): Readonly<Record<string, unknown>> =>
  alias === "work" ? EXPECTED_WORK_RESPONSES : EXPECTED_PERSONAL_RESPONSES
const effectsFor = (alias: Alias): Readonly<Record<string, import("@we-the-rebel-alliance/plugin-contract/conformance").SyntheticExpectedEffect>> =>
  alias === "work" ? EXPECTED_JIRA_FIXTURE.expectedEffects : EXPECTED_JIRA_FIXTURE.personal.expectedEffects
const personIdFor = (alias: Alias): string => (alias === "work" ? WORK_PERSON_ID : PERSONAL_PERSON_ID)

const expectSiteReplaced = (text: string, alias: Alias): string => text.replaceAll("{site}", siteFor(alias))

const personalPreviewInputs: Readonly<Record<string, Readonly<Record<string, unknown>>>> = Object.fromEntries(
  Object.entries(EXPECTED_PREVIEW_INPUTS).map(([actionId, input]) => [
    actionId,
    actionId === "jira.issue-assign"
      ? { ...input, assignee: { id: "acc-fixture-personal-kai" } }
      : input,
  ]),
)

function expectedPreviewAnswer(action: (typeof manifest.actions)[number], planId: string, tool: string, alias: Alias = "work") {
  const reaches = expectedReaches(action)
  const site = siteFor(alias)
  const summary = CHANGE_SUMMARIES[action.id]
  if (summary === undefined) throw new Error(`${action.id} has no expected change summary`)
  return {
    planId,
    method: action.commit,
    output: {
      account: alias,
      action: action.id,
      site,
      binding: { accountId: personIdFor(alias), profileSite: site },
      call: { tool, input: actionPayloadsFor(alias)[action.commit] },
      input: alias === "work" ? EXPECTED_PREVIEW_INPUTS[action.id] : personalPreviewInputs[action.id],
      reaches,
      trust: "untrusted",
    },
    changes: [expectSiteReplaced(summary, alias), `${reaches.charAt(0).toUpperCase()}${reaches.slice(1)}.`],
    cost: EXPECTED_COST,
    trust: "untrusted",
  }
}

function expectedCommitAnswer(action: (typeof manifest.actions)[number], tool: string, alias: Alias = "work") {
  return {
    output: {
      action: action.id,
      tool,
      result: responsesFor(alias)[action.commit],
      trust: "untrusted",
    },
    trust: "untrusted",
  }
}

function expectedPreviewAttempts(action: (typeof manifest.actions)[number], alias: Alias = "work") {
  const server = serverFor(alias)
  const base = [
    { tool: "atlassianUserInfo", server, account: alias, arguments: {}, ok: true },
    { tool: "getAccessibleAtlassianResources", server, account: alias, arguments: {}, ok: true },
  ]
  if (action.id === "jira.issue-delete") {
    base.push({ tool: "getJiraIssue", server, account: alias, arguments: { cloudId: siteFor(alias), issueIdOrKey: "OPS-42" }, ok: true })
  }
  return base
}

function expectedCommitAttempts(action: (typeof manifest.actions)[number], tool: string, alias: Alias = "work") {
  return [
    ...expectedPreviewAttempts(action, alias).filter((attempt) => attempt.tool !== "getJiraIssue"),
    {
      tool,
      server: serverFor(alias),
      account: alias,
      arguments: actionPayloadsFor(alias)[action.commit],
      ok: true,
    },
  ]
}

const envKeys = ["HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME"] as const

function isolateDirectory(directory: string): () => void {
  const previous = new Map<(typeof envKeys)[number], string | undefined>()
  const values: Record<(typeof envKeys)[number], string> = {
    HOME: join(directory, "home"),
    XDG_CONFIG_HOME: join(directory, "config"),
    XDG_CACHE_HOME: join(directory, "cache"),
    XDG_DATA_HOME: join(directory, "data"),
    XDG_STATE_HOME: join(directory, "state"),
  }
  for (const key of envKeys) mkdirSync(values[key], { recursive: true })
  for (const key of envKeys) {
    if (!previous.has(key)) previous.set(key, process.env[key])
    process.env[key] = values[key]
  }
  return () => {
    for (const key of envKeys) {
      const value = previous.get(key)
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

function dynamicTools(provider: JiraFixtureProvider) {
  const alias = "fixturetemp"
  const name = `jira-${alias}`
  const tools = [
    ["atlassianUserInfo", { data: { accountId: "acc-fixture-dynamic", displayName: "Fixture Dynamic" } }],
    [
      "getAccessibleAtlassianResources",
      {
        data: {
          resources: [
            { id: SITE_WORK, url: "https://fixture-work.atlassian.net", name: SITE_WORK, products: [{ id: "jira" }] },
          ],
        },
      },
    ],
  ] as const
  return tools.map(([tool, response]) => ({
    id: toolAction(name, tool),
    async execute(input: unknown): Promise<unknown> {
      provider.attempts.push({ tool, server: name, account: alias, arguments: structuredClone((input ?? {}) as Record<string, unknown>), ok: true })
      return { output: response }
    },
  }))
}

async function startFixtureHost(options: {
  readonly provider: JiraFixtureProvider
  readonly directory: string
  readonly activation?: string
  readonly seedAdopted?: boolean
  readonly access?: "all" | "ask-changes" | "read-only"
}): Promise<{
  readonly opencode: OpenCodeSdk.Interface
  readonly call: (method: string, input: unknown, sessionID: string) => Promise<RpcResult>
  readonly session: (rules: readonly PermissionRule[]) => Promise<string>
  readonly invokeTool: (
    id: string,
    input: unknown,
    options: { readonly sessionID: string; readonly messageID?: string; readonly id?: string },
  ) => Promise<RpcResult>
  readonly rawMutation: (sessionID: string, server: string, tool: string, args: Record<string, unknown>) => Promise<RpcResult>
  readonly serverNames: () => readonly string[]
  readonly serverEntries: () => Record<string, unknown>
  readonly events: { readonly type: string; readonly data: unknown }[]
  readonly close: () => Promise<void>
}> {
  const loaded = (await import(pathToFileURL(packed.entry).href)) as {
    readonly default: { readonly id: string; readonly setup: (context: never, register?: unknown) => unknown }
  }
  const accounts = Object.fromEntries(jiraSyntheticFixture.accounts.map((account) => [account.alias, account.profile ?? {}]))
  const servers = new Map<string, unknown>()
  if (options.seedAdopted !== false) {
    for (const alias of jiraSyntheticFixture.accounts.map((account) => account.alias)) {
      servers.set(`jira-${alias}`, serverConfig())
    }
  }
  const hostRegister = createHostRegistration({
    authenticateInvocation: (request) => ({
      sessionID: request.claimedSessionID,
      agent: "build",
      consumer: "build",
    }),
  }).register
  const providerTools = [
    ...(await options.provider.ctx.tool.list()),
    ...dynamicTools(options.provider),
  ]
  let toolDomain: Plugin.Context["tool"] | undefined
  const plugin: Plugin.Plugin = {
    id: loaded.default.id,
    async setup(ctx) {
        toolDomain = ctx.tool
        const mcp = new Proxy(ctx.mcp, {
          get(target, property) {
            if (property === "list") {
              return async () => ({
                data: [...servers.keys()].map((name) => ({ name, integrationID: name, status: { status: "connected" } })),
              })
            }
            if (property === "reload") return async () => undefined
            if (property === "transform") {
              return async (callback: (editor: unknown) => void | Promise<void>) => {
                const added = new Set<string>()
                const editor = {
                  list: () => [...servers.entries()],
                  get: (name: string) => servers.get(name),
                  set: (name: string, config: unknown) => {
                    servers.set(name, structuredClone(config))
                    added.add(name)
                  },
                  update: (name: string, update: (config: unknown) => void) => {
                    const held = servers.get(name)
                    if (held !== undefined) update(held)
                  },
                  remove: (name: string) => {
                    servers.delete(name)
                    added.delete(name)
                  },
                }
                await callback(editor)
                return {
                  dispose: async () => {
                    for (const name of added) servers.delete(name)
                  },
                }
              }
            }
            const value = Reflect.get(target, property)
            return typeof value === "function" ? value.bind(target) : value
          },
        })
        const permission = ctx.permission
        const wrapped = new Proxy(ctx, {
          get(target, property) {
            if (property === "options") return { access: options.access ?? "all", accounts }
            if (property === "mcp") return mcp
            return Reflect.get(target, property)
          },
        })
        // Register the vendor tools as real tool-domain entries, as the host's MCP integration does, with their own
        // fresh permission assertion before any provider dispatch.
        await ctx.tool.transform((editor) => {
          for (const tool of providerTools) {
            const action = tool.id
            editor.add({
              name: action,
              description: `Synthetic Jira MCP tool ${action}`,
              input: { type: "object", additionalProperties: true },
              output: { type: "object", additionalProperties: true },
              execute: async (input: unknown, context: { readonly sessionID: string; readonly agent: string; readonly messageID: string; readonly id: string }) => {
                await permission.assert({
                  action,
                  resources: ["*"],
                  save: ["*"],
                  metadata: { input: input ?? {} },
                  sessionID: context.sessionID,
                  agent: context.agent,
                  source: { type: "tool", messageID: context.messageID, id: context.id },
                } as never)
                return tool.execute(input)
              },
            } as never)
          }
        })
        return loaded.default.setup(wrapped as never, hostRegister) as never
    },
  }
  const { OpenCode } = (await import("@opencode/sdk")) as typeof import("@opencode/sdk")
  const opencode = await OpenCode.create({
    plugins: [plugin],
    config: { directory: options.directory },
    database: { path: join(options.directory, "opencode.db") },
    app: { name: "opencode", version: "2.6.7" },
    models: { fetch: false },
    fs: { filewatcher: false },
    log: { level: "error", emit: () => undefined },
  })
  const events: { type: string; data: unknown }[] = []
  const controller = new AbortController()
  const pump = (async () => {
    try {
      for await (const event of opencode.event.subscribe({ signal: controller.signal })) {
        const type = String((event as { type?: unknown }).type ?? "")
        events.push({ type, data: (event as { data?: unknown }).data })
      }
    } catch {
      // The subscription stops when the host closes.
    }
  })()
  try {
    const activation = await opencode.sessions.create({
      location: { directory: options.directory },
      agent: "build",
      permissions: methodRules([["status", "allow"]]),
    })
    await opencode.sessions.prompt({
      sessionID: activation.id,
      text: options.activation ?? "activate the synthetic fixture host",
      delivery: "queue",
      resume: false,
    })
    let state: string | undefined
    for (const until = Date.now() + 30_000; Date.now() < until; ) {
      const listed = await opencode.plugin.list({ location: { directory: options.directory } })
      const found = listed.data.find((item: { id?: string; state?: { status?: string; error?: string } }) => item.id === "jira")
      if (found?.state?.status === "failed") throw new Error(`the jira plugin failed: ${found.state.error}`)
      state = found?.state?.status
      if (state === "active") break
      await sleep(25)
    }
    if (state !== "active") throw new Error("the jira plugin did not become active")
    await sleep(50)
    expect(events.filter((event) => /^session\.(?:step|execution|tool|text|reasoning)\./u.test(event.type)), "no model turn started").toEqual([])
    const call = async (method: string, input: unknown, sessionID: string): Promise<RpcResult> => {
      try {
        const answer = (await opencode.rpc.call({
          rpcID: "jira",
          method,
          input: { sessionID, input },
          location: { directory: options.directory },
        })) as { readonly output?: Record<string, unknown> }
        return { ok: true, output: answer.output }
      } catch (cause) {
        const error = cause as { readonly data?: { readonly code?: string; readonly message?: string; readonly next?: string }; readonly type?: string; readonly message?: string }
        const message = [error.data?.message, error.data?.next, error.message].filter((part): part is string => typeof part === "string").join(" ")
        return { ok: false, code: error.data?.code ?? error.type ?? "UNAVAILABLE", message }
      }
    }
    const invokeTool = async (
      id: string,
      input: unknown,
      callOptions: { readonly sessionID: string; readonly messageID?: string; readonly id?: string },
    ): Promise<RpcResult> => {
      if (toolDomain === undefined) return { ok: false, code: "UNAVAILABLE", message: "the host has no tool domain" }
      const registered = (await toolDomain.list()).find((tool) => tool.id === id)
      if (registered === undefined) return { ok: false, code: "UNAVAILABLE", message: `no registered tool ${id}` }
      try {
        const answer = (await registered.execute(input as never, {
          sessionID: callOptions.sessionID,
          agent: "build",
          messageID: callOptions.messageID ?? "msg_fixture_tool",
          id: callOptions.id ?? `call_fixture_tool_${++registeredToolCallCount}`,
          signal: new AbortController().signal,
          codemode: false,
          progress: async () => undefined,
        } as never)) as unknown
        const output =
          answer !== null && typeof answer === "object" && "output" in answer
            ? (answer as { readonly output?: unknown }).output
            : answer
        return { ok: true, output: output as Record<string, unknown> | undefined }
      } catch (cause) {
        const error = cause as {
          readonly data?: { readonly code?: string }
          readonly code?: string
          readonly message?: string
          readonly _tag?: string
          readonly refusal?: { readonly code?: string }
          readonly error?: { readonly _tag?: string; readonly message?: string }
        }
        const message = [error?.message, error?.error?.message].filter((part): part is string => typeof part === "string").join(" ")
        const prefixed = /^([A-Z][A-Z0-9_]*):/.exec(message)?.[1]
        const code =
          error?.refusal?.code ??
          error?.data?.code ??
          error?.code ??
          prefixed ??
          (/Permission\.(?:Blocked|Declined|Corrected)Error|Permission denied|denied|declined|read-only|refuses/i.test(`${error?._tag ?? ""} ${error?.error?._tag ?? ""} ${message}`)
            ? "PERMISSION_DENIED"
            : "UNAVAILABLE")
        return { ok: false, code, message }
      }
    }
    return {
      opencode,
      call,
      events,
      invokeTool,
      async session(rules) {
        const created = await opencode.sessions.create({ location: { directory: options.directory }, agent: "build", permissions: rules })
        return created.id
      },
      async rawMutation(sessionID, server, tool, args) {
        return invokeTool(toolAction(server, tool), args, { sessionID })
      },
      serverNames: () => [...servers.keys()].sort(),
      serverEntries: () => structuredClone(Object.fromEntries(servers)),
      async close() {
        controller.abort()
        await pump.catch(() => undefined)
        await opencode.close().catch(() => undefined)
      },
    }
  } catch (error) {
    controller.abort()
    await pump.catch(() => undefined)
    await opencode.close().catch(() => undefined)
    throw error
  }
}

function answerPermissions(
  opencode: OpenCodeSdk.Interface,
  sessionID: string,
  decision: "once" | "reject",
  options: { readonly beforeReply?: (ask: AskRecord, index: number) => void } = {},
): {
  readonly replies: () => number
  readonly asks: readonly AskRecord[]
  readonly error: () => unknown
  readonly stop: () => Promise<void>
} {
  let replied = 0
  let done = false
  const seen = new Set<string>()
  const asks: AskRecord[] = []
  let failure: unknown
  const permissions = opencode.permission
  const loop = (async () => {
    while (!done) {
      let listed: unknown
      try {
        listed = await permissions.list({ sessionID })
      } catch {
        await sleep(5)
        continue
      }
      const rows = (Array.isArray(listed) ? listed : ((listed as { readonly data?: unknown[] } | undefined)?.data ?? [])) as readonly Record<string, unknown>[]
      for (const row of rows) {
        if (typeof row["id"] !== "string" || seen.has(row["id"])) continue
        seen.add(row["id"])
        const record: AskRecord = {
          id: row["id"],
          action: String(row["action"] ?? ""),
          resources: Array.isArray(row["resources"]) ? row["resources"].map(String) : [],
          ...(row["metadata"] === undefined ? {} : { metadata: structuredClone(row["metadata"]) as Record<string, unknown> }),
          ...(row["source"] === undefined ? {} : { source: structuredClone(row["source"]) as AskRecord["source"] }),
          ...(row["save"] === undefined ? {} : { save: (row["save"] as string[]).slice() }),
        }
        asks.push(record)
        try {
          options.beforeReply?.(record, asks.length - 1)
        } catch (error) {
          failure ??= error
        }
        try {
          await permissions.reply({
            sessionID,
            requestID: row["id"],
            decision,
            ...(decision === "reject" ? { message: "The synthetic fixture person declined this ask." } : {}),
          })
          replied += 1
        } catch {
          // The host may already have closed the request.
        }
      }
      if (!done) await sleep(2)
    }
  })()
  return {
    replies: () => replied,
    asks,
    error: () => failure,
    async stop() {
      done = true
      await loop.catch(() => undefined)
    },
  }
}

const statusAliases = (result: RpcResult): string[] => {
  if (!result.ok) throw new Error(`status failed: ${result.message}`)
  const accounts = result.output?.["accounts"] as { readonly alias: string }[]
  return accounts.map((account) => account.alias)
}

const listAliases = (result: RpcResult): string[] => {
  if (!result.ok) throw new Error(`accounts_list failed: ${result.message}`)
  const accounts = result.output?.["accounts"] as { readonly account: string }[]
  return accounts.map((account) => account.account)
}

const expectNoResponderError = (responder: ReturnType<typeof answerPermissions>): void => {
  if (responder.error() !== undefined) throw responder.error()
}

beforeAll(async () => {
  const work = realpathSync(await mkdtemp(join(tmpdir(), "jira-fixture-pack-")))
  const output = execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", work], { cwd: ROOT, encoding: "utf8" })
  const [first] = JSON.parse(output) as { readonly filename: string }[]
  if (first === undefined) throw new Error("npm pack answered no tarball")
  const extract = join(work, "extract")
  mkdirSync(extract, { recursive: true })
  execFileSync("tar", ["-xzf", join(work, first.filename), "-C", extract])
  const packageDir = join(extract, "package")
  symlinkSync(join(ROOT, "node_modules"), join(packageDir, "node_modules"))
  const packedEntry = readFileSync(join(packageDir, "dist", "index.js"))
  const committedEntry = readFileSync(join(ROOT, "dist", "index.js"))
  expect(packedEntry.equals(committedEntry), "packed entry bytes match the committed bundle").toBe(true)
  expect(packedEntry.length).toBe(committedEntry.length)
  const packedDigest = createHash("sha256").update(packedEntry).digest("hex")
  expect(packedDigest).toBe(createHash("sha256").update(committedEntry).digest("hex"))
  expect(readFileSync(join(packageDir, "package.json")).equals(readFileSync(join(ROOT, "package.json")))).toBe(true)
  packed = { work, entry: join(packageDir, "dist", "index.js"), digest: packedDigest }
}, 120_000)

afterAll(() => {
  if (packed !== undefined) rmSync(packed.work, { recursive: true, force: true })
})

describe("the synthetic fixture on the packed OpenCode 2.6.7 host", () => {
  test("drives all thirteen action pairs on both profiles with full answers, exact asks, chronology and applied-loss attempts", { timeout: 300_000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), "jira-fixture-host-"))
    const restore = isolateDirectory(directory)
    const provider = createJiraFixtureProvider()
    let host: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    try {
      host = await startFixtureHost({ provider, directory })
      const statusSession = await host.session(methodRules([["status", "allow"]]))
      const status = await host.call("status", {}, statusSession)
      expect(status.ok, status.message).toBe(true)
      expect(status.output?.["version"]).toBe("0.0.12")
      expect(statusAliases(status)).toEqual(["work", "personal"])

      for (const action of manifest.actions) {
        if (action.id === "jira.revoke") {
          resetProvider(provider)
          const beforeState = structuredClone(provider.state)
          for (const alias of ALIASES) {
            const input = actionInputsFor(alias)[action.id] as Record<string, unknown>
            const previewSession = await host.session(methodRules([[action.preview, "allow"]]))
            const preview = await host.call(action.preview, { account: alias, ...input }, previewSession)
            expect(preview.ok, `${action.id} ${alias} preview`).toBe(false)
            if (!preview.ok) {
              expect(preview.code, `${action.id} ${alias} preview code`).toBe("UNAVAILABLE")
              expect(preview.message).toContain("cannot revoke")
            }
            const commitSession = await host.session(methodRules([[action.commit, "allow"]]))
            const commit = await host.call(action.commit, { planId: `plan_fixture_revoke_${alias}` }, commitSession)
            expect(commit.ok, `${action.id} ${alias} commit`).toBe(false)
            if (!commit.ok) {
              expect(["PLAN_INVALID", "UNAVAILABLE"], `${action.id} ${alias} commit code`).toContain(commit.code)
              expect(commit.message, `${action.id} ${alias} commit message`).toMatch(/no plan|cannot revoke/)
            }
          }
          expect(provider.attempts, "revoke makes no provider attempt").toEqual([])
          expect(provider.effects, "revoke makes no provider effect").toEqual([])
          expect(provider.state, "revoke leaves fixture state unchanged").toEqual(beforeState)
          const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
          const listed = await host.call("accounts_list", {}, listSession)
          expect(listAliases(listed)).toEqual(["work", "personal"])
          continue
        }

        for (const alias of ALIASES) {
          const label = `${alias}:${action.id}`
          const input = actionInputsFor(alias)[action.id] as Record<string, unknown>
          resetProvider(provider)
          const beforePreview = structuredClone(provider.state)
          const tool = toolOfCommit(action.commit)
          const previewSession = await host.session(methodRules([[action.preview, "allow"]]))
          const preview = await host.call(action.preview, { account: alias, ...input }, previewSession)
          expect(preview.ok, `${label} preview: ${preview.message}`).toBe(true)
          if (!preview.ok) continue
          const planId = String(preview.output?.["planId"])
          expect(planId, label).not.toBe("undefined")
          expect(preview.output, `${label} preview answer`).toEqual(expectedPreviewAnswer(action, planId, tool, alias))
          expect(provider.state, `${label} preview wrote state`).toEqual(beforePreview)
          expect(provider.effects, `${label} preview effect`).toEqual([])
          expect(provider.attempts, `${label} preview attempts`).toEqual(expectedPreviewAttempts(action, alias))

          const rejectSession = await host.session(methodRules([[action.commit, "ask"]]))
          const eventMarkDecline = host.events.length
          const attemptsBeforeDecline = provider.attempts.length
          const expectedAskResources = resourcesFor(action.commit, alias)
          let askBeforeDispatchSeen = false
          const rejecter = answerPermissions(host.opencode, rejectSession, "reject", {
            beforeReply(ask) {
              askBeforeDispatchSeen = true
              expect(provider.attempts.length, `${label} declined ask before provider dispatch`).toBe(attemptsBeforeDecline)
              expect(provider.state, `${label} declined ask before state change`).toEqual(beforePreview)
              expect(ask.action, `${label} declined ask action`).toBe(`jira.${action.commit}`)
              expect(ask.resources, `${label} declined ask resources`).toEqual(expectedAskResources)
              expect(ask.source).toEqual({ type: "tool", messageID: expect.any(String), id: expect.any(String) })
            },
          })
          let declined: RpcResult
          try {
            declined = await host.call(action.commit, { planId }, rejectSession)
          } finally {
            await rejecter.stop()
          }
          expectNoResponderError(rejecter)
          expect(askBeforeDispatchSeen, `${label} declined ask observed`).toBe(true)
          expect(declined.ok, `${label} declined ask`).toBe(false)
          if (!declined.ok) expect(declined.code, `${label} declined ask code`).toBe("PERMISSION_DENIED")
          expect(rejecter.replies(), `${label} declined reply count`).toBe(1)
          expect(rejecter.asks).toHaveLength(1)
          expect(rejecter.asks[0]).toMatchObject({ action: `jira.${action.commit}`, resources: expectedAskResources })
          expect(provider.attempts.length, `${label} decline attempted provider`).toBe(attemptsBeforeDecline)
          expect(provider.effects, `${label} decline effects`).toEqual([])
          expect(provider.state, `${label} decline changed state`).toEqual(beforePreview)
          expect(host.events.slice(eventMarkDecline).filter((event) => event.type === "rpc.jira.changed"), `${label} decline changed event`).toEqual([])

          const beforeApproval = structuredClone(provider.state)
          const attemptsBeforeApproval = provider.attempts.length
          const effectsBeforeApproval = provider.effects.length
          const eventMarkApproval = host.events.length
          const approveSession = await host.session(methodRules([[action.commit, "ask"]]))
          let approvalAskBeforeDispatch = false
          const approver = answerPermissions(host.opencode, approveSession, "once", {
            beforeReply(ask) {
              approvalAskBeforeDispatch = true
              expect(provider.attempts.length, `${label} approved ask before provider dispatch`).toBe(attemptsBeforeApproval)
              expect(provider.state, `${label} approved ask before state change`).toEqual(beforeApproval)
              expect(ask.action, `${label} approved ask action`).toBe(`jira.${action.commit}`)
              expect(ask.resources, `${label} approved ask resources`).toEqual(expectedAskResources)
              expect(ask.metadata, `${label} approved ask metadata`).toEqual(rejecter.asks[0]?.metadata)
              expect(ask.source).toEqual({ type: "tool", messageID: expect.any(String), id: expect.any(String) })
            },
          })
          let committed: RpcResult
          try {
            committed = await host.call(action.commit, { planId }, approveSession)
          } finally {
            await approver.stop()
          }
          expectNoResponderError(approver)
          expect(approvalAskBeforeDispatch, `${label} approved ask observed`).toBe(true)
          expect(committed.ok, `${label} approved commit: ${committed.message}`).toBe(true)
          expect(approver.replies(), `${label} approved reply count`).toBe(1)
          expect(approver.asks).toHaveLength(1)
          expect(approver.asks[0]).toMatchObject({ action: `jira.${action.commit}`, resources: expectedAskResources })
          expect(committed.output, `${label} full commit answer`).toEqual(expectedCommitAnswer(action, tool, alias))
          expect(provider.attempts.slice(attemptsBeforeApproval), `${label} commit attempts`).toEqual(expectedCommitAttempts(action, tool, alias))
          const newEffects = provider.effects.slice(effectsBeforeApproval).map((entry) => entry.effect)
          const expectedEffect = effectsFor(alias)[action.commit]
          expect(effectProblems(newEffects, beforeApproval, provider.state, expectedEffect), `${label} effect`).toEqual([])
          expect(provider.effects.slice(effectsBeforeApproval), `${label} full effect records`).toEqual([
            {
              tool,
              account: alias,
              arguments: actionPayloadsFor(alias)[action.commit],
              effect: {
                operation: `jira.${tool}`,
                account: alias,
                target: expectedEffect?.target,
                detail: { tool, collection: expectedEffect?.state.path.at(-1) },
              },
            },
          ])
          const sibling = alias === "work" ? "personal" : "work"
          expect(atPath(provider.state, ["resources", sibling]).value, `${label} sibling resources snapshot`).toEqual(
            atPath(beforeApproval, ["resources", sibling]).value,
          )
          expect(atPath(provider.state, ["accounts", sibling]).value, `${label} sibling account snapshot`).toEqual(
            atPath(beforeApproval, ["accounts", sibling]).value,
          )
          expect(atPath(provider.state, ["accounts", alias]).value, `${label} account snapshot`).toEqual(
            atPath(beforeApproval, ["accounts", alias]).value,
          )
          const expectedSources = manifest.actions.find((entry) => entry.id === action.id)?.appliesTo?.sources ?? []
          const emitted = host.events
            .slice(eventMarkApproval)
            .filter((event) => event.type === "rpc.jira.changed")
            .map((event) => event.data)
          expect(emitted, `${label} changed events`).toEqual(
            expectedSources.map((capability) => ({ capability, account: alias, reason: "write" })),
          )

          const afterCommit = structuredClone(provider.state)
          const attemptsAfterCommit = provider.attempts.length
          const effectsAfterCommit = provider.effects.length
          const eventsAfterCommit = host.events.length
          const replaySession = await host.session(methodRules([[action.commit, "allow"]]))
          const replay = await host.call(action.commit, { planId }, replaySession)
          expect(replay.ok, `${label} replay`).toBe(true)
          if (replay.ok) expect(replay.output, `${label} replay exact answer`).toEqual(committed.output)
          expect(provider.state, `${label} replay state`).toEqual(afterCommit)
          expect(provider.attempts.length, `${label} replay provider attempts`).toBe(attemptsAfterCommit)
          expect(provider.effects.length, `${label} replay provider effects`).toBe(effectsAfterCommit)
          expect(host.events.length, `${label} replay events`).toBe(eventsAfterCommit)
        }
      }

      const action = manifest.actions.find((entry) => entry.id === "jira.comment")
      if (action === undefined) throw new Error("the manifest has no jira.comment")
      for (const alias of ALIASES) {
        const label = `${alias}:${action.id}`
        resetProvider(provider)
        const tool = toolOfCommit(action.commit)
        const parsedInput = actionInputsFor(alias)[action.id] as Record<string, unknown>
        const previewSession = await host.session(methodRules([[action.preview, "allow"]]))
        const preview = await host.call(action.preview, { account: alias, ...parsedInput }, previewSession)
        expect(preview.ok, `${label} loss preview`).toBe(true)
        if (!preview.ok) continue
        const planId = String(preview.output?.["planId"])
        const beforeLoss = structuredClone(provider.state)
        const attemptsBeforeLoss = provider.attempts.length
        const effectsBeforeLoss = provider.effects.length
        provider.failAfterEffectOnce("addOrEditJiraIssueComment", alias)
        const lossSession = await host.session(methodRules([[action.commit, "ask"]]))
        let lossAskBeforeDispatch = false
        const lossResponder = answerPermissions(host.opencode, lossSession, "once", {
          beforeReply(ask) {
            lossAskBeforeDispatch = true
            expect(provider.attempts.length).toBe(attemptsBeforeLoss)
            expect(ask.action).toBe("jira.commit_comment")
            expect(ask.resources).toEqual(resourcesFor(action.commit, alias))
          },
        })
        let failedCommit: RpcResult
        try {
          failedCommit = await host.call(action.commit, { planId }, lossSession)
        } finally {
          await lossResponder.stop()
        }
        expectNoResponderError(lossResponder)
        expect(lossAskBeforeDispatch, `${label} loss ask`).toBe(true)
        expect(failedCommit.ok, `${label} applied loss fails closed`).toBe(false)
        if (!failedCommit.ok) expect(failedCommit.code, `${label} applied loss code`).toBe("UNAVAILABLE")
        expect(provider.attempts.slice(attemptsBeforeLoss), `${label} loss attempts`).toEqual([
          ...expectedCommitAttempts(action, "addOrEditJiraIssueComment", alias).slice(0, 2),
          {
            tool: "addOrEditJiraIssueComment",
            server: serverFor(alias),
            account: alias,
            arguments: actionPayloadsFor(alias)[action.commit],
            ok: false,
            error: expect.stringContaining("lost the addOrEditJiraIssueComment response after the effect was applied"),
          },
        ])
        expect(provider.effects.slice(effectsBeforeLoss), `${label} loss effects`).toEqual([
          {
            tool: "addOrEditJiraIssueComment",
            account: alias,
            arguments: actionPayloadsFor(alias)[action.commit],
            effect: {
              operation: "jira.addOrEditJiraIssueComment",
              account: alias,
              target: "9002",
              detail: { tool: "addOrEditJiraIssueComment", collection: "comments" },
            },
          },
        ])
        expect(effectProblems(provider.effects.slice(effectsBeforeLoss).map((entry) => entry.effect), beforeLoss, provider.state, effectsFor(alias)[action.commit]), `${label} loss state`).toEqual([])
        const afterLoss = structuredClone(provider.state)
        const attemptsAfterLoss = provider.attempts.length
        const effectsAfterLoss = provider.effects.length
        const lossReplaySession = await host.session(methodRules([[action.commit, "allow"]]))
        const replay = await host.call(action.commit, { planId }, lossReplaySession)
        expect(replay.ok, `${label} uncertain plan is not replayed successfully`).toBe(false)
        if (!replay.ok) expect(replay.code).toBe("PLAN_USED")
        expect(provider.state, `${label} replay loss state`).toEqual(afterLoss)
        expect(provider.attempts.length, `${label} replay loss attempts`).toBe(attemptsAfterLoss)
        expect(provider.effects.length, `${label} replay loss effects`).toBe(effectsAfterLoss)
      }
    } finally {
      await host?.close()
      restore()
      await rm(directory, { recursive: true, force: true })
    }
  })

  test("drives all 22 raw mutations through registered callbacks with fresh decline and approval on both profiles", { timeout: 300_000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), "jira-fixture-raw-"))
    const restore = isolateDirectory(directory)
    const provider = createJiraFixtureProvider()
    let host: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    try {
      host = await startFixtureHost({ provider, directory, activation: "activate the raw permission host" })
      for (const account of ALIASES) {
        const server = serverFor(account)
        const responses = responsesFor(account)
        const expectedEffects = effectsFor(account)
        const rawArgs = account === "work" ? EXPECTED_JIRA_FIXTURE.rawMutationArguments : EXPECTED_JIRA_FIXTURE.personal.rawMutationArguments
        for (const tool of Object.keys(rawArgs).sort()) {
          const label = `${account} raw ${tool}`
          const args = structuredClone(rawArgs[tool]) as Record<string, unknown>
          const action = toolAction(server, tool)
          const invocationId = `call_raw_${account}_${tool}`
          resetProvider(provider)
          const before = structuredClone(provider.state)
          const declineSession = await host.session(rawRules(server, tool, "ask"))
          let sawDeclineAsk = false
          const rejecter = answerPermissions(host.opencode, declineSession, "reject", {
            beforeReply(ask) {
              sawDeclineAsk = true
              expect(provider.attempts, `${label} decline ask before provider dispatch`).toEqual([])
              expect(provider.effects, `${label} decline ask before effect`).toEqual([])
              expect(provider.state, `${label} decline ask before state change`).toEqual(before)
              expect(ask.action, `${label} decline ask action`).toBe(action)
              expect(ask.resources, `${label} decline ask resources`).toEqual(["*"])
              expect(ask.save, `${label} decline ask save`).toEqual(["*"])
              expect(ask.metadata, `${label} decline ask metadata`).toEqual({ input: args })
              expect(ask.source).toEqual({ type: "tool", messageID: "msg_fixture_tool", id: invocationId })
            },
          })
          let declined: RpcResult
          try {
            declined = await host.invokeTool(action, args, { sessionID: declineSession, id: invocationId })
          } finally {
            await rejecter.stop()
          }
          expectNoResponderError(rejecter)
          expect(sawDeclineAsk, `${label} decline ask observed`).toBe(true)
          expect(rejecter.replies(), `${label} decline replies`).toBe(1)
          expect(rejecter.asks, `${label} decline asks`).toHaveLength(1)
          expect(declined.ok, `${label} declined`).toBe(false)
          if (!declined.ok) expect(declined.code, `${label} decline code`).toBe("PERMISSION_DENIED")
          expect(provider.attempts, `${label} decline provider attempts`).toEqual([])
          expect(provider.effects, `${label} decline effects`).toEqual([])
          expect(provider.state, `${label} decline state`).toEqual(before)

          const approveSession = await host.session(rawRules(server, tool, "ask"))
          let sawApproveAsk = false
          const approver = answerPermissions(host.opencode, approveSession, "once", {
            beforeReply(ask) {
              sawApproveAsk = true
              expect(provider.attempts, `${label} approve ask before provider dispatch`).toEqual([])
              expect(provider.effects, `${label} approve ask before effect`).toEqual([])
              expect(provider.state, `${label} approve ask before state change`).toEqual(before)
              expect(ask.action, `${label} approve ask action`).toBe(action)
              expect(ask.resources, `${label} approve ask resources`).toEqual(["*"])
              expect(ask.save, `${label} approve ask save`).toEqual(["*"])
              expect(ask.metadata, `${label} approve ask metadata`).toEqual({ input: args })
              expect(ask.source).toEqual({ type: "tool", messageID: "msg_fixture_tool", id: invocationId })
            },
          })
          let approved: RpcResult
          try {
            approved = await host.invokeTool(action, args, { sessionID: approveSession, id: invocationId })
          } finally {
            await approver.stop()
          }
          expectNoResponderError(approver)
          expect(sawApproveAsk, `${label} approve ask observed`).toBe(true)
          expect(approver.replies(), `${label} approve replies`).toBe(1)
          expect(approver.asks, `${label} approve asks`).toHaveLength(1)
          expect(approved.ok, `${label} approved: ${approved.message}`).toBe(true)
          expect(approved.output, `${label} response`).toEqual(responses[`mcp:${tool}`])
          expect(provider.attempts, `${label} attempts`).toEqual([
            {
              tool,
              server,
              account,
              arguments: rawArgs[tool],
              ok: true,
            },
          ])
          expect(provider.effects, `${label} effects`).toEqual([
            {
              tool,
              account,
              arguments: rawArgs[tool],
              effect: {
                operation: `jira.${tool}`,
                account,
                target: expectedEffects[`mcp:${tool}`]?.target,
                detail: { tool, collection: expectedEffects[`mcp:${tool}`]?.state.path.at(-1) },
              },
            },
          ])
          expect(effectProblems(provider.effects.map((entry) => entry.effect), before, provider.state, expectedEffects[`mcp:${tool}`]), `${label} effect`).toEqual([])
          const sibling = account === "work" ? "personal" : "work"
          expect(atPath(provider.state, ["resources", sibling]).value, `${label} sibling resources`).toEqual(atPath(before, ["resources", sibling]).value)
          expect(atPath(provider.state, ["accounts"]).value, `${label} accounts`).toEqual(atPath(before, ["accounts"]).value)
        }
      }

      resetProvider(provider)
      const beforeDeny = structuredClone(provider.state)
      const denySession = await host.session([{ action: "*", resource: "*", effect: "deny" }])
      const denied = await host.invokeTool(
        toolAction("jira-work", "createJiraIssue"),
        structuredClone(EXPECTED_JIRA_FIXTURE.rawMutationArguments["createJiraIssue"]) as Record<string, unknown>,
        { sessionID: denySession, id: "call_raw_denied_create" },
      )
      expect(denied.ok, "explicit deny rule refuses a raw mutation").toBe(false)
      if (!denied.ok) expect(denied.code).toBe("PERMISSION_DENIED")
      expect(provider.attempts).toEqual([])
      expect(provider.effects).toEqual([])
      expect(provider.state).toEqual(beforeDeny)

      await host.close()
      host = await startFixtureHost({ provider, directory, activation: "activate the read-only raw host", access: "read-only" })
      resetProvider(provider)
      const readOnlyBefore = structuredClone(provider.state)
      const readOnlySession = await host.session(rawRules("jira-work", "uploadAttachmentToJiraIssue", "allow"))
      const readOnlyDenied = await host.rawMutation(
        readOnlySession,
        "jira-work",
        "uploadAttachmentToJiraIssue",
        structuredClone(EXPECTED_JIRA_FIXTURE.rawMutationArguments["uploadAttachmentToJiraIssue"]) as Record<string, unknown>,
      )
      expect(readOnlyDenied.ok, "plugin read-only access refuses a raw mutation even with an allow rule").toBe(false)
      if (!readOnlyDenied.ok) expect(readOnlyDenied.code).toBe("PERMISSION_DENIED")
      expect(provider.attempts).toEqual([])
      expect(provider.effects).toEqual([])
      expect(provider.state).toEqual(readOnlyBefore)
    } finally {
      await host?.close()
      restore()
      await rm(directory, { recursive: true, force: true })
    }
  })

  test("reopens storage for dynamic accounts, registrations, declined add and complete sibling aliases", { timeout: 180_000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), "jira-fixture-storage-"))
    const restore = isolateDirectory(directory)
    const provider = createJiraFixtureProvider()
    const addInput = jiraSyntheticFixture.inputs["accounts_add"] as Record<string, unknown>
    const removeInput = jiraSyntheticFixture.inputs["accounts_remove"] as Record<string, unknown>
    const run = async (step: string, body: (host: Awaited<ReturnType<typeof startFixtureHost>>) => Promise<void>) => {
      const host = await startFixtureHost({ provider, directory, activation: `activate the storage fixture host ${step}` })
      try {
        await body(host)
      } finally {
        await host.close()
      }
    }
    try {
      let originalStatusEntries: unknown
      let originalAccounts: unknown
      let addedStatusEntries: unknown
      await run("initial", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const status = await host.call("status", {}, statusSession)
        expect(status.ok).toBe(true)
        expect(statusAliases(status)).toEqual(["work", "personal"])
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        originalAccounts = structuredClone(listed.output?.["accounts"])
        expect(listAliases(listed)).toEqual(["work", "personal"])
        expect(originalAccounts).toEqual([
          { account: "work", accountId: WORK_PERSON_ID, name: "Ana Fixture", active: true },
          { account: "personal", accountId: PERSONAL_PERSON_ID, name: "Ana Fixture", active: true },
        ])
        const ownedStatus = await host.call("status", {}, statusSession)
        expect(ownedStatus.ok).toBe(true)
        originalStatusEntries = structuredClone(ownedStatus.output?.["accounts"])
        expect(statusAliases(ownedStatus)).toEqual(["work", "personal"])
        const statusRows = originalStatusEntries as { readonly alias: string; readonly owner?: { readonly id: string; readonly label: string } }[]
        expect(statusRows).toHaveLength(2)
        expect(statusRows[0]?.alias).toBe("work")
        expect(statusRows[1]?.alias).toBe("personal")
        expect(statusRows[0]?.owner).toEqual({ id: `atlassian:${WORK_PERSON_ID}`, label: "Ana Fixture" })
        expect(statusRows[1]?.owner).toEqual({ id: `atlassian:${PERSONAL_PERSON_ID}`, label: "Ana Fixture" })
        expect(statusRows[0]).not.toBe(statusRows[1])
        expect(atPath(provider.state, ["resources", "work"]).value).not.toBe(atPath(provider.state, ["resources", "personal"]).value)
        expect(atPath(provider.state, ["resources", "work"]).value).not.toEqual(atPath(provider.state, ["resources", "personal"]).value)
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })

        const addDeclineSession = await host.session(methodRules([["accounts_add", "ask"]]))
        const attemptsBefore = provider.attempts.length
        const effectsBefore = provider.effects.length
        const beforeState = structuredClone(provider.state)
        let addAsk: AskRecord | undefined
        const rejecter = answerPermissions(host.opencode, addDeclineSession, "reject", {
          beforeReply(ask) {
            addAsk = ask
            expect(provider.attempts.length).toBe(attemptsBefore)
            expect(provider.effects.length).toBe(effectsBefore)
            expect(provider.state).toEqual(beforeState)
            expect(ask.action).toBe("jira.accounts_add")
            expect(ask.resources).toEqual(["default:accounts.add"])
            expect(ask.source).toEqual({ type: "tool", messageID: "msg_rpc", id: expect.any(String) })
            expect(ask.metadata).toEqual({
              input: {
                account: "default",
                alias: "fixturetemp",
                label: "Fixture Dynamic",
                ownerId: "atlassian:acc-fixture-dynamic",
                profile: "{}",
              },
            })
            expect(ask.save).toBeUndefined()
          },
        })
        let declinedAdd: RpcResult
        try {
          declinedAdd = await host.call("accounts_add", addInput, addDeclineSession)
        } finally {
          await rejecter.stop()
        }
        expectNoResponderError(rejecter)
        expect(addAsk).toBeDefined()
        expect(declinedAdd.ok, "declined accounts_add").toBe(false)
        if (!declinedAdd.ok) expect(declinedAdd.code).toBe("PERMISSION_DENIED")
        expect(rejecter.replies()).toBe(1)
        expect(rejecter.asks).toHaveLength(1)
        expect(provider.attempts.length).toBe(attemptsBefore)
        expect(provider.effects.length).toBe(effectsBefore)
        expect(provider.state).toEqual(beforeState)
        const statusAfterDecline = await host.call("status", {}, statusSession)
        expect(statusAliases(statusAfterDecline)).toEqual(["work", "personal"])
        expect(statusAfterDecline.output?.["accounts"]).toEqual(originalStatusEntries)
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })
      })

      await run("after declined add", async (host) => {
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal"])
        expect(listed.output?.["accounts"]).toEqual(originalAccounts)
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const status = await host.call("status", {}, statusSession)
        expect(statusAliases(status)).toEqual(["work", "personal"])
        expect(status.output?.["accounts"]).toEqual(originalStatusEntries)
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })
      })

      let addedAt: unknown
      let addedAccounts: unknown
      await run("add approved", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const addSession = await host.session(methodRules([["accounts_add", "ask"]]))
        const attemptsBefore = provider.attempts.length
        const effectsBefore = provider.effects.length
        const beforeState = structuredClone(provider.state)
        let addAsk: AskRecord | undefined
        const approver = answerPermissions(host.opencode, addSession, "once", {
          beforeReply(ask) {
            addAsk = ask
            expect(provider.attempts.length).toBe(attemptsBefore)
            expect(provider.state).toEqual(beforeState)
            expect(ask.action).toBe("jira.accounts_add")
            expect(ask.resources).toEqual(["default:accounts.add"])
          },
        })
        let added: RpcResult
        try {
          added = await host.call("accounts_add", addInput, addSession)
        } finally {
          await approver.stop()
        }
        expectNoResponderError(approver)
        expect(addAsk).toBeDefined()
        expect(added.ok, `accounts_add: ${added.message}`).toBe(true)
        expect(approver.replies()).toBe(1)
        expect(approver.asks).toHaveLength(1)
        if (added.ok) {
          addedAt = added.output?.["addedAt"]
          expect(typeof addedAt).toBe("string")
          expect(added.output).toEqual({
            alias: "fixturetemp",
            name: "jira-fixturetemp",
            addedAt,
            label: "Fixture Dynamic",
            ownerId: "atlassian:acc-fixture-dynamic",
            problems: [],
          })
        }
        expect(provider.attempts.length, "accounts_add makes no provider call").toBe(attemptsBefore)
        expect(provider.effects.length, "accounts_add makes no provider effect").toBe(effectsBefore)
        expect(provider.state).toEqual(beforeState)
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal", "fixturetemp"])
        addedAccounts = structuredClone(listed.output?.["accounts"])
        expect(listed.output?.["accounts"]).toEqual([
          ...(originalAccounts as Record<string, unknown>[]),
          { account: "fixturetemp", accountId: "acc-fixture-dynamic", name: "Fixture Dynamic", active: true },
        ])
        const statusAfterAdd = await host.call("status", {}, statusSession)
        expect(statusAliases(statusAfterAdd)).toEqual(["work", "personal", "fixturetemp"])
        const statusEntries = statusAfterAdd.output?.["accounts"] as Record<string, unknown>[]
        expect(statusEntries).toHaveLength(3)
        for (const original of originalStatusEntries as Record<string, unknown>[]) {
          expect(statusEntries.find((entry) => entry["alias"] === original["alias"])).toEqual(original)
        }
        const addedEntry = statusEntries.find((entry) => entry["alias"] === "fixturetemp")
        expect(addedEntry).toBeDefined()
        expect(addedEntry).not.toBe((originalStatusEntries as Record<string, unknown>[])[0])
        addedStatusEntries = structuredClone(statusAfterAdd.output?.["accounts"])
        expect(host.serverNames()).toEqual(["jira-fixturetemp", "jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({
          "jira-fixturetemp": serverConfig(),
          "jira-personal": serverConfig(),
          "jira-work": serverConfig(),
        })
      })

      await run("after add reopen", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal", "fixturetemp"])
        expect(listed.output?.["accounts"]).toEqual(addedAccounts)
        const status = await host.call("status", {}, statusSession)
        expect(statusAliases(status)).toEqual(["work", "personal", "fixturetemp"])
        expect(status.output?.["accounts"]).toEqual(addedStatusEntries)
        const statusEntries = status.output?.["accounts"] as Record<string, unknown>[]
        for (const original of originalStatusEntries as Record<string, unknown>[]) {
          expect(statusEntries.find((entry) => entry["alias"] === original["alias"])).toEqual(original)
        }
        expect(host.serverNames()).toEqual(["jira-fixturetemp", "jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({
          "jira-fixturetemp": serverConfig(),
          "jira-personal": serverConfig(),
          "jira-work": serverConfig(),
        })

        const removeDeclineSession = await host.session(methodRules([["accounts_remove", "ask"]]))
        const attemptsBefore = provider.attempts.length
        const effectsBefore = provider.effects.length
        const beforeState = structuredClone(provider.state)
        let removeAsk: AskRecord | undefined
        const rejecter = answerPermissions(host.opencode, removeDeclineSession, "reject", {
          beforeReply(ask) {
            removeAsk = ask
            expect(provider.attempts.length).toBe(attemptsBefore)
            expect(provider.effects.length).toBe(effectsBefore)
            expect(provider.state).toEqual(beforeState)
            expect(ask.action).toBe("jira.accounts_remove")
            expect(ask.resources).toEqual(["default:accounts.remove"])
            expect(ask.source).toEqual({ type: "tool", messageID: "msg_rpc", id: expect.any(String) })
            expect(ask.metadata).toEqual({ input: { account: "default", alias: "fixturetemp" } })
            expect(ask.save).toBeUndefined()
          },
        })
        let declined: RpcResult
        try {
          declined = await host.call("accounts_remove", removeInput, removeDeclineSession)
        } finally {
          await rejecter.stop()
        }
        expectNoResponderError(rejecter)
        expect(removeAsk).toBeDefined()
        expect(declined.ok, "declined accounts_remove").toBe(false)
        if (!declined.ok) expect(declined.code).toBe("PERMISSION_DENIED")
        expect(rejecter.replies()).toBe(1)
        expect(rejecter.asks).toHaveLength(1)
        expect(provider.attempts.length).toBe(attemptsBefore)
        expect(provider.effects.length).toBe(effectsBefore)
        expect(provider.state).toEqual(beforeState)
        const statusAfterDecline = await host.call("status", {}, statusSession)
        expect(statusAliases(statusAfterDecline)).toEqual(["work", "personal", "fixturetemp"])
        expect(statusAfterDecline.output?.["accounts"]).toEqual(addedStatusEntries)
        const listedAfterDecline = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listedAfterDecline)).toEqual(["work", "personal", "fixturetemp"])
        expect(listedAfterDecline.output?.["accounts"]).toEqual(addedAccounts)
        expect(host.serverNames()).toEqual(["jira-fixturetemp", "jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({
          "jira-fixturetemp": serverConfig(),
          "jira-personal": serverConfig(),
          "jira-work": serverConfig(),
        })
      })

      await run("after declined remove reopen", async (host) => {
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal", "fixturetemp"])
        expect(listed.output?.["accounts"]).toEqual(addedAccounts)
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const status = await host.call("status", {}, statusSession)
        expect(statusAliases(status)).toEqual(["work", "personal", "fixturetemp"])
        expect(status.output?.["accounts"]).toEqual(addedStatusEntries)
        expect(host.serverNames()).toEqual(["jira-fixturetemp", "jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({
          "jira-fixturetemp": serverConfig(),
          "jira-personal": serverConfig(),
          "jira-work": serverConfig(),
        })
      })

      await run("remove approved", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const removeSession = await host.session(methodRules([["accounts_remove", "ask"]]))
        const attemptsBefore = provider.attempts.length
        const effectsBefore = provider.effects.length
        const beforeState = structuredClone(provider.state)
        let removeAsk: AskRecord | undefined
        const approver = answerPermissions(host.opencode, removeSession, "once", {
          beforeReply(ask) {
            removeAsk = ask
            expect(provider.attempts.length).toBe(attemptsBefore)
            expect(provider.effects.length).toBe(effectsBefore)
            expect(provider.state).toEqual(beforeState)
            expect(ask.action).toBe("jira.accounts_remove")
            expect(ask.resources).toEqual(["default:accounts.remove"])
            expect(ask.source).toEqual({ type: "tool", messageID: "msg_rpc", id: expect.any(String) })
            expect(ask.metadata).toEqual({ input: { account: "default", alias: "fixturetemp" } })
            expect(ask.save).toBeUndefined()
          },
        })
        let removed: RpcResult
        try {
          removed = await host.call("accounts_remove", removeInput, removeSession)
        } finally {
          await approver.stop()
        }
        expectNoResponderError(approver)
        expect(removeAsk).toBeDefined()
        expect(removed.ok, `accounts_remove: ${removed.message}`).toBe(true)
        expect(approver.replies()).toBe(1)
        expect(approver.asks).toHaveLength(1)
        if (removed.ok) expect(removed.output).toEqual({ alias: "fixturetemp", name: "jira-fixturetemp", removed: true, problems: [] })
        expect(provider.attempts.length, "accounts_remove makes no provider call").toBe(attemptsBefore)
        expect(provider.effects.length, "accounts_remove makes no provider effect").toBe(effectsBefore)
        expect(provider.state).toEqual(beforeState)
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal"])
        expect(listed.output?.["accounts"]).toEqual(originalAccounts)
        const statusAfter = await host.call("status", {}, statusSession)
        expect(statusAliases(statusAfter)).toEqual(["work", "personal"])
        expect(statusAfter.output?.["accounts"]).toEqual(originalStatusEntries)
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })
      })

      await run("after remove reopen", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal"])
        expect(listed.output?.["accounts"]).toEqual(originalAccounts)
        const status = await host.call("status", {}, statusSession)
        expect(statusAliases(status)).toEqual(["work", "personal"])
        expect(status.output?.["accounts"]).toEqual(originalStatusEntries)
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })
        const attemptsBefore = provider.attempts.length
        const effectsBefore = provider.effects.length
        const beforeState = structuredClone(provider.state)
        const staticSession = await host.session(methodRules([["accounts_remove", "allow"]]))
        const staticRemove = await host.call("accounts_remove", { alias: "work" }, staticSession)
        expect(staticRemove.ok, "static accounts_remove refused").toBe(false)
        if (!staticRemove.ok) expect(staticRemove.code).toBe("INPUT_INVALID")
        expect(provider.attempts.length, "refused static remove makes no provider call").toBe(attemptsBefore)
        expect(provider.effects.length).toBe(effectsBefore)
        expect(provider.state).toEqual(beforeState)
        const missingSession = await host.session(methodRules([["accounts_remove", "allow"]]))
        const missingRemove = await host.call("accounts_remove", { alias: "fixturetemp" }, missingSession)
        expect(missingRemove.ok, "unknown dynamic accounts_remove refused").toBe(false)
        if (!missingRemove.ok) expect(["ACCOUNT_UNKNOWN", "INPUT_INVALID"]).toContain(missingRemove.code)
        expect(provider.attempts.length, "refused unknown remove makes no provider call").toBe(attemptsBefore)
        expect(provider.effects.length).toBe(effectsBefore)
        expect(provider.state).toEqual(beforeState)
        const statusAfterRefusals = await host.call("status", {}, statusSession)
        expect(statusAliases(statusAfterRefusals)).toEqual(["work", "personal"])
        expect(statusAfterRefusals.output?.["accounts"]).toEqual(originalStatusEntries)
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })
      })

      await run("after refused remove reopen", async (host) => {
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal"])
        expect(listed.output?.["accounts"]).toEqual(originalAccounts)
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const status = await host.call("status", {}, statusSession)
        expect(statusAliases(status)).toEqual(["work", "personal"])
        expect(status.output?.["accounts"]).toEqual(originalStatusEntries)
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })
      })
    } finally {
      restore()
      await rm(directory, { recursive: true, force: true })
    }
  })

  test("pages jira.activity across restarts with exact cursors, ordered raw requests, owner and alias routing and failed calls", { timeout: 240_000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), "jira-fixture-events-"))
    const restore = isolateDirectory(directory)
    const provider = createJiraFixtureProvider()
    let firstHost: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    let secondHost: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    let thirdHost: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    let fourthHost: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    const INVOLVES = "(assignee = currentUser() OR reporter = currentUser() OR watcher = currentUser())"
    const FIELDS = ["summary", "updated", "assignee", "reporter", "status", "issuetype", "priority"]
    const PLUGIN = "@we-the-rebel-alliance/jira-plugin"
    const ORDER_SINCE_MS = Date.parse(ORDER_SINCE)
    const FILTERED_SINCE = "2026-11-25T10:00:00.000Z"
    const OPS_42_UPDATED = Date.parse("2026-11-25T09:00:00.000+0000")
    const now1 = Date.parse("2026-12-01T12:00:00.000Z")
    const now2 = Date.parse("2026-12-01T12:10:00.000Z")
    const nowFresh = Date.parse("2026-12-01T12:15:00.000Z")
    const nowFiltered = Date.parse("2026-12-01T12:20:00.000Z")
    const nowTerminal = Date.parse("2026-12-01T12:30:00.000Z")
    const nowFilteredAgain = Date.parse("2026-12-01T12:35:00.000Z")
    const nowFailed = Date.parse("2026-12-01T12:41:00.000Z")
    const nowFourth = Date.parse("2026-12-01T12:50:00.000Z")
    const nowPersonal = Date.parse("2026-12-01T12:55:00.000Z")
    const workBinding: CursorBinding = {
      plugin: "jira",
      source: "jira",
      account: "work",
      scope: { accountId: WORK_PERSON_ID, site: SITE_WORK },
    }
    const personalBinding: CursorBinding = {
      plugin: "jira",
      source: "jira",
      account: "personal",
      scope: { accountId: PERSONAL_PERSON_ID, site: SITE_PERSONAL },
    }
    const jqlMinutes = (now: number, from: number) => Math.max(1, Math.ceil((now - from) / 60_000)) + 2
    const eventAttempts = (account: Alias, site: string, now: number, from: number) => {
      const server = serverFor(account)
      const minutes = jqlMinutes(now, from)
      return [
        { tool: "atlassianUserInfo", server, account, arguments: {}, ok: true },
        { tool: "getAccessibleAtlassianResources", server, account, arguments: {}, ok: true },
        {
          tool: "searchJiraIssuesUsingJql",
          server,
          account,
          arguments: {
            cloudId: site,
            jql: `${INVOLVES} AND updated >= "-${minutes}m" ORDER BY updated ASC, key ASC`,
            maxResults: 100,
            fields: FIELDS,
            view: "evidence",
          },
          ok: true,
        },
      ]
    }
    const PAGE_KEYS = ["account", "asOf", "cursor", "events", "more", "owner", "plugin", "source", "trust"]
    const callAt = async <T>(now: number, action: () => Promise<T>): Promise<T> => {
      const spy = vi.spyOn(Date, "now").mockReturnValue(now)
      try {
        return await action()
      } finally {
        spy.mockRestore()
      }
    }
    try {
      firstHost = await startFixtureHost({ provider, directory, activation: "activate the fixture cursor host" })
      const readSession = await firstHost.session(methodRules([["events_list", "allow"], ["status", "allow"], ["probe", "allow"]]))
      const first = await callAt(now1, () =>
        firstHost!.call("events_list", { account: "work", source: "jira", since: ORDER_SINCE, limit: 1 }, readSession),
      )
      expect(first.ok, `first page: ${first.message}`).toBe(true)
      if (!first.ok) return
      const firstEvents = first.output?.["events"] as { readonly external_id: string; readonly ids?: { readonly issueKey?: string }; readonly title?: string }[]
      expect(firstEvents).toHaveLength(1)
      expect(firstEvents[0]?.ids?.issueKey).toBe("OPS-42")
      expect(firstEvents[0]?.external_id).toBe(`${SITE_WORK}/1042@2026-11-25T09:00:00.000Z`)
      const firstCursor = encodeBoundCursor(workBinding, {
        f: ORDER_SINCE_MS,
        p: { [SITE_WORK]: [OPS_42_UPDATED, "1042"] },
      })
      expect(Object.keys(first.output ?? {}).sort()).toEqual(PAGE_KEYS)
      expect(first.output).toEqual({
        source: "jira",
        account: "work",
        owner: { id: `atlassian:${WORK_PERSON_ID}`, label: "Ana Fixture" },
        events: firstEvents,
        cursor: firstCursor,
        more: true,
        trust: "untrusted",
        plugin: PLUGIN,
        asOf: new Date(now1).toISOString(),
      })
      expect(decodeBoundCursor(workBinding, String(first.output?.["cursor"]))).toEqual({
        ok: true,
        state: { f: ORDER_SINCE_MS, p: { [SITE_WORK]: [OPS_42_UPDATED, "1042"] } },
      })
      expect(provider.attempts, "first page ordered raw requests").toEqual(eventAttempts("work", SITE_WORK, now1, ORDER_SINCE_MS))
      expect(provider.effects, "events read makes no provider effect").toEqual([])
      const firstIds = firstEvents.map((event) => event.external_id)
      await firstHost.close()
      firstHost = undefined

      secondHost = await startFixtureHost({ provider, directory, activation: "activate the fixture cursor host again" })
      const statusSession = await secondHost.session(methodRules([["status", "allow"], ["events_list", "allow"], ["probe", "allow"]]))
      const probed = await secondHost.call("probe", { account: "work" }, statusSession)
      expect(probed.ok, `probe after restart: ${probed.message}`).toBe(true)
      expect(probed.output?.["owner"]).toEqual({ id: `atlassian:${WORK_PERSON_ID}`, label: "Ana Fixture" })
      const status = await secondHost.call("status", {}, statusSession)
      expect(status.ok).toBe(true)
      const statusAccounts = status.output?.["accounts"] as { readonly alias: string; readonly owner?: { readonly id: string } }[]
      expect(statusAccounts.find((account) => account.alias === "work")?.owner?.id).toBe(`atlassian:${WORK_PERSON_ID}`)
      const attemptsBeforeSecond = provider.attempts.length
      const second = await callAt(now2, () =>
        secondHost!.call("events_list", { account: "work", source: "jira", cursor: firstCursor }, statusSession),
      )
      expect(second.ok, `second page: ${second.message}`).toBe(true)
      if (!second.ok) return
      const secondEvents = second.output?.["events"] as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]
      expect(secondEvents).toHaveLength(1)
      expect(secondEvents[0]?.ids?.issueKey).toBe("OPS-43")
      expect(secondEvents[0]?.external_id).toBe(`${SITE_WORK}/1043@2026-11-25T10:30:00.000Z`)
      const terminalCursor = encodeBoundCursor(workBinding, {
        f: ORDER_SINCE_MS,
        p: { [SITE_WORK]: [now2 - 5 * 60_000, ""] },
      })
      expect(second.output).toEqual({
        source: "jira",
        account: "work",
        owner: { id: `atlassian:${WORK_PERSON_ID}`, label: "Ana Fixture" },
        events: secondEvents,
        cursor: terminalCursor,
        more: false,
        trust: "untrusted",
        plugin: PLUGIN,
        asOf: new Date(now2).toISOString(),
      })
      expect(provider.attempts.slice(attemptsBeforeSecond), "second page ordered raw requests").toEqual(
        eventAttempts("work", SITE_WORK, now2, OPS_42_UPDATED),
      )
      const secondIds = secondEvents.map((event) => event.external_id)
      expect(secondIds[0]).not.toBe(firstIds[0])
      expect(new Set([...firstIds, ...secondIds]).size).toBe(2)

      const attemptsBeforeFresh = provider.attempts.length
      const fresh = await callAt(nowFresh, () =>
        secondHost!.call("events_list", { account: "work", source: "jira", since: ORDER_SINCE, limit: 100 }, statusSession),
      )
      expect(fresh.ok, `fresh page: ${fresh.message}`).toBe(true)
      if (!fresh.ok) return
      const allEvents = (fresh.output?.["events"] ?? []) as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]
      const allIds = allEvents.map((event) => event.external_id)
      expect(allEvents).toHaveLength(2)
      expect(allEvents.map((event) => event.ids?.issueKey)).toEqual(["OPS-42", "OPS-43"])
      expect(allEvents).toEqual([...firstEvents, ...secondEvents])
      expect(new Set(allIds)).toEqual(new Set([...firstIds, ...secondIds]))
      expect(fresh.output).toEqual({
        source: "jira",
        account: "work",
        owner: { id: `atlassian:${WORK_PERSON_ID}`, label: "Ana Fixture" },
        events: allEvents,
        cursor: encodeBoundCursor(workBinding, { f: ORDER_SINCE_MS, p: { [SITE_WORK]: [nowFresh - 5 * 60_000, ""] } }),
        more: false,
        trust: "untrusted",
        plugin: PLUGIN,
        asOf: new Date(nowFresh).toISOString(),
      })
      expect(provider.attempts.slice(attemptsBeforeFresh), "fresh page ordered raw requests").toEqual(
        eventAttempts("work", SITE_WORK, nowFresh, ORDER_SINCE_MS),
      )

      const attemptsBeforeFiltered = provider.attempts.length
      const filtered = await callAt(nowFiltered, () =>
        secondHost!.call("events_list", { account: "work", source: "jira", since: FILTERED_SINCE, limit: 100 }, statusSession),
      )
      expect(filtered.ok, `filtered page: ${filtered.message}`).toBe(true)
      if (!filtered.ok) return
      const filteredEvents = filtered.output?.["events"] as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]
      expect(filteredEvents).toHaveLength(1)
      expect(filteredEvents[0]?.external_id).toBe(secondIds[0])
      expect(filteredEvents).toEqual([secondEvents[0]])
      expect(filtered.output).toEqual({
        source: "jira",
        account: "work",
        owner: { id: `atlassian:${WORK_PERSON_ID}`, label: "Ana Fixture" },
        events: filteredEvents,
        cursor: encodeBoundCursor(workBinding, {
          f: Date.parse(FILTERED_SINCE),
          p: { [SITE_WORK]: [nowFiltered - 5 * 60_000, ""] },
        }),
        more: false,
        trust: "untrusted",
        plugin: PLUGIN,
        asOf: new Date(nowFiltered).toISOString(),
      })
      expect(provider.attempts.slice(attemptsBeforeFiltered), "filtered page ordered raw requests").toEqual(
        eventAttempts("work", SITE_WORK, nowFiltered, Date.parse(FILTERED_SINCE)),
      )
      expect(provider.effects, "all events reads make no effect").toEqual([])
      await secondHost.close()
      secondHost = undefined

      thirdHost = await startFixtureHost({ provider, directory, activation: "activate the fixture cursor host a third time" })
      const terminalSession = await thirdHost.session(methodRules([["events_list", "allow"], ["status", "allow"], ["probe", "allow"]]))
      const attemptsBeforeTerminal = provider.attempts.length
      const terminal = await callAt(nowTerminal, () =>
        thirdHost!.call("events_list", { account: "work", source: "jira", cursor: terminalCursor }, terminalSession),
      )
      expect(terminal.ok, `terminal page: ${terminal.message}`).toBe(true)
      if (!terminal.ok) return
      const terminalCursorExact = encodeBoundCursor(workBinding, {
        f: ORDER_SINCE_MS,
        p: { [SITE_WORK]: [nowTerminal - 5 * 60_000, ""] },
      })
      expect(terminal.output).toEqual({
        source: "jira",
        account: "work",
        owner: { id: `atlassian:${WORK_PERSON_ID}`, label: "Ana Fixture" },
        events: [],
        cursor: terminalCursorExact,
        more: false,
        trust: "untrusted",
        plugin: PLUGIN,
        asOf: new Date(nowTerminal).toISOString(),
      })
      expect(Object.keys(terminal.output ?? {}).sort()).toEqual(PAGE_KEYS)
      expect(provider.attempts.slice(attemptsBeforeTerminal), "terminal page ordered raw requests").toEqual(
        eventAttempts("work", SITE_WORK, nowTerminal, now2 - 5 * 60_000),
      )

      const attemptsBeforeFilteredAgain = provider.attempts.length
      const filteredAgain = await callAt(nowFilteredAgain, () =>
        thirdHost!.call("events_list", { account: "work", source: "jira", since: FILTERED_SINCE, limit: 100 }, terminalSession),
      )
      expect(filteredAgain.ok, `filtered again: ${filteredAgain.message}`).toBe(true)
      if (filteredAgain.ok) {
        expect(filteredAgain.output?.["events"]).toEqual([secondEvents[0]])
        expect(filteredAgain.output?.["cursor"]).toBe(
          encodeBoundCursor(workBinding, {
            f: Date.parse(FILTERED_SINCE),
            p: { [SITE_WORK]: [nowFilteredAgain - 5 * 60_000, ""] },
          }),
        )
      }
      expect(provider.attempts.slice(attemptsBeforeFilteredAgain), "filtered again ordered raw requests").toEqual(
        eventAttempts("work", SITE_WORK, nowFilteredAgain, Date.parse(FILTERED_SINCE)),
      )
      expect(provider.effects).toEqual([])

      const stateBeforeFailures = structuredClone(provider.state)
      const attemptsBeforeWrongAlias = provider.attempts.length
      const wrongAlias = await callAt(nowFailed, () =>
        thirdHost!.call("events_list", { account: "personal", source: "jira", cursor: terminalCursorExact }, terminalSession),
      )
      expect(wrongAlias.ok, "work cursor under personal").toBe(false)
      if (!wrongAlias.ok) expect(wrongAlias.code).toBe("CURSOR_INVALID")
      expect(provider.attempts.slice(attemptsBeforeWrongAlias), "wrong alias ordered raw requests").toEqual([
        { tool: "atlassianUserInfo", server: "jira-personal", account: "personal", arguments: {}, ok: true },
      ])
      expect(provider.state, "wrong alias leaves state unchanged").toEqual(stateBeforeFailures)
      expect(provider.effects, "wrong alias makes no effect").toEqual([])

      const tamperedCursor = `${terminalCursorExact.slice(0, -1)}${terminalCursorExact.endsWith("A") ? "B" : "A"}`
      const attemptsBeforeTampered = provider.attempts.length
      const tampered = await callAt(nowFailed, () =>
        thirdHost!.call("events_list", { account: "work", source: "jira", cursor: tamperedCursor }, terminalSession),
      )
      expect(tampered.ok, "tampered cursor refused").toBe(false)
      if (!tampered.ok) expect(tampered.code).toBe("CURSOR_INVALID")
      expect(provider.attempts.slice(attemptsBeforeTampered), "tampered cursor ordered raw requests").toEqual([
        { tool: "atlassianUserInfo", server: "jira-work", account: "work", arguments: {}, ok: true },
      ])
      expect(provider.state, "tampered cursor leaves state unchanged").toEqual(stateBeforeFailures)

      const attemptsBeforeWrongSource = provider.attempts.length
      const wrongSource = await callAt(nowFailed, () =>
        thirdHost!.call("events_list", { account: "work", source: "issues", cursor: terminalCursorExact }, terminalSession),
      )
      expect(wrongSource.ok, "wrong source refused").toBe(false)
      if (!wrongSource.ok) expect(wrongSource.code).toBe("SOURCE_UNKNOWN")
      expect(provider.attempts.slice(attemptsBeforeWrongSource), "wrong source makes no provider request").toEqual([])
      expect(provider.state, "wrong source leaves state unchanged").toEqual(stateBeforeFailures)

      const accounts = atPath(provider.state, ["accounts", "work"]) as { value: Record<string, unknown> }
      const originalPerson = structuredClone(accounts.value["person"])
      accounts.value["person"] = { accountId: "acc-fixture-work-other", displayName: "Ana Fixture" }
      const swappedState = structuredClone(provider.state)
      const attemptsBeforeWrongOwner = provider.attempts.length
      const wrongOwner = await callAt(nowFailed, () =>
        thirdHost!.call("events_list", { account: "work", source: "jira", cursor: terminalCursorExact }, terminalSession),
      )
      expect(wrongOwner.ok, "cursor after owner swap").toBe(false)
      if (!wrongOwner.ok) expect(wrongOwner.code).toBe("CURSOR_INVALID")
      expect(provider.attempts.slice(attemptsBeforeWrongOwner), "wrong owner ordered raw requests").toEqual([
        { tool: "atlassianUserInfo", server: "jira-work", account: "work", arguments: {}, ok: true },
      ])
      expect(provider.state, "wrong owner leaves swapped state unchanged").toEqual(swappedState)
      accounts.value["person"] = originalPerson
      expect(provider.state, "restored owner state").toEqual(stateBeforeFailures)
      expect(provider.effects, "failed calls make no effect").toEqual([])

      const attemptsBeforePersonal = provider.attempts.length
      const personalRead = await callAt(nowPersonal, () =>
        thirdHost!.call("events_list", { account: "personal", source: "jira", since: ORDER_SINCE, limit: 100 }, terminalSession),
      )
      expect(personalRead.ok, `personal page: ${personalRead.message}`).toBe(true)
      if (personalRead.ok) {
        const personalEvents = (personalRead.output?.["events"] ?? []) as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]
        expect(Object.keys(personalRead.output ?? {}).sort()).toEqual(PAGE_KEYS)
        expect(personalRead.output?.["account"]).toBe("personal")
        expect(personalRead.output?.["owner"]).toEqual({ id: `atlassian:${PERSONAL_PERSON_ID}`, label: "Ana Fixture" })
        expect(personalEvents.map((event) => event.ids?.issueKey)).toEqual(["OPS-42", "OPS-43"])
        expect(personalEvents.map((event) => event.external_id)).toEqual([
          `${SITE_PERSONAL}/1042@2026-11-25T09:00:00.000Z`,
          `${SITE_PERSONAL}/1043@2026-11-25T10:30:00.000Z`,
        ])
        expect(personalRead.output?.["events"]).not.toEqual(firstEvents)
        expect(personalRead.output?.["cursor"]).toBe(
          encodeBoundCursor(personalBinding, {
            f: ORDER_SINCE_MS,
            p: { [SITE_PERSONAL]: [nowPersonal - 5 * 60_000, ""] },
          }),
        )
        expect(personalRead.output?.["more"]).toBe(false)
        expect(personalRead.output?.["trust"]).toBe("untrusted")
        expect(personalRead.output?.["plugin"]).toBe(PLUGIN)
        expect(personalRead.output?.["asOf"]).toBe(new Date(nowPersonal).toISOString())
      }
      expect(provider.attempts.slice(attemptsBeforePersonal), "personal page ordered raw requests").toEqual(
        eventAttempts("personal", SITE_PERSONAL, nowPersonal, ORDER_SINCE_MS),
      )
      expect(provider.state, "personal read leaves state unchanged").toEqual(stateBeforeFailures)
      await thirdHost.close()
      thirdHost = undefined

      fourthHost = await startFixtureHost({ provider, directory, activation: "activate the fixture cursor host a fourth time" })
      const fourthSession = await fourthHost.session(methodRules([["events_list", "allow"], ["status", "allow"], ["probe", "allow"]]))
      const attemptsBeforeFourth = provider.attempts.length
      const fourth = await callAt(nowFourth, () =>
        fourthHost!.call("events_list", { account: "work", source: "jira", cursor: terminalCursorExact }, fourthSession),
      )
      expect(fourth.ok, `fourth page: ${fourth.message}`).toBe(true)
      if (fourth.ok) {
        expect(Object.keys(fourth.output ?? {}).sort()).toEqual(PAGE_KEYS)
        expect(fourth.output).toEqual({
          source: "jira",
          account: "work",
          owner: { id: `atlassian:${WORK_PERSON_ID}`, label: "Ana Fixture" },
          events: [],
          cursor: encodeBoundCursor(workBinding, {
            f: ORDER_SINCE_MS,
            p: { [SITE_WORK]: [nowFourth - 5 * 60_000, ""] },
          }),
          more: false,
          trust: "untrusted",
          plugin: PLUGIN,
          asOf: new Date(nowFourth).toISOString(),
        })
      }
      expect(provider.attempts.slice(attemptsBeforeFourth), "fourth page ordered raw requests").toEqual(
        eventAttempts("work", SITE_WORK, nowFourth, nowTerminal - 5 * 60_000),
      )
      expect(provider.effects, "all events reads make no effect").toEqual([])
      expect(provider.state, "all events reads leave state unchanged").toEqual(stateBeforeFailures)
    } finally {
      await firstHost?.close()
      await secondHost?.close()
      await thirdHost?.close()
      await fourthHost?.close()
      restore()
      await rm(directory, { recursive: true, force: true })
    }
  })
})
