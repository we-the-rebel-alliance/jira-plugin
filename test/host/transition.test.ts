// The packaged host with a counted two-site synthetic Jira: a declined transition writes nothing and emits no changed
// event; a wrong account with the same name, the right account on another site with the same key, and an expired
// sign-in all refuse without a transition; an approved transition replayed after a dropped reply writes once and the
// events cursor resumes on the intended site without loss.
import "./isolate.ts"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Plugin } from "@opencode/plugin"
import { waitForActivation } from "@we-the-rebel-alliance/plugin-contract/kit"
import { createHostRegistration } from "@we-the-rebel-alliance/plugin-contract/register"
import { setTimeout as sleep } from "node:timers/promises"
import { describe, expect, test } from "vitest"
import { OTHER_ANA, SITE_A, SITE_B, TwoSiteJira, WORK_ANA } from "../support/two-site-jira.ts"

type Executors = Awaited<ReturnType<Plugin.Context["tool"]["list"]>>

/** The vendor is synthetic and counted; everything else is the real packaged host. */
function vendorProxy(context: Plugin.Context, jira: TwoSiteJira, options: Readonly<Record<string, unknown>>): Plugin.Context {
  return new Proxy(context, {
    get(target, property) {
      if (property === "options") return options
      if (property === "mcp") {
        return new Proxy(target.mcp, {
          get(mcp, field) {
            if (field === "list") return async () => jira.mcpList()
            const value = Reflect.get(mcp, field)
            return typeof value === "function" ? value.bind(mcp) : value
          },
        })
      }
      if (property === "tool") {
        return new Proxy(target.tool, {
          get(tool, field) {
            if (field === "list") return async () => jira.executors() as unknown as Executors
            const value = Reflect.get(tool, field)
            return typeof value === "function" ? value.bind(tool) : value
          },
        })
      }
      if (property === "rpc") return Reflect.get(target, property)
      const value = Reflect.get(target, property)
      return typeof value === "function" ? value.bind(target) : value
    },
  })
}

type RpcAnswer = { readonly ok: true; readonly output: any } | { readonly ok: false; readonly code: string; readonly message: string }

/** Start the packaged plugin on the real OpenCode 2.6.7 host. */
async function startHost(options: Readonly<Record<string, unknown>>, jira = new TwoSiteJira()) {
  const project = await mkdtemp(join(tmpdir(), "jira-transition-host-"))
  const { OpenCode } = await import("@opencode/sdk")
  const loaded = (await import(new URL("../../dist/index.js", import.meta.url).href)) as {
    readonly default: { readonly id: string; readonly setup: (context: never, register?: unknown) => unknown }
  }
  const hostRegister = createHostRegistration({
    authenticateInvocation: (request) => ({
      sessionID: request.claimedSessionID,
      agent: "build",
      consumer: "build",
    }),
  }).register
  const plugin: Plugin.Plugin = {
    id: loaded.default.id,
    setup: (context) => loaded.default.setup(vendorProxy(context, jira, options) as never, hostRegister) as never,
  }
  const host = await OpenCode.create({
    plugins: [plugin],
    config: { directory: project },
    app: { name: "opencode", version: "2.6.7" },
    log: { level: "error", emit: () => undefined },
  })
  const session = await host.sessions.create({ location: { directory: project }, agent: "build", permissions: [] })
  await host.sessions.prompt({ sessionID: session.id, text: "activate the transition test", delivery: "queue" }).catch(() => undefined)
  await waitForActivation({
    isActive: async () => {
      const list = (await host.plugin.list({ location: { directory: project } })) as {
        readonly data: readonly { readonly id?: string; readonly state: { readonly status: string } }[]
      }
      return list.data.some((entry) => entry.id === "jira" && entry.state.status === "active")
    },
    timeoutMs: 30_000,
  })
  const request = async (method: string, input: unknown) =>
    (await host.rpc.call({
      rpcID: "jira",
      method,
      input: { sessionID: session.id, input },
      location: { directory: project },
    })) as { readonly output?: unknown }
  const call = async (method: string, input: unknown): Promise<RpcAnswer> => {
    try {
      const answer = await request(method, input)
      return { ok: true, output: answer.output }
    } catch (cause) {
      const error = cause as { readonly data?: { readonly code?: string }; readonly type?: string; readonly message?: string }
      return { ok: false, code: error.data?.code ?? error.type ?? "UNAVAILABLE", message: error.message ?? String(cause) }
    }
  }
  const events: { type: string; data: unknown }[] = []
  const controller = new AbortController()
  const pump = (async () => {
    try {
      for await (const event of host.event.subscribe({ types: ["rpc.jira.changed"], signal: controller.signal })) {
        const type = String((event as { type?: unknown }).type ?? "")
        if (type.startsWith("rpc.jira.")) events.push({ type, data: (event as { data?: unknown }).data })
      }
    } catch {
      // The subscription stops when the test closes the host.
    }
  })()
  return {
    host,
    jira,
    events,
    call,
    request,
    sessionID: session.id,
    async close() {
      controller.abort()
      await pump.catch(() => undefined)
      await host.close()
      await rm(project, { recursive: true, force: true })
    },
  }
}

