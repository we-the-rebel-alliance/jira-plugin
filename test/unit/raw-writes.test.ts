// Allow-by-default permissions under plugin-contract v0.8.3: under `access: "all"` a passing session rule runs a
// declared tool without forcing a prompt; `ask-changes` asks for every mutating call; `read-only` denies them; and a
// typed commit's own fresh inner call id runs under its allowance without a second question.
import type { Plugin } from "@opencode/plugin"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { toolAction } from "@we-the-rebel-alliance/plugin-contract/access"
import { checkManifest } from "@we-the-rebel-alliance/plugin-contract/manifest"
import { createMcpActionAllowance, register, type RegisterContext } from "@we-the-rebel-alliance/plugin-contract/register"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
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
  manageJiraSprint: "jira.sprint-update",
  manageJiraProjectVersion: "jira.version-create",
}

const ACTION_BACKED_RAW_WRITES: readonly string[] = Object.keys(ROUTES)

const allowanceFor = (aliases: readonly string[]) =>
  createMcpActionAllowance({ plugin: manifest.plugin.name, aliases, manifest, routes: ROUTES })

interface EvaluateEvent {
  readonly sessionID: string
  readonly action: string
  readonly resources: readonly string[]
  readonly metadata?: Record<string, unknown> | undefined
  readonly source?: { readonly type?: string; readonly messageID?: string; readonly id?: string } | undefined
  effect: "allow" | "ask" | "deny"
  message?: string | undefined
}

async function hookHost(access: "all" | "ask-changes" | "read-only" = "all", permissions: readonly Record<string, string>[] = [{ action: "*", resource: "*", effect: "allow" }]) {
  const agents = [{ id: "build", permissions: [...permissions] }]
  const evaluateHooks: ((event: EvaluateEvent) => void | Promise<void>)[] = []
  const { handlers } = handlerDeps(new FakeJira())
  const context = {
    options: { access, accounts: { work: {}, personal: {} } },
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
  test("the allowance covers every action-backed raw tool for every alias", () => {
    expect([...ACTION_BACKED_RAW_WRITES].sort()).toEqual([
      "addOrEditJiraIssueComment",
      "addOrEditJiraIssueWorklog",
      "createJiraIssue",
      "createJiraIssueLink",
      "deleteJiraIssue",
      "editJiraIssue",
      "manageJiraProjectVersion",
      "manageJiraSprint",
      "transitionJiraIssue",
      "watchJiraIssue",
    ])
    const allowance = allowanceFor(["default", "work", "personal"])
    for (const alias of ["default", "work", "personal"]) {
      for (const tool of ACTION_BACKED_RAW_WRITES) {
        const route = allowance.routeFor(actionFor(alias, tool))
        expect(route).toBeDefined()
        expect(allowance.actions).toContain(actionFor(alias, tool))
      }
    }
  })

  test("under access all direct raw writes run without a forced question", async () => {
    const { evaluate, dispose } = await hookHost("all")
    try {
      for (const alias of ["work", "personal"]) {
        for (const tool of [...ACTION_BACKED_RAW_WRITES, "uploadAttachmentToJiraIssue", "createJiraIssueRemoteIssueLink"]) {
          const event = eventFor(alias, tool, "call_direct")
          await evaluate(event)
          expect(event.effect, `${alias}:${tool}`).toBe("allow")
        }
      }
    } finally {
      await dispose()
    }
  })

  test("under ask-changes every mutating raw tool asks with required metadata", async () => {
    const { evaluate, dispose } = await hookHost("ask-changes")
    try {
      for (const alias of ["work", "personal"]) {
        for (const tool of [...ACTION_BACKED_RAW_WRITES, "uploadAttachmentToJiraIssue", "createJiraIssueRemoteIssueLink"]) {
          const event = eventFor(alias, tool, "call_direct")
          await evaluate(event)
          expectAsked(event)
        }
      }
      const read = eventFor("work", "getJiraIssue", "call_read")
      await evaluate(read)
      expect(read.effect).toBe("allow")
    } finally {
      await dispose()
    }
  })

  test("under read-only a mutating raw tool is denied", async () => {
    const { evaluate, dispose } = await hookHost("read-only")
    try {
      const event = eventFor("work", "uploadAttachmentToJiraIssue", "call_readonly")
      await evaluate(event)
      expect(event.effect).toBe("deny")
    } finally {
      await dispose()
    }
  })

  test("the evaluate hook ignores unrelated tools and plugin methods", async () => {
    const { evaluate, dispose } = await hookHost("ask-changes")
    try {
      const untouched: EvaluateEvent[] = [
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

  test("a matched inner call is allowed only for the dispatched tool id, and the allowance does not leak", async () => {
    const allowance = allowanceFor(["default", "work", "personal"])
    const expected = actionFor("work", "addOrEditJiraIssueComment")
    const release = allowance.dispatch("call_inner", expected)
    expect(allowance.allows("call_inner", expected)).toBe(true)
    expect(allowance.allows("call_inner", actionFor("work", "createJiraIssue"))).toBe(false)
    expect(allowance.allows("call_inner", actionFor("default", "addOrEditJiraIssueComment"))).toBe(false)
    release()
    expect(allowance.allows("call_inner", expected)).toBe(false)

    const { evaluate, dispose } = await hookHost("ask-changes")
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

  test("the manifest validates and declares no ask effect under allow-by-default permissions", () => {
    const checked = checkManifest(manifest)
    expect(checked.ok, checked.ok ? "" : checked.problems.join("; ")).toBe(true)
    for (const [name, method] of Object.entries(manifest.methods)) {
      expect(method.effect, `${name} carries no stale ask`).toBeUndefined()
    }
  })
})
