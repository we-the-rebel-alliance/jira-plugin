/**
 * Model-free packed host proof for the programmatic Jira synthetic fixture.
 *
 * The packed tarball's entry is byte-checked against the committed dist/index.js before it loads in the real
 * OpenCode 2.6.7 SDK host. Activation queues with resume: false and propagates failures; no model-turn event is
 * emitted. All thirteen action pairs are driven through the real RPC and permission doors, including revoke's truthful
 * refusal, with explicit decline, actual approval, silent completed-plan replay and exact provider attempts. Host-local
 * dynamic account administration is checked against the real host state and complete sibling alias lists without any
 * provider effect. The jira.activity cursor is paged, survives a fresh host restart, and rejects wrong alias and owner.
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
  JIRA_ACTION_VENDOR_PAYLOADS,
  JIRA_FIXTURE_SITES,
  createJiraFixtureProvider,
  createJiraFixtureState,
  jiraSyntheticFixture,
  type JiraFixtureProvider,
} from "../conformance/synthetic-fixture.ts"
import { atPath, effectProblems } from "../support/synthetic-effects.ts"

const ROOT = fileURLToPath(new URL("../..", import.meta.url))
const OPEN: readonly PermissionRule[] = [{ action: "*", resource: "*", effect: "allow" }]
const WORK_PERSON_ID = "acc-fixture-work-ana"
const ORDER_SINCE = "2026-11-24T00:00:00.000Z"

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
            { id: JIRA_FIXTURE_SITES.work, url: "https://fixture-work.atlassian.net", name: JIRA_FIXTURE_SITES.work, products: [{ id: "jira" }] },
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
}): Promise<{
  readonly opencode: OpenCodeSdk.Interface
  readonly call: (method: string, input: unknown, sessionID: string) => Promise<RpcResult>
  readonly session: (rules: readonly PermissionRule[]) => Promise<string>
  readonly askSession: string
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
  const plugin: Plugin.Plugin = {
    id: loaded.default.id,
    async setup(ctx) {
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
          if (property === "options") return { access: "all", accounts }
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
    const askSession = await opencode.sessions.create({ location: { directory: options.directory }, agent: "build", permissions: OPEN })
    await opencode.sessions.prompt({
      sessionID: askSession.id,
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
      askSession: askSession.id,
      events,
      async session(rules) {
        const created = await opencode.sessions.create({ location: { directory: options.directory }, agent: "build", permissions: rules })
        return created.id
      },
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
): { readonly replies: () => number; readonly asks: readonly string[]; readonly stop: () => Promise<void> } {
  let replied = 0
  let done = false
  const seen = new Set<string>()
  const asks: string[] = []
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
        asks.push(String(row["action"] ?? ""))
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
  test("drives every action pair, approval, decline, replay, revoke and host-local accounts without model turns", { timeout: 180_000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), "jira-fixture-host-"))
    const provider = createJiraFixtureProvider()
    let host: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    try {
      host = await startFixtureHost({ provider, directory })
      const status = await host.call("status", {}, host.askSession)
      expect(status.ok, status.message).toBe(true)
      expect(status.output?.["version"]).toBe("0.0.12")
      expect(statusAliases(status)).toEqual(["work", "personal"])

      for (const action of manifest.actions) {
        const input = JIRA_ACTION_INPUTS[action.id] as Record<string, unknown>
        if (action.id === "jira.revoke") {
          resetProvider(provider)
          const beforeState = structuredClone(provider.state)
          for (const alias of ["work", "personal"]) {
            const preview = await host.call(action.preview, { account: alias, ...input }, host.askSession)
            expect(preview.ok, `${action.id} ${alias} preview`).toBe(false)
            if (!preview.ok) {
              expect(preview.code, `${action.id} ${alias} preview code`).toBe("UNAVAILABLE")
              expect(preview.message).toContain("cannot revoke")
            }
            const commit = await host.call(action.commit, { planId: `plan_fixture_revoke_${alias}` }, host.askSession)
            expect(commit.ok, `${action.id} ${alias} commit`).toBe(false)
            if (!commit.ok) {
              // plan_revoke refuses, so no stored plan exists and the RPC commit refuses before the handler.
              expect(["PLAN_INVALID", "UNAVAILABLE"], `${action.id} ${alias} commit code`).toContain(commit.code)
              expect(commit.message, `${action.id} ${alias} commit message`).toMatch(/no plan|cannot revoke/)
            }
          }
          expect(provider.attempts, "revoke makes no provider attempt").toEqual([])
          expect(provider.effects, "revoke makes no provider effect").toEqual([])
          expect(provider.state, "revoke leaves fixture state unchanged").toEqual(beforeState)
          const listed = await host.call("accounts_list", {}, host.askSession)
          expect(listAliases(listed)).toEqual(["work", "personal"])
          continue
        }

        resetProvider(provider)
        const beforePreview = structuredClone(provider.state)
        const preview = await host.call(action.preview, { account: "work", ...input }, host.askSession)
        expect(preview.ok, `${action.id} preview: ${preview.message}`).toBe(true)
        if (!preview.ok) continue
        const planId = String(preview.output?.["planId"])
        expect(planId, `${action.id} planId`).not.toBe("undefined")
        const previewOutput = preview.output?.["output"] as Record<string, unknown>
        const tool = toolOfCommit(action.commit)
        const expectedCall = JIRA_ACTION_VENDOR_PAYLOADS[action.commit]
        expect(previewOutput["account"]).toBe("work")
        expect(previewOutput["action"]).toBe(action.id)
        expect(previewOutput["site"]).toBe(JIRA_FIXTURE_SITES.work)
        expect(previewOutput["trust"]).toBe("untrusted")
        expect(previewOutput["binding"]).toEqual({ accountId: WORK_PERSON_ID, profileSite: JIRA_FIXTURE_SITES.work })
        expect(previewOutput["call"]).toEqual({ tool, input: expectedCall })
        expect(provider.state, `${action.id} preview wrote state`).toEqual(beforePreview)
        expect(provider.effects, `${action.id} preview effect`).toEqual([])
        const previewTools = provider.attempts.map((attempt) => attempt.tool)
        expect(previewTools, `${action.id} preview reads`).toEqual(
          action.id === "jira.issue-delete"
            ? ["atlassianUserInfo", "getAccessibleAtlassianResources", "getJiraIssue"]
            : ["atlassianUserInfo", "getAccessibleAtlassianResources"],
        )
        expect(provider.attempts.every((attempt) => attempt.ok && attempt.account === "work" && attempt.server === "jira-work")).toBe(true)

        const rejectSession = await host.session([...OPEN, { action: `jira.${action.commit}`, resource: "*", effect: "ask" }])
        const rejecter = answerPermissions(host.opencode, rejectSession, "reject")
        let declined: RpcResult
        const eventMarkDecline = host.events.length
        const attemptsBeforeDecline = provider.attempts.length
        try {
          declined = await host.call(action.commit, { planId }, rejectSession)
        } finally {
          await rejecter.stop()
        }
        expect(declined.ok, `${action.id} declined ask`).toBe(false)
        if (!declined.ok) expect(declined.code, `${action.id} declined ask code`).toBe("PERMISSION_DENIED")
        expect(rejecter.replies(), `${action.id} declined reply count`).toBe(1)
        expect(rejecter.asks, `${action.id} asked action`).toEqual([`jira.${action.commit}`])
        expect(provider.attempts.length, `${action.id} decline attempted provider`).toBe(attemptsBeforeDecline)
        expect(provider.effects, `${action.id} decline effects`).toEqual([])
        expect(provider.state, `${action.id} decline changed state`).toEqual(beforePreview)
        expect(host.events.slice(eventMarkDecline).filter((event) => event.type === "rpc.jira.changed"), `${action.id} decline changed event`).toEqual([])

        const beforeApproval = structuredClone(provider.state)
        const attemptsBeforeApproval = provider.attempts.length
        const effectsBeforeApproval = provider.effects.length
        const eventMarkApproval = host.events.length
        const approveSession = await host.session([...OPEN, { action: `jira.${action.commit}`, resource: "*", effect: "ask" }])
        const approver = answerPermissions(host.opencode, approveSession, "once")
        let committed: RpcResult
        try {
          committed = await host.call(action.commit, { planId }, approveSession)
        } finally {
          await approver.stop()
        }
        expect(committed.ok, `${action.id} approved commit: ${committed.message}`).toBe(true)
        expect(approver.replies(), `${action.id} approved reply count`).toBe(1)
        expect(approver.asks, `${action.id} approved asked action`).toEqual([`jira.${action.commit}`])
        const approvalAttempts = provider.attempts.slice(attemptsBeforeApproval)
        expect(approvalAttempts.map((attempt) => attempt.tool), `${action.id} commit tools`).toEqual([
          "atlassianUserInfo",
          "getAccessibleAtlassianResources",
          tool,
        ])
        expect(approvalAttempts.at(-1)?.arguments, `${action.id} exact vendor payload`).toEqual(expectedCall)
        expect(approvalAttempts.every((attempt) => attempt.ok && attempt.account === "work" && attempt.server === "jira-work")).toBe(true)
        const newEffects = provider.effects.slice(effectsBeforeApproval).map((entry) => entry.effect)
        const expectedEffect = jiraSyntheticFixture.expectedEffects[action.commit]
        expect(effectProblems(newEffects, beforeApproval, provider.state, expectedEffect), `${action.id} effect`).toEqual([])
        expect(atPath(provider.state, ["resources", "personal"]).value, `${action.id} personal isolation`).toEqual(
          atPath(beforeApproval, ["resources", "personal"]).value,
        )
        expect(atPath(provider.state, ["accounts", "personal"]).value, `${action.id} personal account isolation`).toEqual(
          atPath(beforeApproval, ["accounts", "personal"]).value,
        )
        const expectedSources = manifest.actions.find((entry) => entry.id === action.id)?.appliesTo?.sources ?? []
        const emitted = host.events
          .slice(eventMarkApproval)
          .filter((event) => event.type === "rpc.jira.changed")
          .map((event) => event.data)
        expect(emitted, `${action.id} changed events`).toEqual(
          expectedSources.map((capability) => ({ capability, account: "work", reason: "write" })),
        )
        expect(committed.output?.["output"], `${action.id} commit result`).toMatchObject({ action: action.id, tool, trust: "untrusted" })

        const afterCommit = structuredClone(provider.state)
        const attemptsAfterCommit = provider.attempts.length
        const effectsAfterCommit = provider.effects.length
        const eventsAfterCommit = host.events.length
        const replay = await host.call(action.commit, { planId }, host.askSession)
        expect(replay.ok, `${action.id} replay`).toBe(true)
        if (replay.ok) expect(replay.output, `${action.id} replay exact answer`).toEqual(committed.output)
        expect(provider.state, `${action.id} replay state`).toEqual(afterCommit)
        expect(provider.attempts.length, `${action.id} replay provider attempts`).toBe(attemptsAfterCommit)
        expect(provider.effects.length, `${action.id} replay provider effects`).toBe(effectsAfterCommit)
        expect(host.events.length, `${action.id} replay events`).toBe(eventsAfterCommit)
      }

      resetProvider(provider)
      const statusBeforeAccounts = await host.call("status", {}, host.askSession)
      const originalStatusEntries = structuredClone(statusBeforeAccounts.output?.["accounts"])
      expect(statusAliases(statusBeforeAccounts)).toEqual(["work", "personal"])
      const listBeforeAccounts = await host.call("accounts_list", {}, host.askSession)
      expect(listAliases(listBeforeAccounts)).toEqual(["work", "personal"])
      const originalAccounts = structuredClone(listBeforeAccounts.output?.["accounts"])
      const addInput = jiraSyntheticFixture.inputs["accounts_add"] as Record<string, unknown>
      const removeInput = jiraSyntheticFixture.inputs["accounts_remove"] as Record<string, unknown>
      const attemptsBeforeAdd = provider.attempts.length
      const effectsBeforeAdd = provider.effects.length
      const added = await host.call("accounts_add", addInput, host.askSession)
      expect(added.ok, `accounts_add: ${added.message}`).toBe(true)
      if (added.ok) {
        expect(added.output).toMatchObject({ alias: "fixturetemp", name: "jira-fixturetemp", label: "Fixture Dynamic", problems: [] })
        expect(typeof added.output?.["addedAt"]).toBe("string")
      }
      expect(provider.attempts.length, "accounts_add makes no provider call").toBe(attemptsBeforeAdd)
      expect(provider.effects.length, "accounts_add makes no provider effect").toBe(effectsBeforeAdd)
      const statusAfterAdd = await host.call("status", {}, host.askSession)
      expect(statusAliases(statusAfterAdd)).toEqual(["work", "personal", "fixturetemp"])
      const statusEntriesAfterAdd = statusAfterAdd.output?.["accounts"] as Record<string, unknown>[]
      for (const original of originalStatusEntries as Record<string, unknown>[]) {
        expect(statusEntriesAfterAdd.find((entry) => entry["alias"] === original["alias"])).toEqual(original)
      }
      const listAfterAdd = await host.call("accounts_list", {}, host.askSession)
      expect(listAliases(listAfterAdd)).toEqual(["work", "personal", "fixturetemp"])
      expect(listAfterAdd.output?.["accounts"]).toEqual([
        ...(originalAccounts as Record<string, unknown>[]),
        { account: "fixturetemp", accountId: "acc-fixture-dynamic", name: "Fixture Dynamic", active: true },
      ])

      const attemptsBeforeRemoveDecline = provider.attempts.length
      const removeAskSession = await host.session([...OPEN, { action: "jira.accounts_remove", resource: "*", effect: "ask" }])
      const removeRejecter = answerPermissions(host.opencode, removeAskSession, "reject")
      let removeDeclined: RpcResult
      try {
        removeDeclined = await host.call("accounts_remove", removeInput, removeAskSession)
      } finally {
        await removeRejecter.stop()
      }
      expect(removeDeclined.ok, "accounts_remove declined").toBe(false)
      if (!removeDeclined.ok) expect(removeDeclined.code).toBe("PERMISSION_DENIED")
      expect(removeRejecter.replies()).toBe(1)
      expect(provider.attempts.length, "declined accounts_remove makes no provider call").toBe(attemptsBeforeRemoveDecline)
      expect(provider.effects.length, "declined accounts_remove makes no effect").toBe(effectsBeforeAdd)
      expect(statusAliases(await host.call("status", {}, host.askSession))).toEqual(["work", "personal", "fixturetemp"])

      const attemptsBeforeRemove = provider.attempts.length
      const removed = await host.call("accounts_remove", removeInput, host.askSession)
      expect(removed.ok, `accounts_remove: ${removed.message}`).toBe(true)
      if (removed.ok) expect(removed.output).toMatchObject({ alias: "fixturetemp", name: "jira-fixturetemp", removed: true, problems: [] })
      expect(provider.attempts.length, "accounts_remove makes no provider call").toBe(attemptsBeforeRemove)
      expect(provider.effects.length, "accounts_remove makes no effect").toBe(effectsBeforeAdd)
      const statusAfterRemove = await host.call("status", {}, host.askSession)
      expect(statusAliases(statusAfterRemove)).toEqual(["work", "personal"])
      const afterEntries = statusAfterRemove.output?.["accounts"] as Record<string, unknown>[]
      for (const original of originalStatusEntries as Record<string, unknown>[]) {
        expect(afterEntries.find((entry) => entry["alias"] === original["alias"])).toEqual(original)
      }
      const listAfterRemove = await host.call("accounts_list", {}, host.askSession)
      expect(listAliases(listAfterRemove)).toEqual(["work", "personal"])
      expect(listAfterRemove.output?.["accounts"]).toEqual(originalAccounts)

      const attemptsBeforeStaticRemove = provider.attempts.length
      const staticRemove = await host.call("accounts_remove", { alias: "work" }, host.askSession)
      expect(staticRemove.ok, "static accounts_remove refused").toBe(false)
      if (!staticRemove.ok) expect(staticRemove.code).toBe("INPUT_INVALID")
      expect(provider.attempts.length, "refused static remove makes no provider call").toBe(attemptsBeforeStaticRemove)
      expect(provider.effects.length).toBe(effectsBeforeAdd)
      expect(statusAliases(await host.call("status", {}, host.askSession))).toEqual(["work", "personal"])
    } finally {
      await host?.close()
      await rm(directory, { recursive: true, force: true })
    }
  })

  test("pages jira.activity across a fresh host restart, rejects wrong alias and owner, and loses no event ids", { timeout: 180_000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), "jira-fixture-events-"))
    const provider = createJiraFixtureProvider()
    const stateHome = join(directory, "state")
    mkdirSync(stateHome, { recursive: true })
    const previousStateHome = process.env["XDG_STATE_HOME"]
    process.env["XDG_STATE_HOME"] = stateHome
    let firstHost: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    let secondHost: Awaited<ReturnType<typeof startFixtureHost>> | undefined
    try {
      firstHost = await startFixtureHost({ provider, directory, activation: "activate the fixture cursor host" })
      const first = await firstHost.call("events_list", { account: "work", source: "jira", since: ORDER_SINCE, limit: 1 }, firstHost.askSession)
      expect(first.ok, `first page: ${first.message}`).toBe(true)
      if (!first.ok) return
      const firstEvents = first.output?.["events"] as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]
      expect(firstEvents).toHaveLength(1)
      expect(firstEvents[0]?.ids?.issueKey).toBe("OPS-42")
      expect(first.output?.["more"]).toBe(true)
      const cursor = String(first.output?.["cursor"])
      expect(cursor.length).toBeGreaterThan(10)
      expect(first.output?.["owner"]).toEqual({ id: "atlassian:acc-fixture-work-ana", label: "Ana Fixture" })
      expect(provider.effects, "events read makes no provider effect").toEqual([])
      const eventTools = provider.attempts.map((attempt) => attempt.tool)
      expect(eventTools.every((tool) => ["atlassianUserInfo", "getAccessibleAtlassianResources", "searchJiraIssuesUsingJql"].includes(tool))).toBe(true)
      const firstIds = firstEvents.map((event) => event.external_id)
      await firstHost.close()
      firstHost = undefined

      secondHost = await startFixtureHost({ provider, directory, activation: "activate the fixture cursor host again" })
      const status = await secondHost.call("status", {}, secondHost.askSession)
      expect(status.ok).toBe(true)
      const statusAccounts = status.output?.["accounts"] as { readonly alias: string; readonly owner?: { readonly id: string } }[]
      expect(statusAccounts.find((account) => account.alias === "work")?.owner?.id).toBe("atlassian:acc-fixture-work-ana")
      const second = await secondHost.call("events_list", { account: "work", source: "jira", cursor }, secondHost.askSession)
      expect(second.ok, `second page: ${second.message}`).toBe(true)
      if (!second.ok) return
      const secondEvents = second.output?.["events"] as { readonly external_id: string; readonly ids?: { readonly issueKey?: string } }[]
      expect(secondEvents).toHaveLength(1)
      expect(secondEvents[0]?.ids?.issueKey).toBe("OPS-43")
      expect(second.output?.["more"]).toBe(false)
      const secondIds = secondEvents.map((event) => event.external_id)
      expect(secondIds[0]).not.toBe(firstIds[0])
      expect(new Set([...firstIds, ...secondIds]).size).toBe(2)
      const fresh = await secondHost.call("events_list", { account: "work", source: "jira", since: ORDER_SINCE, limit: 100 }, secondHost.askSession)
      expect(fresh.ok, `fresh page: ${fresh.message}`).toBe(true)
      if (!fresh.ok) return
      const allIds = ((fresh.output?.["events"] ?? []) as { readonly external_id: string }[]).map((event) => event.external_id)
      expect(new Set(allIds)).toEqual(new Set([...firstIds, ...secondIds]))
      expect(allIds).toHaveLength(2)
      expect(provider.effects).toEqual([])

      const effectsBeforeWrongAlias = provider.effects.length
      const wrongAlias = await secondHost.call("events_list", { account: "personal", source: "jira", cursor }, secondHost.askSession)
      expect(wrongAlias.ok, "work cursor under personal").toBe(false)
      if (!wrongAlias.ok) expect(wrongAlias.code).toBe("CURSOR_INVALID")
      expect(provider.effects.length).toBe(effectsBeforeWrongAlias)

      const accounts = atPath(provider.state, ["accounts", "work"]) as { value: Record<string, unknown> }
      const originalPerson = structuredClone(accounts.value["person"])
      accounts.value["person"] = { accountId: "acc-fixture-work-other", displayName: "Ana Fixture" }
      const wrongOwner = await secondHost.call("events_list", { account: "work", source: "jira", cursor }, secondHost.askSession)
      expect(wrongOwner.ok, "cursor after owner swap").toBe(false)
      if (!wrongOwner.ok) expect(wrongOwner.code).toBe("CURSOR_INVALID")
      accounts.value["person"] = originalPerson
      expect(provider.effects.length).toBe(effectsBeforeWrongAlias)
    } finally {
      await firstHost?.close()
      await secondHost?.close()
      if (previousStateHome === undefined) delete process.env["XDG_STATE_HOME"]
      else process.env["XDG_STATE_HOME"] = previousStateHome
      await rm(directory, { recursive: true, force: true })
    }
  })
})