/** Reply to permission asks as the person approves or declines. */
function answerAsks(host: Awaited<ReturnType<typeof startHost>>["host"], sessionID: string, decision: "approve" | "deny") {
  const asks: { action: string; resources: readonly string[]; required?: unknown; effect?: unknown }[] = []
  const seen = new Set<string>()
  let stopped = false
  const pump = (async () => {
    while (!stopped) {
      let listed: unknown
      try {
        listed = await host.permission.list({ sessionID })
      } catch {
        break
      }
      const rows = Array.isArray(listed) ? listed : typeof listed === "object" && listed !== null && Array.isArray((listed as { data?: unknown }).data) ? (listed as { data: unknown[] }).data : []
      for (const raw of rows) {
        if (typeof raw !== "object" || raw === null) continue
        const request = raw as { id?: unknown; action?: unknown; resources?: unknown; metadata?: { required?: unknown; effect?: unknown } }
        if (typeof request.id !== "string" || seen.has(request.id)) continue
        seen.add(request.id)
        asks.push({
          action: String(request.action ?? ""),
          resources: Array.isArray(request.resources) ? request.resources.map(String) : [],
          required: request.metadata?.required,
          effect: request.metadata?.effect,
        })
        try {
          await host.permission.reply({
            sessionID,
            requestID: request.id,
            decision: decision === "approve" ? "once" : "reject",
            ...(decision === "deny" ? { message: "The person declined this change." } : {}),
          })
        } catch {
          // The host may already have closed the request.
        }
      }
      if (!stopped) await sleep(2)
    }
  })()
  return {
    asks,
    async stop() {
      stopped = true
      await pump.catch(() => undefined)
    },
  }
}

