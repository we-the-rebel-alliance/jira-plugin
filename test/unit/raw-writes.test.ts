// The shared MCP action allowance: action-backed pass-through writes are narrowed to ask in the manifest so the
// kit's shared guard asks for every direct raw call while a commit's own fresh inner call id runs without a second question.
import type { Plugin } from "@opencode/plugin"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { toolAction } from "@we-the-rebel-alliance/plugin-contract/access"
import { checkManifest } from "@we-the-rebel-alliance/plugin-contract/manifest"
import { createMcpActionAllowance, register, type McpActionAllowance, type RegisterContext } from "@we-the-rebel-alliance/plugin-contract/register"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
import { classifyMcpCall } from "../../src/mcp-classify.ts"
import { createProvider, type ServerEntry } from "../../src/provider/atlassian.ts"
import { handlerDeps } from "../support/deps.ts"
import { FakeJira } from "../support/fake-jira.ts"

const actionFor = (alias: string, tool: string): string => toolAction(alias === "default" ? "jira" : `jira-${alias}`, tool)

const ROUTES: Readonly<Record<string, string>> = {
  addOrEditJiraIssueComment: "jira.comment",
  createJiraIssue: "jira.issue-create",
  editJiraIssue: "jira.issue-update",
  transitionJiraIssue: "jira.issue-transition",
  addOrEditJiraIssueWorklog: "jira.worklog-add",
  createJiraIssueLink: "jira.issue-link",
  watchJiraIssue: "jira.issue-watch",
  deleteJiraIssue: "jira.issue-delete",
}

const GUARDED_RAW_WRITES: readonly string[] = Object.keys(ROUTES)

const allowanceFor = (aliases: readonly string[]): McpActionAllowance =>
  createMcpActionAllowance({ plugin: manifest.plugin.name, aliases, manifest, routes: ROUTES })

interface EvaluateEvent {
  readonly sessionID: string
  readonly action: string
  readonly resources: readonly string[]
  readonly metadata?: Record<string, unknown> | undefined
  readonly source?: { readonly type?: string; readonly messageID?: string; readonly id?: string } | undefined
  effect: "allow" | "deny" | "ask"
  message?: string | undefined
}

async function hookHost(): Promise<{ evaluate: (event: EvaluateEvent) => void | Promise<void>; dispose: () => Promise<void> }> {
  const agents = [{ id: "build", permissions: [{ action: "*", resource: "*", effect: "allow" }] }]
  const evaluateHooks: ((event: EvaluateEvent) => void | Promise<void>)[] = []
  const { handlers } = handlerDeps(new FakeJira())
  const context = {
    options: { access: "all", accounts: { work: {}, personal: {} } },
    agent: {
      async list() {
        return { data: agents }
      },
      async get() {
        return { data: { permissions: agents[0]?.permissions ?? [] } }
      },
      async transform(callback: (editor: { list(): readonly (typeof agents)[number][]; update(id: string, change: (agent: { permissions: unknown[] }) => void): void }) => void) {
        callback({
          list: () => agents,
          update: (id, change) => {
            const agent = agents.find((candidate) => candidate.id === id)
            if (agent !== undefined) change(agent)
          },
        })
        return { dispose: async () => {} }
      },
    },
    tool: {
      async transform(callback: (editor: { list(): readonly unknown[]; update(id: string, change: (tool: unknown) => void): void; namespace(values: unknown): void; add(tool: unknown): void }) => void) {
        callback({ list: () => [], update: () => {}, namespace: () => {}, add: () => {} })
        return { dispose: async () => {} }
      },
    },
    session: {
      async get() {
        return { agent: "build", permissions: [] }
      },
    },
    permission: {
      async hook(name: string, callback: (event: EvaluateEvent) => void | Promise<void>) {
        if (name === "evaluate") evaluateHooks.push(callback)
        return { dispose: async () => {} }
      },
      async assert() {},
      async list() {
        return []
      },
      async reply() {},
    },
    rpc: {
      async register() {
        return { events: { emit: async () => {} }, dispose: async () => {} }
      },
    },
  } as unknown as RegisterContext
  const allowance = allowanceFor(["work", "personal"])
  const registration = await register(context, manifest, handlers, {
    mcpGuard: allowance,
    classifyMcpCall,
    execution: { path: join(mkdtempSync(join(tmpdir(), "jira-raw-")), "execution.sqlite") },
  })
  expect(evaluateHooks.length).toBeGreaterThan(0)
  const evaluate = async (event: EvaluateEvent): Promise<void> => {
    for (const hook of evaluateHooks) await hook(event)
  }
  return { evaluate, dispose: registration.dispose }
}

