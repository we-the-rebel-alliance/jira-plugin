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
import { createHostRegistration } from "@we-the-rebel-alliance/plugin-contract/register"
import { setTimeout as sleep } from "node:timers/promises"
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
import { serverConfig } from "../../src/provider/atlassian.ts"
import {
  JIRA_ACTION_INPUTS,
  JIRA_FIXTURE_SITES,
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
const WORK_PERSON_ID = "acc-fixture-work-ana"
const ORDER_SINCE = "2026-11-24T00:00:00.000Z"
const EXPECTED_COST = "Changing Jira is free; Atlassian's own rate limits apply."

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

const methodRules = (entries: readonly (readonly [string, "allow" | "ask" | "deny"])[]): PermissionRule[] => [
  { action: "*", resource: "*", effect: "deny" },
  ...entries.map(([method, effect]) => ({ action: `jira.${method}`, resource: "*", effect }) as PermissionRule),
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

const expectedPreviewInputs: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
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

const expectedChangeSummaries: Readonly<Record<string, string>> = {
  "jira.comment": `Comment on OPS-42 on Jira site ${SITE_WORK}.`,
  "jira.issue-create": `Create in OPS: "Fixture action created issue" on Jira site ${SITE_WORK}.`,
  "jira.issue-update": `Edit OPS-42 on Jira site ${SITE_WORK}.`,
  "jira.issue-transition": `Move OPS-42 to Start Progress on Jira site ${SITE_WORK}.`,
  "jira.worklog-add": `Log time on OPS-42 (2h 30m) on Jira site ${SITE_WORK}.`,
  "jira.issue-link": `Link OPS-42 and OPS-43 (Relates) on Jira site ${SITE_WORK}.`,
  "jira.issue-watch": `Watch OPS-42 on Jira site ${SITE_WORK}.`,
  "jira.issue-delete": `Delete OPS-42 ("Queue migration notes") on Jira site ${SITE_WORK}.`,
  "jira.comment-update": `Update comment 9000 on OPS-42 on Jira site ${SITE_WORK}.`,
  "jira.issue-assign": `Assign OPS-42 on Jira site ${SITE_WORK}.`,
  "jira.sprint-update": `Sprint update on sprint 101 on Jira site ${SITE_WORK}.`,
  "jira.version-create": `Create version "1.2.0" in OPS on Jira site ${SITE_WORK}.`,
}

function expectedPreviewAnswer(action: (typeof manifest.actions)[number], planId: string, tool: string) {
  const reaches = expectedReaches(action)
  return {
    planId,
    method: action.commit,
    output: {
      account: "work",
      action: action.id,
      site: SITE_WORK,
      binding: { accountId: WORK_PERSON_ID, profileSite: SITE_WORK },
      call: { tool, input: EXPECTED_JIRA_FIXTURE.actionVendorPayloads[action.commit] },
      input: expectedPreviewInputs[action.id],
      reaches,
      trust: "untrusted",
    },
    changes: [expectedChangeSummaries[action.id], `${reaches.charAt(0).toUpperCase()}${reaches.slice(1)}.`],
    cost: EXPECTED_COST,
    trust: "untrusted",
  }
}

function expectedCommitAnswer(action: (typeof manifest.actions)[number], tool: string) {
  return {
    output: {
      action: action.id,
      tool,
      result: EXPECTED_WORK_RESPONSES[action.commit],
      trust: "untrusted",
    },
    trust: "untrusted",
  }
}

function expectedPreviewAttempts(action: (typeof manifest.actions)[number]) {
  const base = [
    { tool: "atlassianUserInfo", server: "jira-work", account: "work", arguments: {}, ok: true },
    { tool: "getAccessibleAtlassianResources", server: "jira-work", account: "work", arguments: {}, ok: true },
  ]
  if (action.id === "jira.issue-delete") {
    base.push({ tool: "getJiraIssue", server: "jira-work", account: "work", arguments: { cloudId: SITE_WORK, issueIdOrKey: "OPS-42" }, ok: true })
  }
  return base
}

function expectedCommitAttempts(action: (typeof manifest.actions)[number], tool: string) {
  return [
    ...expectedPreviewAttempts(action).filter((attempt) => attempt.tool !== "getJiraIssue"),
    {
      tool,
      server: "jira-work",
      account: "work",
      arguments: EXPECTED_JIRA_FIXTURE.actionVendorPayloads[action.commit],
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
    ...(await options.provider.ctx.tool.list()).map((tool) => ({
      id: tool.id,
      execute: (input: unknown) => tool.execute(input),
    })),
    ...dynamicTools(options.provider),
  ]
  let permissionAssert: ((input: { sessionID: string; action: string; resources: string[]; metadata?: Record<string, unknown> }) => Promise<unknown>) | undefined
  const plugin: Plugin.Plugin = {
    id: loaded.default.id,
    async setup(ctx) {
      permissionAssert = (input) => ctx.permission.assert(input as never)
      const tool = new Proxy(ctx.tool, {
        get(target, property) {
          if (property === "list") return async () => [...(await target.list()), ...providerTools]
          const value = Reflect.get(target, property)
          return typeof value === "function" ? value.bind(target) : value
        },
      })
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
      const wrapped = new Proxy(ctx, {
        get(target, property) {
          if (property === "options") return { access: options.access ?? "all", accounts }
          if (property === "tool") return tool
          if (property === "mcp") return mcp
          return Reflect.get(target, property)
        },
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
    return {
      opencode,
      call,
      events,
      async session(rules) {
        const created = await opencode.sessions.create({ location: { directory: options.directory }, agent: "build", permissions: rules })
        return created.id
      },
      async rawMutation(sessionID, server, tool, args) {
        if (permissionAssert === undefined) throw new Error("the host has no permission assertion door")
        try {
          await permissionAssert({
            sessionID,
            action: toolAction(server, tool),
            resources: ["*"],
            metadata: { input: structuredClone(args) },
          })
        } catch (cause) {
          const error = cause as { readonly data?: { readonly code?: string }; readonly code?: string; readonly message?: string; readonly _tag?: string }
          const message = error.message ?? String(cause)
          const code = error.data?.code ?? error.code ?? (/Permission\.(?:Blocked|Declined|Corrected)Error|denied|declined|read-only|refuses/i.test(`${error._tag ?? ""} ${message}`) ? "PERMISSION_DENIED" : "UNAVAILABLE")
          return { ok: false, code, message }
        }
        const executor = providerTools.find((entry) => entry.id === toolAction(server, tool))
        if (executor === undefined) return { ok: false, code: "UNAVAILABLE", message: `no tool executor for ${tool}` }
        try {
          const result = (await executor.execute(args)) as { readonly output?: unknown }
          return { ok: true, output: { value: result.output } }
        } catch (cause) {
          return { ok: false, code: "UNAVAILABLE", message: cause instanceof Error ? cause.message : String(cause) }
        }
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
  test("drives all thirteen action pairs with full answers, exact asks, chronology and applied-loss attempts", { timeout: 180_000 }, async () => {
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
        const input = JIRA_ACTION_INPUTS[action.id] as Record<string, unknown>
        if (action.id === "jira.revoke") {
          resetProvider(provider)
          const beforeState = structuredClone(provider.state)
          for (const alias of ["work", "personal"]) {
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

        resetProvider(provider)
        const beforePreview = structuredClone(provider.state)
        const tool = toolOfCommit(action.commit)
        const previewSession = await host.session(methodRules([[action.preview, "allow"]]))
        const preview = await host.call(action.preview, { account: "work", ...input }, previewSession)
        expect(preview.ok, `${action.id} preview: ${preview.message}`).toBe(true)
        if (!preview.ok) continue
        const planId = String(preview.output?.["planId"])
        expect(planId).not.toBe("undefined")
        expect(preview.output).toEqual(expectedPreviewAnswer(action, planId, tool))
        expect(provider.state, `${action.id} preview wrote state`).toEqual(beforePreview)
        expect(provider.effects, `${action.id} preview effect`).toEqual([])
        expect(provider.attempts, `${action.id} preview attempts`).toEqual(expectedPreviewAttempts(action))

        const rejectSession = await host.session(methodRules([[action.commit, "ask"]]))
        const eventMarkDecline = host.events.length
        const attemptsBeforeDecline = provider.attempts.length
        const expectedAskResources = resourcesFor(action.commit, "work")
        let askBeforeDispatchSeen = false
        const rejecter = answerPermissions(host.opencode, rejectSession, "reject", {
          beforeReply(ask) {
            askBeforeDispatchSeen = true
            expect(provider.attempts.length, `${action.id} declined ask before provider dispatch`).toBe(attemptsBeforeDecline)
            expect(provider.state, `${action.id} declined ask before state change`).toEqual(beforePreview)
            expect(ask.action, `${action.id} declined ask action`).toBe(`jira.${action.commit}`)
            expect(ask.resources, `${action.id} declined ask resources`).toEqual(expectedAskResources)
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
        expect(askBeforeDispatchSeen, `${action.id} declined ask observed`).toBe(true)
        expect(declined.ok, `${action.id} declined ask`).toBe(false)
        if (!declined.ok) expect(declined.code, `${action.id} declined ask code`).toBe("PERMISSION_DENIED")
        expect(rejecter.replies(), `${action.id} declined reply count`).toBe(1)
        expect(rejecter.asks).toHaveLength(1)
        expect(rejecter.asks[0]).toMatchObject({ action: `jira.${action.commit}`, resources: expectedAskResources })
        expect(provider.attempts.length, `${action.id} decline attempted provider`).toBe(attemptsBeforeDecline)
        expect(provider.effects, `${action.id} decline effects`).toEqual([])
        expect(provider.state, `${action.id} decline changed state`).toEqual(beforePreview)
        expect(host.events.slice(eventMarkDecline).filter((event) => event.type === "rpc.jira.changed"), `${action.id} decline changed event`).toEqual([])

        const beforeApproval = structuredClone(provider.state)
        const attemptsBeforeApproval = provider.attempts.length
        const effectsBeforeApproval = provider.effects.length
        const eventMarkApproval = host.events.length
        const approveSession = await host.session(methodRules([[action.commit, "ask"]]))
        let approvalAskBeforeDispatch = false
        const approver = answerPermissions(host.opencode, approveSession, "once", {
          beforeReply(ask) {
            approvalAskBeforeDispatch = true
            expect(provider.attempts.length, `${action.id} approved ask before provider dispatch`).toBe(attemptsBeforeApproval)
            expect(provider.state, `${action.id} approved ask before state change`).toEqual(beforeApproval)
            expect(ask.action, `${action.id} approved ask action`).toBe(`jira.${action.commit}`)
            expect(ask.resources, `${action.id} approved ask resources`).toEqual(expectedAskResources)
            expect(ask.metadata, `${action.id} approved ask metadata`).toEqual(rejecter.asks[0]?.metadata)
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
        expect(approvalAskBeforeDispatch, `${action.id} approved ask observed`).toBe(true)
        expect(committed.ok, `${action.id} approved commit: ${committed.message}`).toBe(true)
        expect(approver.replies(), `${action.id} approved reply count`).toBe(1)
        expect(approver.asks).toHaveLength(1)
        expect(approver.asks[0]).toMatchObject({ action: `jira.${action.commit}`, resources: expectedAskResources })
        expect(committed.output, `${action.id} full commit answer`).toEqual(expectedCommitAnswer(action, tool))
        expect(provider.attempts.slice(attemptsBeforeApproval), `${action.id} commit attempts`).toEqual(expectedCommitAttempts(action, tool))
        const newEffects = provider.effects.slice(effectsBeforeApproval).map((entry) => entry.effect)
        const expectedEffect = EXPECTED_JIRA_FIXTURE.expectedEffects[action.commit]
        expect(effectProblems(newEffects, beforeApproval, provider.state, expectedEffect), `${action.id} effect`).toEqual([])
        expect(provider.effects.slice(effectsBeforeApproval), `${action.id} full effect records`).toEqual([
          {
            tool,
            account: "work",
            arguments: EXPECTED_JIRA_FIXTURE.actionVendorPayloads[action.commit],
            effect: {
              operation: `jira.${tool}`,
              account: "work",
              target: expectedEffect?.target,
              detail: { tool, collection: expectedEffect?.state.path.at(-1) },
            },
          },
        ])
        expect(atPath(provider.state, ["resources", "personal"]).value, `${action.id} personal sibling snapshot`).toEqual(
          atPath(beforeApproval, ["resources", "personal"]).value,
        )
        expect(atPath(provider.state, ["accounts", "personal"]).value, `${action.id} personal account snapshot`).toEqual(
          atPath(beforeApproval, ["accounts", "personal"]).value,
        )
        expect(atPath(provider.state, ["accounts", "work"]).value, `${action.id} work account snapshot`).toEqual(
          atPath(beforeApproval, ["accounts", "work"]).value,
        )
        const expectedSources = manifest.actions.find((entry) => entry.id === action.id)?.appliesTo?.sources ?? []
        const emitted = host.events
          .slice(eventMarkApproval)
          .filter((event) => event.type === "rpc.jira.changed")
          .map((event) => event.data)
        expect(emitted, `${action.id} changed events`).toEqual(
          expectedSources.map((capability) => ({ capability, account: "work", reason: "write" })),
        )

        const afterCommit = structuredClone(provider.state)
        const attemptsAfterCommit = provider.attempts.length
        const effectsAfterCommit = provider.effects.length
        const eventsAfterCommit = host.events.length
        const replaySession = await host.session(methodRules([[action.commit, "allow"]]))
        const replay = await host.call(action.commit, { planId }, replaySession)
        expect(replay.ok, `${action.id} replay`).toBe(true)
        if (replay.ok) expect(replay.output, `${action.id} replay exact answer`).toEqual(committed.output)
        expect(provider.state, `${action.id} replay state`).toEqual(afterCommit)
        expect(provider.attempts.length, `${action.id} replay provider attempts`).toBe(attemptsAfterCommit)
        expect(provider.effects.length, `${action.id} replay provider effects`).toBe(effectsAfterCommit)
        expect(host.events.length, `${action.id} replay events`).toBe(eventsAfterCommit)
      }

      resetProvider(provider)
      const action = manifest.actions.find((entry) => entry.id === "jira.comment")
      if (action === undefined) throw new Error("the manifest has no jira.comment")
      const previewSession = await host.session(methodRules([[action.preview, "allow"]]))
      const preview = await host.call(action.preview, { account: "work", ...(JIRA_ACTION_INPUTS[action.id] as Record<string, unknown>) }, previewSession)
      expect(preview.ok).toBe(true)
      if (preview.ok) {
        const planId = String(preview.output?.["planId"])
        const beforeLoss = structuredClone(provider.state)
        const attemptsBeforeLoss = provider.attempts.length
        const effectsBeforeLoss = provider.effects.length
        provider.failAfterEffectOnce("addOrEditJiraIssueComment")
        const lossSession = await host.session(methodRules([[action.commit, "ask"]]))
        let lossAskBeforeDispatch = false
        const lossResponder = answerPermissions(host.opencode, lossSession, "once", {
          beforeReply(ask) {
            lossAskBeforeDispatch = true
            expect(provider.attempts.length).toBe(attemptsBeforeLoss)
            expect(ask.action).toBe("jira.commit_comment")
            expect(ask.resources).toEqual(resourcesFor(action.commit, "work"))
          },
        })
        let failedCommit: RpcResult
        try {
          failedCommit = await host.call(action.commit, { planId }, lossSession)
        } finally {
          await lossResponder.stop()
        }
        expectNoResponderError(lossResponder)
        expect(lossAskBeforeDispatch).toBe(true)
        expect(failedCommit.ok, "applied loss fails closed").toBe(false)
        if (!failedCommit.ok) expect(failedCommit.code, "applied loss code").toBe("UNAVAILABLE")
        expect(provider.attempts.slice(attemptsBeforeLoss)).toEqual([
          ...expectedCommitAttempts(action, "addOrEditJiraIssueComment").slice(0, 2),
          {
            tool: "addOrEditJiraIssueComment",
            server: "jira-work",
            account: "work",
            arguments: EXPECTED_JIRA_FIXTURE.actionVendorPayloads[action.commit],
            ok: false,
            error: expect.stringContaining("lost the addOrEditJiraIssueComment response after the effect was applied"),
          },
        ])
        expect(provider.effects.slice(effectsBeforeLoss)).toEqual([
          {
            tool: "addOrEditJiraIssueComment",
            account: "work",
            arguments: EXPECTED_JIRA_FIXTURE.actionVendorPayloads[action.commit],
            effect: {
              operation: "jira.addOrEditJiraIssueComment",
              account: "work",
              target: "9002",
              detail: { tool: "addOrEditJiraIssueComment", collection: "comments" },
            },
          },
        ])
        expect(effectProblems(provider.effects.slice(effectsBeforeLoss).map((entry) => entry.effect), beforeLoss, provider.state, EXPECTED_JIRA_FIXTURE.expectedEffects[action.commit])).toEqual([])
        const afterLoss = structuredClone(provider.state)
        const attemptsAfterLoss = provider.attempts.length
        const effectsAfterLoss = provider.effects.length
        const lossReplaySession = await host.session(methodRules([[action.commit, "allow"]]))
        const replay = await host.call(action.commit, { planId }, lossReplaySession)
        expect(replay.ok, "an uncertain plan is not replayed successfully").toBe(false)
        if (!replay.ok) expect(replay.code).toBe("PLAN_USED")
        expect(provider.state).toEqual(afterLoss)
        expect(provider.attempts.length).toBe(attemptsAfterLoss)
        expect(provider.effects.length).toBe(effectsAfterLoss)
      }
    } finally {
      await host?.close()
      restore()
      await rm(directory, { recursive: true, force: true })
    }
  })

  test("drives all 22 raw mutations through registered permissions on both profiles", { timeout: 180_000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), "jira-fixture-raw-"))
    const restore = isolateDirectory(directory)
    const provider = createJiraFixtureProvider()
    let host: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    try {
      host = await startFixtureHost({ provider, directory, activation: "activate the raw permission host" })
      for (const account of ["work", "personal"] as const) {
        const server = `jira-${account}`
        const responses = account === "work" ? EXPECTED_WORK_RESPONSES : EXPECTED_PERSONAL_RESPONSES
        const expectedEffects = account === "work" ? EXPECTED_JIRA_FIXTURE.expectedEffects : EXPECTED_JIRA_FIXTURE.personal.expectedEffects
        const rawArgs = account === "work" ? EXPECTED_JIRA_FIXTURE.rawMutationArguments : EXPECTED_JIRA_FIXTURE.personal.rawMutationArguments
        for (const tool of Object.keys(rawArgs).sort()) {
          resetProvider(provider)
          const before = structuredClone(provider.state)
          const session = await host.session(rawRules(server, tool, "allow"))
          const result = await host.rawMutation(session, server, tool, structuredClone(rawArgs[tool]) as Record<string, unknown>)
          expect(result.ok, `${account} raw ${tool}: ${result.message}`).toBe(true)
          expect((result.output as { readonly value?: unknown } | undefined)?.value, `${account} raw ${tool} response`).toEqual(responses[`mcp:${tool}`])
          expect(provider.attempts, `${account} raw ${tool} attempts`).toEqual([
            {
              tool,
              server,
              account,
              arguments: rawArgs[tool],
              ok: true,
            },
          ])
          expect(provider.effects).toEqual([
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
          expect(effectProblems(provider.effects.map((entry) => entry.effect), before, provider.state, expectedEffects[`mcp:${tool}`]), `${account} raw ${tool} effect`).toEqual([])
          const sibling = account === "work" ? "personal" : "work"
          expect(atPath(provider.state, ["resources", sibling]).value).toEqual(atPath(before, ["resources", sibling]).value)
          expect(atPath(provider.state, ["accounts"]).value).toEqual(atPath(before, ["accounts"]).value)
        }
      }

      for (const [tool, decision] of [
        ["addOrEditJiraIssueComment", "reject"],
        ["uploadAttachmentToJiraIssue", "reject"],
        ["addOrEditJiraIssueComment", "once"],
        ["uploadAttachmentToJiraIssue", "once"],
      ] as const) {
        resetProvider(provider)
        const before = structuredClone(provider.state)
        const args = structuredClone(EXPECTED_JIRA_FIXTURE.rawMutationArguments[tool]) as Record<string, unknown>
        const session = await host.session(rawRules("jira-work", tool, "ask"))
        let sawAsk = false
        const responder = answerPermissions(host.opencode, session, decision, {
          beforeReply(ask) {
            sawAsk = true
            expect(provider.attempts, `${tool} ask before provider dispatch`).toEqual([])
            expect(provider.state, `${tool} ask before state change`).toEqual(before)
            expect(ask.action).toBe(toolAction("jira-work", tool))
            expect(ask.resources).toEqual(["*"])
          },
        })
        let result: RpcResult
        try {
          result = await host.rawMutation(session, "jira-work", tool, args)
        } finally {
          await responder.stop()
        }
        expectNoResponderError(responder)
        expect(sawAsk, `${tool} ask observed`).toBe(true)
        expect(responder.replies()).toBe(1)
        expect(responder.asks).toHaveLength(1)
        expect(responder.asks[0]).toMatchObject({ action: toolAction("jira-work", tool), resources: ["*"] })
        if (decision === "reject") {
          expect(result.ok, `${tool} declined`).toBe(false)
          if (!result.ok) expect(result.code).toBe("PERMISSION_DENIED")
          expect(provider.attempts).toEqual([])
          expect(provider.effects).toEqual([])
          expect(provider.state).toEqual(before)
        } else {
          expect(result.ok, `${tool} approved: ${result.message}`).toBe(true)
          expect(provider.attempts).toHaveLength(1)
          expect(provider.effects).toHaveLength(1)
          expect(effectProblems(provider.effects.map((entry) => entry.effect), before, provider.state, EXPECTED_JIRA_FIXTURE.expectedEffects[`mcp:${tool}`])).toEqual([])
        }
      }

      resetProvider(provider)
      const beforeDeny = structuredClone(provider.state)
      const denySession = await host.session([{ action: "*", resource: "*", effect: "deny" }])
      const denied = await host.rawMutation(denySession, "jira-work", "createJiraIssue", structuredClone(EXPECTED_JIRA_FIXTURE.rawMutationArguments["createJiraIssue"]) as Record<string, unknown>)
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
      await run("initial", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const status = await host.call("status", {}, statusSession)
        expect(status.ok).toBe(true)
        expect(statusAliases(status)).toEqual(["work", "personal"])
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        originalAccounts = structuredClone(listed.output?.["accounts"])
        expect(listAliases(listed)).toEqual(["work", "personal"])
        const ownedStatus = await host.call("status", {}, statusSession)
        expect(ownedStatus.ok).toBe(true)
        originalStatusEntries = structuredClone(ownedStatus.output?.["accounts"])
        expect(statusAliases(ownedStatus)).toEqual(["work", "personal"])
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
            expect(provider.state).toEqual(beforeState)
            expect(ask.action).toBe("jira.accounts_add")
            expect(ask.resources).toEqual(["default:accounts.add"])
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
        expect(statusAliases(await host.call("status", {}, statusSession))).toEqual(["work", "personal"])
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
      })

      await run("after declined add", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        expect(statusAliases(await host.call("status", {}, statusSession))).toEqual(["work", "personal"])
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal"])
        expect(listed.output?.["accounts"]).toEqual(originalAccounts)
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
      })

      let addedAt: unknown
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
        const statusAfterAdd = await host.call("status", {}, statusSession)
        expect(statusAliases(statusAfterAdd)).toEqual(["work", "personal", "fixturetemp"])
        const statusEntries = statusAfterAdd.output?.["accounts"] as Record<string, unknown>[]
        for (const original of originalStatusEntries as Record<string, unknown>[]) {
          expect(statusEntries.find((entry) => entry["alias"] === original["alias"])).toEqual(original)
        }
        expect(host.serverNames()).toEqual(["jira-fixturetemp", "jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({
          "jira-fixturetemp": serverConfig(),
          "jira-personal": serverConfig(),
          "jira-work": serverConfig(),
        })
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal", "fixturetemp"])
        expect(listed.output?.["accounts"]).toEqual([
          ...(originalAccounts as Record<string, unknown>[]),
          { account: "fixturetemp", accountId: "acc-fixture-dynamic", name: "Fixture Dynamic", active: true },
        ])
      })

      await run("after add reopen", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const status = await host.call("status", {}, statusSession)
        expect(statusAliases(status)).toEqual(["work", "personal", "fixturetemp"])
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
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal", "fixturetemp"])
        expect(listed.output?.["accounts"]).toEqual([
          ...(originalAccounts as Record<string, unknown>[]),
          { account: "fixturetemp", accountId: "acc-fixture-dynamic", name: "Fixture Dynamic", active: true },
        ])

        const removeDeclineSession = await host.session(methodRules([["accounts_remove", "ask"]]))
        const attemptsBefore = provider.attempts.length
        const effectsBefore = provider.effects.length
        const beforeState = structuredClone(provider.state)
        const rejecter = answerPermissions(host.opencode, removeDeclineSession, "reject", {
          beforeReply(ask) {
            expect(provider.attempts.length).toBe(attemptsBefore)
            expect(provider.state).toEqual(beforeState)
            expect(ask.action).toBe("jira.accounts_remove")
            expect(ask.resources).toEqual(["default:accounts.remove"])
          },
        })
        let declined: RpcResult
        try {
          declined = await host.call("accounts_remove", removeInput, removeDeclineSession)
        } finally {
          await rejecter.stop()
        }
        expectNoResponderError(rejecter)
        expect(declined.ok, "declined accounts_remove").toBe(false)
        if (!declined.ok) expect(declined.code).toBe("PERMISSION_DENIED")
        expect(rejecter.replies()).toBe(1)
        expect(provider.attempts.length).toBe(attemptsBefore)
        expect(provider.effects.length).toBe(effectsBefore)
        expect(provider.state).toEqual(beforeState)
        expect(statusAliases(await host.call("status", {}, statusSession))).toEqual(["work", "personal", "fixturetemp"])
        expect(host.serverNames()).toEqual(["jira-fixturetemp", "jira-personal", "jira-work"])
      })

      await run("after declined remove reopen", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        expect(statusAliases(await host.call("status", {}, statusSession))).toEqual(["work", "personal", "fixturetemp"])
        expect(host.serverNames()).toEqual(["jira-fixturetemp", "jira-personal", "jira-work"])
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
            expect(provider.state).toEqual(beforeState)
            expect(ask.action).toBe("jira.accounts_remove")
            expect(ask.resources).toEqual(["default:accounts.remove"])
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
        if (removed.ok) expect(removed.output).toEqual({ alias: "fixturetemp", name: "jira-fixturetemp", removed: true, problems: [] })
        expect(provider.attempts.length, "accounts_remove makes no provider call").toBe(attemptsBefore)
        expect(provider.effects.length, "accounts_remove makes no provider effect").toBe(effectsBefore)
        expect(provider.state).toEqual(beforeState)
        const statusAfter = await host.call("status", {}, statusSession)
        expect(statusAliases(statusAfter)).toEqual(["work", "personal"])
        const entries = statusAfter.output?.["accounts"] as Record<string, unknown>[]
        for (const original of originalStatusEntries as Record<string, unknown>[]) {
          expect(entries.find((entry) => entry["alias"] === original["alias"])).toEqual(original)
        }
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal"])
        expect(listed.output?.["accounts"]).toEqual(originalAccounts)
      })

      await run("after remove reopen", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        expect(statusAliases(await host.call("status", {}, statusSession))).toEqual(["work", "personal"])
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal"])
        expect(listed.output?.["accounts"]).toEqual(originalAccounts)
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
        expect(statusAliases(await host.call("status", {}, statusSession))).toEqual(["work", "personal"])
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
      })

      await run("after refused remove reopen", async (host) => {
        const statusSession = await host.session(methodRules([["status", "allow"]]))
        const status = await host.call("status", {}, statusSession)
        expect(statusAliases(status)).toEqual(["work", "personal"])
        const entries = status.output?.["accounts"] as Record<string, unknown>[]
        for (const original of originalStatusEntries as Record<string, unknown>[]) {
          expect(entries.find((entry) => entry["alias"] === original["alias"])).toEqual(original)
        }
        expect(host.serverNames()).toEqual(["jira-personal", "jira-work"])
        expect(host.serverEntries()).toEqual({ "jira-personal": serverConfig(), "jira-work": serverConfig() })
        const listSession = await host.session(methodRules([["accounts_list", "allow"]]))
        const listed = await host.call("accounts_list", {}, listSession)
        expect(listAliases(listed)).toEqual(["work", "personal"])
        expect(listed.output?.["accounts"]).toEqual(originalAccounts)
      })
    } finally {
      restore()
      await rm(directory, { recursive: true, force: true })
    }
  })

  test("pages jira.activity across two restarts with terminal cursor, owner and alias routing and wrong-answer controls", { timeout: 180_000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), "jira-fixture-events-"))
    const restore = isolateDirectory(directory)
    const provider = createJiraFixtureProvider()
    let firstHost: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    let secondHost: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    let thirdHost: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    try {
      firstHost = await startFixtureHost({ provider, directory, activation: "activate the fixture cursor host" })
      const readSession = await firstHost.session(methodRules([["events_list", "allow"], ["status", "allow"], ["probe", "allow"]]))
      const first = await firstHost.call("events_list", { account: "work", source: "jira", since: ORDER_SINCE, limit: 1 }, readSession)
      expect(first.ok, `first page: ${first.message}`).toBe(true)
      if (!first.ok) return
      const firstEvents = first.output?.["events"] as { readonly external_id: string; readonly ids?: { readonly issueKey?: string }; readonly title?: string }[]
      expect(firstEvents).toHaveLength(1)
      expect(firstEvents[0]?.ids?.issueKey).toBe("OPS-42")
      expect(firstEvents[0]?.external_id).toBe("11111111-1111-4111-8111-111111111101/1042@2026-11-25T09:00:00.000Z")
      expect(first.output?.["more"]).toBe(true)
      expect(first.output?.["source"]).toBe("jira")
      expect(first.output?.["account"]).toBe("work")
      expect(first.output?.["owner"]).toEqual({ id: "atlassian:acc-fixture-work-ana", label: "Ana Fixture" })
      expect(first.output?.["trust"]).toBe("untrusted")
      const cursor = String(first.output?.["cursor"])
      expect(cursor.length).toBeGreaterThan(10)
      expect(provider.effects, "events read makes no provider effect").toEqual([])
      const eventTools = provider.attempts.map((attempt) => attempt.tool)
      expect(eventTools.every((tool) => ["atlassianUserInfo", "getAccessibleAtlassianResources", "searchJiraIssuesUsingJql"].includes(tool))).toBe(true)
      const firstIds = firstEvents.map((event) => event.external_id)
      await firstHost.close()
      firstHost = undefined

      secondHost = await startFixtureHost({ provider, directory, activation: "activate the fixture cursor host again" })
      const statusSession = await secondHost.session(methodRules([["status", "allow"], ["events_list", "allow"], ["probe", "allow"]]))
      const status = await secondHost.call("status", {}, statusSession)
      expect(status.ok).toBe(true)
      const statusAccounts = status.output?.["accounts"] as { readonly alias: string; readonly owner?: { readonly id: string } }[]
      expect(statusAccounts.find((account) => account.alias === "work")?.owner?.id).toBe("atlassian:acc-fixture-work-ana")
      const second = await secondHost.call("events_list", { account: "work", source: "jira", cursor }, statusSession)
      expect(second.ok, `second page: ${second.message}`).toBe(true)
      if (!second.ok) return
      const secondEvents = second.output?.["events"] as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]
      expect(secondEvents).toHaveLength(1)
      expect(secondEvents[0]?.ids?.issueKey).toBe("OPS-43")
      expect(secondEvents[0]?.external_id).toBe("11111111-1111-4111-8111-111111111101/1043@2026-11-25T10:30:00.000Z")
      expect(second.output?.["more"]).toBe(false)
      expect(second.output?.["account"]).toBe("work")
      expect(second.output?.["owner"]).toEqual({ id: "atlassian:acc-fixture-work-ana", label: "Ana Fixture" })
      const terminalCursor = String(second.output?.["cursor"])
      const secondIds = secondEvents.map((event) => event.external_id)
      expect(secondIds[0]).not.toBe(firstIds[0])
      expect(new Set([...firstIds, ...secondIds]).size).toBe(2)
      const fresh = await secondHost.call("events_list", { account: "work", source: "jira", since: ORDER_SINCE, limit: 100 }, statusSession)
      expect(fresh.ok, `fresh page: ${fresh.message}`).toBe(true)
      if (!fresh.ok) return
      const allEvents = (fresh.output?.["events"] ?? []) as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]
      const allIds = allEvents.map((event) => event.external_id)
      expect(allEvents).toHaveLength(2)
      expect(allEvents.map((event) => event.ids?.issueKey)).toEqual(["OPS-42", "OPS-43"])
      expect(allEvents).toEqual([...firstEvents, ...secondEvents])
      expect(new Set(allIds)).toEqual(new Set([...firstIds, ...secondIds]))
      const filtered = await secondHost.call(
        "events_list",
        { account: "work", source: "jira", since: "2026-11-25T10:00:00.000Z", limit: 100 },
        statusSession,
      )
      expect(filtered.ok, `filtered page: ${filtered.message}`).toBe(true)
      if (!filtered.ok) return
      const filteredEvents = filtered.output?.["events"] as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]
      expect(filteredEvents).toHaveLength(1)
      expect(filteredEvents[0]?.external_id).toBe(secondIds[0])
      expect(filteredEvents).toEqual([secondEvents[0]])
      expect(provider.effects).toEqual([])
      await secondHost.close()
      secondHost = undefined

      thirdHost = await startFixtureHost({ provider, directory, activation: "activate the fixture cursor host a third time" })
      const terminalSession = await thirdHost.session(methodRules([["events_list", "allow"], ["status", "allow"], ["probe", "allow"]]))
      const terminal = await thirdHost.call("events_list", { account: "work", source: "jira", cursor: terminalCursor }, terminalSession)
      expect(terminal.ok, `terminal page: ${terminal.message}`).toBe(true)
      if (!terminal.ok) return
      expect(terminal.output?.["events"]).toEqual([])
      expect(terminal.output?.["more"]).toBe(false)
      expect(terminal.output?.["account"]).toBe("work")
      expect(terminal.output?.["owner"]).toEqual({ id: "atlassian:acc-fixture-work-ana", label: "Ana Fixture" })
      expect(terminal.output?.["trust"]).toBe("untrusted")
      const filteredAgain = await thirdHost.call(
        "events_list",
        { account: "work", source: "jira", since: "2026-11-25T10:00:00.000Z", limit: 100 },
        terminalSession,
      )
      expect(filteredAgain.ok).toBe(true)
      if (filteredAgain.ok) expect(filteredAgain.output?.["events"]).toEqual([secondEvents[0]])
      expect(provider.effects).toEqual([])

      const effectsBeforeWrong = provider.effects.length
      const attemptsBeforeWrong = provider.attempts.length
      const wrongAlias = await thirdHost.call("events_list", { account: "personal", source: "jira", cursor: terminalCursor }, terminalSession)
      expect(wrongAlias.ok, "work cursor under personal").toBe(false)
      if (!wrongAlias.ok) expect(wrongAlias.code).toBe("CURSOR_INVALID")
      expect(provider.effects.length).toBe(effectsBeforeWrong)
      expect(provider.attempts.length).toBeGreaterThan(attemptsBeforeWrong)

      const tamperedCursor = `${terminalCursor.slice(0, -1)}${terminalCursor.endsWith("A") ? "B" : "A"}`
      const tampered = await thirdHost.call("events_list", { account: "work", source: "jira", cursor: tamperedCursor }, terminalSession)
      expect(tampered.ok, "tampered cursor refused").toBe(false)
      if (!tampered.ok) expect(tampered.code).toBe("CURSOR_INVALID")
      expect(provider.effects.length).toBe(effectsBeforeWrong)

      const wrongSource = await thirdHost.call("events_list", { account: "work", source: "issues", cursor: terminalCursor }, terminalSession)
      expect(wrongSource.ok, "wrong source refused").toBe(false)
      if (!wrongSource.ok) expect(wrongSource.code).toBe("SOURCE_UNKNOWN")
      expect(provider.effects.length).toBe(effectsBeforeWrong)

      const accounts = atPath(provider.state, ["accounts", "work"]) as { value: Record<string, unknown> }
      const originalPerson = structuredClone(accounts.value["person"])
      accounts.value["person"] = { accountId: "acc-fixture-work-other", displayName: "Ana Fixture" }
      const wrongOwner = await thirdHost.call("events_list", { account: "work", source: "jira", cursor: terminalCursor }, terminalSession)
      expect(wrongOwner.ok, "cursor after owner swap").toBe(false)
      if (!wrongOwner.ok) expect(wrongOwner.code).toBe("CURSOR_INVALID")
      accounts.value["person"] = originalPerson
      expect(provider.effects.length).toBe(effectsBeforeWrong)

      const personalRead = await thirdHost.call("events_list", { account: "personal", source: "jira", since: ORDER_SINCE, limit: 100 }, terminalSession)
      expect(personalRead.ok, `personal page: ${personalRead.message}`).toBe(true)
      if (personalRead.ok) {
        expect(personalRead.output?.["account"]).toBe("personal")
        expect(personalRead.output?.["owner"]).toEqual({ id: "atlassian:acc-fixture-personal-ana", label: "Ana Fixture" })
        const personalEvents = ((personalRead.output?.["events"] ?? []) as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]).map((event) => event.ids?.issueKey)
        expect(personalEvents).toEqual(["OPS-42", "OPS-43"])
        expect(personalRead.output?.["events"]).not.toEqual(firstEvents)
      }
    } finally {
      await firstHost?.close()
      await secondHost?.close()
      await thirdHost?.close()
      restore()
      await rm(directory, { recursive: true, force: true })
    }
  })
})