describe("issue transition on the packaged host with a counted two-site provider", () => {
  test(
    "a declined transition calls no transition tool, changes no issue and emits no changed event",
    { timeout: 120_000 },
    async () => {
      const run = await startHost({ access: "ask-changes", accounts: { work: { site: SITE_A } } })
      try {
        const planned = await run.call("plan_issue_transition", { account: "work", site: SITE_A, issue: "OPS-42", status: "In Progress" })
        expect(planned.ok, JSON.stringify(planned)).toBe(true)
        if (!planned.ok) return
        const planId = String(planned.output.planId)
        const before = run.jira.issue("work", SITE_A)
        const providerCallsBefore = structuredClone(run.jira.calls)
        const responder = answerAsks(run.host, run.sessionID, "deny")
        let answer: RpcAnswer
        try {
          answer = await run.call("commit_issue_transition", { planId })
        } finally {
          await responder.stop()
        }
        expect(answer.ok).toBe(false)
        if (!answer.ok) expect(answer.code).toBe("PERMISSION_DENIED")
        expect(responder.asks.some((entry) => entry.action === "jira.commit_issue_transition" && entry.required === true), JSON.stringify(responder.asks)).toBe(true)
        expect(run.jira.transitions).toEqual([])
        expect(run.jira.calls).toEqual(providerCallsBefore)
        expect(run.jira.issue("work", SITE_A)).toEqual(before)
        expect(run.jira.issue("work", SITE_B).status).toBe("To Do")
        expect(run.events).toEqual([])
      } finally {
        await run.close()
      }
    },
  )

  test(
    "a wrong account with the same name, the right name on the wrong site and an expired sign-in all refuse without a transition",
    { timeout: 120_000 },
    async () => {
      const run = await startHost({ access: "all", accounts: { work: { site: SITE_A } } })
      try {
        const initialA = run.jira.issue("work", SITE_A)
        const initialB = run.jira.issue("work", SITE_B)
        const plan = async () => {
          const planned = await run.call("plan_issue_transition", { account: "work", site: SITE_A, issue: "OPS-42", status: "In Progress" })
          expect(planned.ok, JSON.stringify(planned)).toBe(true)
          if (!planned.ok) throw new Error(JSON.stringify(planned))
          return String(planned.output.planId)
        }

        // Wrong account: the same display name Ana Silva, but a different Atlassian account id.
        const wrongAccountPlan = await plan()
        run.jira.set("work", {
          person: OTHER_ANA,
          sites: [
            { cloudId: SITE_A, url: "https://alpha-work.atlassian.net", issues: [initialA] },
            { cloudId: SITE_B, url: "https://beta-work.atlassian.net", issues: [initialB] },
          ],
        })
        let answer = await run.call("commit_issue_transition", { planId: wrongAccountPlan })
        expect(answer.ok).toBe(false)
        if (!answer.ok) expect(answer.code).toBe("ACCOUNT_MISMATCH")
        expect(run.jira.transitions).toEqual([])
        expect(run.events).toEqual([])

        // Right name and right account id, but the sign-in now reaches only the other site with the same issue key.
        run.jira.set("work", {
          person: WORK_ANA,
          sites: [
            { cloudId: SITE_A, url: "https://alpha-work.atlassian.net", issues: [initialA] },
            { cloudId: SITE_B, url: "https://beta-work.atlassian.net", issues: [initialB] },
          ],
        })
        const wrongSitePlan = await plan()
        run.jira.set("work", {
          person: WORK_ANA,
          sites: [{ cloudId: SITE_B, url: "https://beta-work.atlassian.net", issues: [initialB] }],
        })
        const callsBeforeWrongSite = run.jira.calls.length
        answer = await run.call("commit_issue_transition", { planId: wrongSitePlan })
        expect(answer.ok).toBe(false)
        if (!answer.ok) {
          expect(answer.code).toBe("PLAN_INVALID")
          expect(answer.message).toContain(SITE_A)
          expect(answer.message).toContain("not a Jira site")
        }
        expect(run.jira.calls.slice(callsBeforeWrongSite).map((entry) => entry.tool)).toEqual(["atlassianUserInfo", "getAccessibleAtlassianResources"])
        expect(run.jira.transitions).toEqual([])
        expect(run.jira.issue("work", SITE_B).status).toBe("To Do")
        expect(run.events).toEqual([])

        // Expired sign-in: the server answers needs_auth and lists no tools.
        run.jira.set("work", {
          person: WORK_ANA,
          sites: [
            { cloudId: SITE_A, url: "https://alpha-work.atlassian.net", issues: [initialA] },
            { cloudId: SITE_B, url: "https://beta-work.atlassian.net", issues: [initialB] },
          ],
        })
        const expiredPlan = await plan()
        run.jira.expire("work")
        answer = await run.call("commit_issue_transition", { planId: expiredPlan })
        expect(answer.ok).toBe(false)
        if (!answer.ok) expect(answer.code).toBe("NEEDS_SIGN_IN")
        const expiredPreview = await run.call("plan_issue_transition", { account: "work", site: SITE_A, issue: "OPS-42", status: "In Progress" })
        expect(expiredPreview.ok).toBe(false)
        if (!expiredPreview.ok) expect(expiredPreview.code).toBe("NEEDS_SIGN_IN")
        expect(run.jira.transitions).toEqual([])
        expect(run.jira.issue("work", SITE_A).status).toBe("To Do")
        expect(run.jira.issue("work", SITE_B).status).toBe("To Do")
        expect(run.events).toEqual([])
      } finally {
        await run.close()
      }
    },
  )

  test(
    "an approved transition replayed after a dropped reply writes once on the intended site and resumes the events cursor",
    { timeout: 120_000 },
    async () => {
      const run = await startHost({ access: "ask-changes", accounts: { work: { site: SITE_A } } })
      try {
        const initialPage = await run.call("events_list", { account: "work", source: "jira" })
        expect(initialPage.ok, JSON.stringify(initialPage)).toBe(true)
        if (!initialPage.ok) return
        const initialEvents = initialPage.output.events as { ids: { issueKey: string; site: string }; external_id: string }[]
        expect(initialEvents.map((event) => event.ids)).toContainEqual({ issueKey: "OPS-42", projectKey: "OPS", site: SITE_A })
        const cursor = String(initialPage.output.cursor)

        const planned = await run.call("plan_issue_transition", { account: "work", site: SITE_A, issue: "OPS-42", status: "In Progress" })
        expect(planned.ok, JSON.stringify(planned)).toBe(true)
        if (!planned.ok) return
        const planId = String(planned.output.planId)
        expect(planned.output.output.call.input.cloudId).toBe(SITE_A)

        const approval = answerAsks(run.host, run.sessionID, "approve")
        let committed: unknown
        let replay: RpcAnswer
        try {
          // The host commits and persists the result, but the caller's acknowledgement is lost on the way back.
          const lost = (async () => {
            const answer = await run.request("commit_issue_transition", { planId })
            committed = answer.output
            throw new Error("acknowledgement lost after commit")
          })()
          await expect(lost).rejects.toThrow("acknowledgement lost after commit")
          // Independently verify the transition landed exactly once before replaying the plan.
          expect(run.jira.transitions).toHaveLength(1)
          expect(run.jira.transitions[0]).toMatchObject({ alias: "work", cloudId: SITE_A, issue: "OPS-42", status: "In Progress" })
          expect(run.jira.issue("work", SITE_A).status).toBe("In Progress")
          expect(run.jira.issue("work", SITE_B).status).toBe("To Do")
          replay = await run.call("commit_issue_transition", { planId })
        } finally {
          await approval.stop()
        }
        expect(approval.asks.some((entry) => entry.action === "jira.commit_issue_transition" && entry.required === true)).toBe(true)
        expect(committed).toBeDefined()
        expect(replay).toEqual({ ok: true, output: committed })
        expect(run.jira.transitions).toHaveLength(1)
        expect(run.jira.transitions.filter((entry) => entry.cloudId === SITE_B)).toEqual([])
        expect(run.jira.calls.filter((entry) => entry.tool === "transitionJiraIssue").map((entry) => entry.input.cloudId)).toEqual([SITE_A])
        expect(run.events.filter((event) => event.type === "rpc.jira.changed")).toHaveLength(2)
        expect(run.events.map((event) => event.data)).toEqual([
          { capability: "jira.activity", account: "work", reason: "write" },
          { capability: "jira.issues", account: "work", reason: "write" },
        ])

        // The cursor from before the transition resumes on the intended site with exactly the new event.
        const resumed = await run.call("events_list", { account: "work", source: "jira", cursor })
        expect(resumed.ok, JSON.stringify(resumed)).toBe(true)
        if (!resumed.ok) return
        const events = resumed.output.events as { ids: { issueKey: string; site: string }; text: string; external_id: string }[]
        expect(events).toHaveLength(1)
        expect(events[0]?.ids).toMatchObject({ issueKey: "OPS-42", site: SITE_A })
        expect(events[0]?.text).toContain("Status: In Progress")
        expect(events[0]?.external_id).not.toBe(initialEvents[0]?.external_id)
        const quiet = await run.call("events_list", { account: "work", source: "jira", cursor: resumed.output.cursor })
        expect(quiet.ok).toBe(true)
        if (quiet.ok) expect(quiet.output.events).toEqual([])
      } finally {
        await run.close()
      }
    },
  )
})