const eventFor = (alias: string, tool: string, id: string, effect: "allow" | "deny" | "ask" = "allow"): EvaluateEvent => ({
  sessionID: "ses_test",
  action: actionFor(alias, tool),
  resources: ["*"],
  metadata: { input: {} },
  source: { type: "tool", messageID: "msg_test", id },
  effect,
})

const expectAsked = (event: EvaluateEvent): void => {
  expect(event.effect).toBe("ask")
  expect(event.metadata?.["required"]).toBe(true)
}

describe("the Jira shared action allowance", () => {
  test("a direct raw Jira action write asks every time", async () => {
    expect([...GUARDED_RAW_WRITES].sort()).toEqual([
      "addOrEditJiraIssueComment",
      "addOrEditJiraIssueWorklog",
      "createJiraIssue",
      "createJiraIssueLink",
      "deleteJiraIssue",
      "editJiraIssue",
      "transitionJiraIssue",
      "watchJiraIssue",
    ])
    const allowance = allowanceFor(["default", "work", "personal"])
    for (const alias of ["default", "work", "personal"]) {
      for (const tool of GUARDED_RAW_WRITES) {
        const route = allowance.routeFor(actionFor(alias, tool))
        expect(route).toBeDefined()
        expect(allowance.actions).toContain(actionFor(alias, tool))
      }
    }
    const { evaluate, dispose } = await hookHost()
    try {
      for (const alias of ["work", "personal"]) {
        for (const tool of GUARDED_RAW_WRITES) {
          const event = eventFor(alias, tool, "call_direct")
          await evaluate(event)
          expectAsked(event)
        }
      }
    } finally {
      await dispose()
    }
  })

  test("the guard ignores reads, non-action raw writes, plugin methods and unrelated tools", async () => {
    const { evaluate, dispose } = await hookHost()
    try {
      const untouched: EvaluateEvent[] = [
        eventFor("work", "getJiraIssue", "call_read", "allow"),
        eventFor("work", "manageJiraSprint", "call_raw_other", "allow"),
        { ...eventFor("work", "getJiraIssue", "call_commit"), action: "jira.commit_comment", effect: "ask" },
        { ...eventFor("work", "getJiraIssue", "call_plan"), action: "jira.plan_comment", effect: "allow" },
        { ...eventFor("work", "getJiraIssue", "call_other"), action: "linear_create_issue", effect: "ask" },
      ]
      for (const event of untouched) {
        const effect = event.effect
        await evaluate(event)
        expect(event.effect).toBe(effect)
      }
    } finally {
      await dispose()
    }
  })

  test("uploadAttachmentToJiraIssue and createJiraIssueRemoteIssueLink ask every time under an allow-all rule and make no call when declined", async () => {
    const ran: string[] = []
    const asks: { action: string; required?: unknown }[] = []
    const evaluateHooks: ((event: EvaluateEvent) => void | Promise<void>)[] = []
    const tools: { id: string; execute: (input: unknown, ctx: unknown) => Promise<unknown> }[] = [
      { id: actionFor("work", "uploadAttachmentToJiraIssue"), execute: async () => { ran.push("uploadAttachmentToJiraIssue"); return { output: { ok: true } } } },
      { id: actionFor("work", "createJiraIssueRemoteIssueLink"), execute: async () => { ran.push("createJiraIssueRemoteIssueLink"); return { output: { ok: true } } } },
      { id: actionFor("work", "manageJiraSprint"), execute: async () => { ran.push("manageJiraSprint"); return { output: { ok: true } } } },
    ]
    const agents = [{ id: "build", permissions: [{ action: "*", resource: "*", effect: "allow" }] }]
    const { handlers } = handlerDeps(new FakeJira())
    const context = {
      options: { access: "all", accounts: { work: {} } },
      agent: {
        list: async () => ({ data: agents }),
        get: async () => ({ data: { permissions: agents[0]?.permissions ?? [] } }),
        transform: async () => ({ dispose: async () => {} }),
      },
      tool: {
        list: async () => tools,
        register: async (def: (typeof tools)[number]) => { tools.push(def); return { dispose: async () => {} } },
        transform: async (callback: (editor: { list(): readonly (typeof tools)[number][]; update(id: string, change: (tool: (typeof tools)[number]) => void): void; namespace(values: unknown): void; add(tool: (typeof tools)[number]): void }) => void) => {
          callback({
            list: () => tools,
            update: (id, change) => {
              const target = tools.find((item) => item.id === id)
              if (target !== undefined) change(target)
            },
            namespace: () => {},
            add: (tool) => { tools.push(tool) },
          })
          return { dispose: async () => {} }
        },
      },
      session: {
        get: async () => ({ agent: "build", permissions: [] }),
      },
      permission: {
        hook: async (name: string, callback: (event: EvaluateEvent) => void | Promise<void>) => {
          if (name === "evaluate") evaluateHooks.push(callback)
          return { dispose: async () => {} }
        },
        assert: async (input: Omit<EvaluateEvent, "effect">) => {
          const event: EvaluateEvent = { ...input, effect: "allow" }
          for (const hook of evaluateHooks) await hook(event)
          if (event.effect === "deny") throw new Error(event.message ?? "Permission denied")
          if (event.effect === "ask") {
            asks.push({ action: event.action, required: event.metadata?.["required"] })
            throw new Error("User declined")
          }
        },
        list: async () => [],
        reply: async () => {},
      },
      rpc: {
        register: async () => ({ events: { emit: async () => {} }, dispose: async () => {} }),
      },
    } as unknown as RegisterContext
    const allowance = allowanceFor(["work"])
    const registration = await register(context, manifest, handlers, {
      mcpGuard: allowance,
      classifyMcpCall,
      execution: { path: join(mkdtempSync(join(tmpdir(), "jira-forced-")), "execution.sqlite") },
    })
    try {
      const callCtx = { sessionID: "example-ses-jira", agent: "build", messageID: "example-msg-1", id: "example-call-1", signal: new AbortController().signal, progress: async () => undefined }
      for (const name of ["uploadAttachmentToJiraIssue", "createJiraIssueRemoteIssueLink"]) {
        const action = actionFor("work", name)
        const tool = tools.find((item) => item.id === action)!
        await expect(tool.execute({ issueIdOrKey: "EXAMPLE-1" }, callCtx)).rejects.toThrow(/declined/)
        expect(asks.at(-1)).toEqual({ action, required: true })
        expect(ran).toEqual([])
      }
      const sprint = tools.find((item) => item.id === actionFor("work", "manageJiraSprint"))!
      await sprint.execute({ name: "example-sprint" }, callCtx)
      expect(ran).toEqual(["manageJiraSprint"])
    } finally {
      await registration.dispose()
    }
  })

  test("a matched inner call is allowed only for the dispatched tool id, and the allowance does not leak", async () => {
    const allowance = allowanceFor(["default", "work", "personal"])
    const expected = actionFor("work", "addOrEditJiraIssueComment")
    const release = allowance.dispatch("call_inner", expected)
    expect(allowance.allows("call_inner", expected)).toBe(true)
    expect(allowance.allows("call_inner", actionFor("work", "createJiraIssue"))).toBe(false)
    expect(allowance.allows("call_inner", actionFor("default", "addOrEditJiraIssueComment"))).toBe(false)
    release()
    expect(allowance.allows("call_inner", expected)).toBe(false)

    const { evaluate, dispose } = await hookHost()
    try {
      const allowed = eventFor("work", "addOrEditJiraIssueComment", "call_inner", "ask")
      const wrongTool = eventFor("work", "createJiraIssue", "call_inner")
      const wrongAlias = eventFor("personal", "addOrEditJiraIssueComment", "call_inner")
      const releaseHook = allowance.dispatch("call_inner", expected)
      await evaluate(allowed)
      await evaluate(wrongTool)
      await evaluate(wrongAlias)
      expect(allowed.effect).toBe("allow")
      expectAsked(wrongTool)
      expectAsked(wrongAlias)
      releaseHook()
      const after = eventFor("work", "addOrEditJiraIssueComment", "call_inner")
      await evaluate(after)
      expectAsked(after)
    } finally {
      await dispose()
    }
  })

  test("a commit runs its vendor tool under a fresh call_<uuid> id while the outer id is not covered", async () => {
    const allowance = allowanceFor(["work"])
    const action = actionFor("work", "addOrEditJiraIssueComment")
    let seen = ""
    let allowedDuring = false
    const context = {
      tool: {
        list: async () => [
          {
            id: action,
            execute: async (_input: unknown, callContext: { id?: string | undefined }) => {
              seen = callContext.id ?? ""
              allowedDuring = allowance.allows(seen, action)
              return { output: { ok: true } }
            },
          },
        ],
      },
      mcp: { list: async () => ({ data: [{ name: "jira-work", status: { status: "connected" } }] }) },
    } as unknown as Pick<Plugin.Context, "tool" | "mcp">
    const servers = new Map<string, ServerEntry>([["jira-work", { kind: "plugin" }]])
    const provider = createProvider(context, { aliases: ["work"], servers }, allowance)
    const call = { sessionID: "ses_1", agent: "build", messageID: "msg_1", id: "call_outer", signal: new AbortController().signal, progress: async () => undefined }
    await expect(provider.call("work", "addOrEditJiraIssueComment", { issueIdOrKey: "OPS-42", commentBody: "Ready" }, call as never)).resolves.toEqual({ ok: true })
    expect(seen).toMatch(/^call_[0-9a-f-]{36}$/)
    expect(seen).not.toBe("call_outer")
    expect(allowedDuring).toBe(true)
    expect(allowance.allows(seen, action)).toBe(false)
    expect(allowance.allows("call_outer", action)).toBe(false)
  })

  test("the manifest keeps action-backed rows asking, other raw writes by class, and no ask gap on own methods", () => {
    const checked = checkManifest(manifest)
    expect(checked.ok, checked.ok ? "" : checked.problems.join("; ")).toBe(true)
    for (const action of manifest.actions) {
      expect(manifest.methods[action.commit]?.effect, `${action.commit} asks`).toBe("ask")
      if (action.id === "jira.revoke") continue
      const tool = GUARDED_RAW_WRITES.find((name) => (manifest.methods[action.commit]?.operations ?? []).includes(name))
      expect(tool, `${action.id} names a guarded raw write`).toBeDefined()
      expect(manifest.methods[`mcp:${tool}`]?.effect, `${tool} raw tool asks on every direct call`).toBe("ask")
    }
    for (const [name, method] of Object.entries(manifest.methods)) {
      if (name.startsWith("mcp:")) {
        if (method.class === "read") expect(method.effect, `${name} read stays allowed`).toBeUndefined()
        else if (GUARDED_RAW_WRITES.includes(name.slice("mcp:".length))) expect(method.effect, `${name} is action-backed`).toBe("ask")
        else if (method.class === "write") expect(method.effect, `${name} non-action write follows its class`).toBeUndefined()
        else expect(method.effect, `${name} strict non-action raw tool asks`).toBe("ask")
        continue
      }
      if (method.commits !== undefined || name === "revoke" || name === "accounts_add" || name === "accounts_remove") expect(method.effect, `${name} asks`).toBe("ask")
      else expect(method.effect, `${name} has no unexpected effect`).toBeUndefined()
    }
  })
})
