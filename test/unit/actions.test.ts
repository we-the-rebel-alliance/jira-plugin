// The eight typed actions: each preview reads the signed-in account and Jira resources, resolves and binds one site,
// answers the exact call and names who it reaches, and writes nothing; each commit rechecks the binding, rebuilds the
// call from the plan's checked input, sends it through the provider once, and emits `changed` for the declared sources.
import type { Plugin } from "@opencode/plugin"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { register, RegisterError, type RegisterContext } from "@we-the-rebel-alliance/plugin-contract/register"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
import { createHandlers } from "../../src/handlers/index.ts"
import { createProvider } from "../../src/provider/atlassian.ts"
import { FakeJira } from "../support/fake-jira.ts"
import { handlerDeps, methodCall } from "../support/deps.ts"

/** One handler, as the test drives it: its input and the call the register builds. */
interface Handler {
  run(input: Readonly<Record<string, unknown>>, call: ReturnType<typeof methodCall>): Promise<unknown>
}

/** The one input per action, as a person would confirm it. */
const INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "jira.comment": { issue: "OPS-42", body: "The migration is ready for review." },
  "jira.issue-create": { project: "OPS", summary: "Rehearsal notes", type: "Task", description: "What we learned." },
  "jira.issue-update": { issue: "OPS-42", summary: "Queue migration notes, revised" },
  "jira.issue-transition": { issue: "OPS-42", transition: "Start Progress" },
  "jira.worklog-add": { issue: "OPS-42", time_spent: "2h 30m", started: "2026-11-25T09:00:00.000+0000", comment: "Rehearsal" },
  "jira.issue-link": { link_type: "Relates", inward: "OPS-42", outward: "OPS-43" },
  "jira.issue-watch": { issue: "OPS-42" },
  "jira.issue-delete": { issue: "OPS-42" },
  "jira.comment-update": { issue: "OPS-42", comment_id: "9001", body: "The migration is ready to ship." },
  "jira.issue-assign": { issue: "OPS-42", assignee: { name: "Ana Silva" } },
  "jira.sprint-update": { action: "update", sprint_id: 101, name: "Sprint 42", goal: "Ship the migration" },
  "jira.version-create": { project: "OPS", name: "1.2.0", release_date: "2026-12-15" },
}

/** Every action's id, in the manifest's order, without the revoke pair. */
const TYPED_ACTIONS = [
  "jira.comment",
  "jira.issue-create",
  "jira.issue-update",
  "jira.issue-transition",
  "jira.worklog-add",
  "jira.issue-link",
  "jira.issue-watch",
  "jira.issue-delete",
  "jira.comment-update",
  "jira.issue-assign",
  "jira.sprint-update",
  "jira.version-create",
] as const

/** A method's handler, by the name the manifest declares: a missing one is a failed expectation, never undefined. */
function methodOf(handlers: unknown, name: string): Handler {
  const found = (handlers as Record<string, Handler | undefined>)[name]
  if (found === undefined) throw new Error(`no handler ${name}`)
  return found
}

const refusal = async (promise: Promise<unknown>) => {
  const error = await promise.catch((cause: unknown) => cause)
  expect(error).toBeInstanceOf(RegisterError)
  return error as RegisterError
}

/** A preview answer: the account, the action, the site, binding, call, who it reaches and its trust. */
interface Preview {
  readonly method: string
  readonly output: {
    account: string
    action: string
    site: string
    binding: { accountId: string; profileSite?: string }
    call: { tool: string; input: Record<string, unknown> }
    input: Record<string, unknown>
    reaches: string
    trust: string
  }
  readonly changes: readonly string[]
  readonly cost: string
  readonly trust: string
}

describe("the action declarations", () => {
  test("every action has a preview and a commit that the manifest declares, and the table names all eight", async () => {
    expect(manifest.actions.map((action) => action.id)).toEqual([
      "jira.comment",
      "jira.issue-create",
      "jira.issue-update",
      "jira.issue-transition",
      "jira.worklog-add",
      "jira.issue-link",
      "jira.issue-watch",
      "jira.issue-delete",
      "jira.comment-update",
      "jira.issue-assign",
      "jira.sprint-update",
      "jira.version-create",
      "jira.revoke",
    ])
    const { handlers } = handlerDeps()
    for (const action of manifest.actions) {
      expect(typeof methodOf(handlers, action.preview).run, action.preview).toBe("function")
      expect(typeof methodOf(handlers, action.commit).run, action.commit).toBe("function")
      expect(action.preview).not.toBe(action.commit)
      expect(manifest.methods[action.preview]?.class, `${action.preview} is a read`).toBe("read")
      expect(manifest.methods[action.commit]?.commits, `${action.commit} commits ${action.preview}`).toBe(action.preview)
    }
  })

  test("the effects and class of each action are the ones the change reaches", () => {
    const byId = Object.fromEntries(manifest.actions.map((action) => [action.id, action]))
    const expectation: readonly (readonly [string, readonly string[], string, boolean])[] = [
      ["jira.comment", ["notify"], "send", false],
      ["jira.issue-create", ["notify"], "write", false],
      ["jira.issue-update", ["notify"], "write", false],
      ["jira.issue-transition", ["notify"], "write", false],
      ["jira.worklog-add", ["notify"], "write", false],
      ["jira.issue-link", ["notify"], "write", false],
      ["jira.issue-watch", ["local"], "write", false],
      ["jira.issue-delete", ["notify", "irreversible"], "delete", false],
      ["jira.comment-update", ["notify"], "send", false],
      ["jira.issue-assign", ["notify"], "write", false],
      ["jira.sprint-update", ["notify"], "write", false],
      ["jira.version-create", ["notify"], "write", false],
      ["jira.revoke", ["local"], "write", false],
    ]
    for (const [id, effects, klass, reversible] of expectation) {
      const action = byId[id]
      if (action === undefined) throw new Error(`no action ${id}`)
      expect(action.effects, `${id}'s effects`).toEqual(effects)
      expect(Object.hasOwn(action, "effect"), `${id} keeps no v1 effect field`).toBe(false)
      expect(manifest.methods[action.commit]?.class, `${id}'s commit class`).toBe(klass)
      expect(action.reversible, `${id}'s reversibility`).toBe(reversible)
      expect(action.undo, `${id} claims no undo action`).toBeUndefined()
    }
  })
})

describe("every preview", () => {
  for (const action of TYPED_ACTIONS) {
    test(`${action} resolves and binds the site and account with reads only, and writes nothing`, async () => {
      const declared = manifest.actions.find((entry) => entry.id === action)
      if (declared === undefined) throw new Error(`no action ${action}`)
      const fake = new FakeJira()
      const { handlers } = handlerDeps(fake, undefined, {}, [], undefined, action === "jira.issue-delete" ? "adopted" : "plugin")
      const preview = (await methodOf(handlers, declared.preview).run(INPUTS[action] ?? {}, methodCall("work"))) as Preview
      expect(preview.method).toBe(declared.commit)
      expect(preview.output.account).toBe("work")
      expect(preview.output.action).toBe(action)
      expect(preview.output.site).toBe("11111111-1111-4111-8111-111111111101")
      expect(preview.output.binding).toEqual({ accountId: "acc-work-ana", profileSite: "11111111-1111-4111-8111-111111111101" })
      expect(preview.output.call.input.cloudId).toBe("11111111-1111-4111-8111-111111111101")
      expect(preview.output.reaches.length).toBeGreaterThan(0)
      expect(preview.output.trust).toBe("untrusted")
      expect(preview.trust).toBe("untrusted")
      expect(preview.changes.length).toBeGreaterThan(0)
      expect(preview.cost.length).toBeGreaterThan(0)
      // The preview checks the signed-in account and the Jira resources (plus the item title for delete), and calls no write tool.
      expect(fake.calls.map((entry) => entry.tool)).toEqual(
        action === "jira.issue-delete"
          ? ["atlassianUserInfo", "getAccessibleAtlassianResources", "getJiraIssue"]
          : ["atlassianUserInfo", "getAccessibleAtlassianResources"],
      )
      expect(fake.calls.some((entry) => entry.tool === preview.output.call.tool)).toBe(false)
    })
  }

  test("every preview names the work item first, create names project and summary, and delete shows the title when read", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake, undefined, {}, [], undefined, "adopted")
    const expected: readonly [string, string][] = [
      ["jira.comment", "Comment on OPS-42 on Jira site 11111111-1111-4111-8111-111111111101."],
      ["jira.issue-create", 'Create in OPS: "Rehearsal notes" on Jira site 11111111-1111-4111-8111-111111111101.'],
      ["jira.issue-update", "Edit OPS-42 on Jira site 11111111-1111-4111-8111-111111111101."],
      ["jira.issue-transition", "Move OPS-42 to Start Progress on Jira site 11111111-1111-4111-8111-111111111101."],
      ["jira.worklog-add", "Log time on OPS-42 (2h 30m) on Jira site 11111111-1111-4111-8111-111111111101."],
      ["jira.issue-link", "Link OPS-42 and OPS-43 (Relates) on Jira site 11111111-1111-4111-8111-111111111101."],
      ["jira.issue-watch", "Watch OPS-42 on Jira site 11111111-1111-4111-8111-111111111101."],
      ["jira.issue-delete", 'Delete OPS-42 ("'],
      ["jira.comment-update", "Update comment 9001 on OPS-42 on Jira site 11111111-1111-4111-8111-111111111101."],
      ["jira.issue-assign", "Assign OPS-42 on Jira site 11111111-1111-4111-8111-111111111101."],
      ["jira.sprint-update", 'Sprint update on sprint 101 "Sprint 42" on Jira site 11111111-1111-4111-8111-111111111101.'],
      ["jira.version-create", 'Create version "1.2.0" in OPS on Jira site 11111111-1111-4111-8111-111111111101.'],
    ]
    for (const [action, prefix] of expected) {
      const declared = manifest.actions.find((entry) => entry.id === action)!
      const preview = (await methodOf(handlers, declared.preview).run(INPUTS[action] ?? {}, methodCall("work"))) as Preview
      if (action === "jira.issue-delete") {
        expect(preview.changes[0]).toMatch(/^Delete OPS-42 \("[^"]+"\) on Jira site 11111111-1111-4111-8111-111111111101\.$/)
      } else {
        expect(preview.changes[0], action).toBe(prefix)
      }
    }
    const unwatch = (await methodOf(handlers, "plan_issue_watch").run({ issue: "OPS-42", unwatch: true }, methodCall("work"))) as Preview
    expect(unwatch.changes[0]).toBe("Unwatch OPS-42 on Jira site 11111111-1111-4111-8111-111111111101.")

    const missingTitleFake = new FakeJira()
    const { deps } = handlerDeps(missingTitleFake, undefined, {}, [], undefined, "adopted")
    const executors = missingTitleFake.executors().map((executor) =>
      executor.id === "jira-work_getJiraIssue"
        ? {
            ...executor,
            execute: async () => {
              throw new Error("cannot read issue")
            },
          }
        : executor,
    )
    const ctx = {
      tool: { list: async () => executors },
      mcp: { list: async () => missingTitleFake.mcpList() },
    } as unknown as Pick<Plugin.Context, "tool" | "mcp">
    const servers = new Map([
      ["jira-work", { kind: "adopted" as const }],
      ["jira-personal", { kind: "adopted" as const }],
    ])
    const fallbackHandlers = createHandlers({ ...deps, servers, provider: createProvider(ctx, { aliases: ["work", "personal"], servers }) })
    const withoutTitle = (await methodOf(fallbackHandlers, "plan_issue_delete").run({ issue: "OPS-42" }, methodCall("work"))) as Preview
    expect(withoutTitle.changes[0]).toBe("Delete OPS-42 on Jira site 11111111-1111-4111-8111-111111111101.")
  })
})

describe("every commit", () => {
  for (const action of TYPED_ACTIONS) {
    test(`${action} rechecks the binding, sends the planned call once and nudges the sources it declares`, async () => {
      const declared = manifest.actions.find((entry) => entry.id === action)
      if (declared === undefined) throw new Error(`no action ${action}`)
      const fake = new FakeJira()
      const { handlers } = handlerDeps(fake, undefined, {}, [], undefined, action === "jira.issue-delete" ? "adopted" : "plugin")
      const preview = (await methodOf(handlers, declared.preview).run(INPUTS[action] ?? {}, methodCall("work"))) as Preview
      const emitted: { event: string; data: unknown }[] = []
      const call = methodCall("work", { plan: preview })
      const bus = { name: "jira", emit: async (event: string, data: unknown) => { emitted.push({ event, data }); return { ok: true as const } } }
      const writesBefore = () => fake.calls.filter((entry) => entry.tool === preview.output.call.tool)
      expect(writesBefore()).toHaveLength(0)
      const answer = (await methodOf(handlers, declared.commit).run({ planId: "plan_test" }, { ...call, bus })) as { output: { action: string; tool: string; result: unknown; trust: string }; trust: string }
      expect(answer.output.action).toBe(action)
      expect(answer.output.trust).toBe("untrusted")
      expect(answer.trust).toBe("untrusted")
      // One vendor write call, with exactly the call the preview named, after the two binding reads.
      const writeCalls = writesBefore()
      expect(writeCalls).toHaveLength(1)
      expect(writeCalls[0]?.tool).toBe(answer.output.tool)
      expect(writeCalls[0]?.tool).toBe(preview.output.call.tool)
      expect(writeCalls[0]?.input).toEqual(preview.output.call.input)
      expect(writeCalls[0]?.input.cloudId).toBe("11111111-1111-4111-8111-111111111101")
      expect(fake.calls.map((entry) => entry.tool)).toEqual([
        "atlassianUserInfo",
        "getAccessibleAtlassianResources",
        ...(action === "jira.issue-delete" ? ["getJiraIssue"] : []),
        "atlassianUserInfo",
        "getAccessibleAtlassianResources",
        preview.output.call.tool,
      ])
      expect(emitted).toEqual(
        (declared.appliesTo?.sources ?? []).map((source) => ({ event: "changed", data: { capability: source, account: "work", reason: "write" } })),
      )
    })
  }

  test("jira.issue-transition accepts status (its card promptField) and sends targetStatus.name", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const preview = (await methodOf(handlers, "plan_issue_transition").run({ issue: "OPS-42", status: "In Progress" }, methodCall("work"))) as Preview
    expect(preview.output.input).toEqual({ issue: "OPS-42", status: "In Progress" })
    expect(preview.output.call).toEqual({
      tool: "transitionJiraIssue",
      input: { issueIdOrKey: "OPS-42", targetStatus: { name: "In Progress" }, cloudId: "11111111-1111-4111-8111-111111111101" },
    })
    expect(preview.changes[0]).toBe("Move OPS-42 to In Progress on Jira site 11111111-1111-4111-8111-111111111101.")
    const emitted: { event: string; data: unknown }[] = []
    const bus = { name: "jira", emit: async (event: string, data: unknown) => { emitted.push({ event, data }); return { ok: true as const } } }
    const answer = (await methodOf(handlers, "commit_issue_transition").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus })) as { output: { tool: string }; trust: string }
    expect(answer.output.tool).toBe("transitionJiraIssue")
    expect(answer.trust).toBe("untrusted")
    expect(fake.calls.find((entry) => entry.tool === "transitionJiraIssue")?.input).toEqual({
      issueIdOrKey: "OPS-42",
      targetStatus: { name: "In Progress" },
      cloudId: "11111111-1111-4111-8111-111111111101",
    })
    expect(emitted).toEqual([
      { event: "changed", data: { capability: "jira.activity", account: "work", reason: "write" } },
      { event: "changed", data: { capability: "jira.issues", account: "work", reason: "write" } },
    ])
  })

  test("jira.issue-watch commits unpatch: a plan with unwatch true sends watchJiraIssue { action: \"unwatch\" }", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const preview = (await methodOf(handlers, "plan_issue_watch").run({ issue: "OPS-42", unwatch: true }, methodCall("work"))) as Preview
    expect(preview.output.input).toEqual({ issue: "OPS-42", unwatch: true })
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    const answer = (await methodOf(handlers, "commit_issue_watch").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus })) as { output: { tool: string }; trust: string }
    expect(answer.output.tool).toBe("watchJiraIssue")
    expect(answer.trust).toBe("untrusted")
    const write = fake.calls.find((entry) => entry.tool === "watchJiraIssue")
    expect(write?.input).toEqual({ issueIdOrKey: "OPS-42", action: "unwatch", cloudId: "11111111-1111-4111-8111-111111111101" })
  })

  test("jira.issue-watch without unwatch watches, and a non-boolean unwatch is refused", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const preview = (await methodOf(handlers, "plan_issue_watch").run({ issue: "OPS-42" }, methodCall("work"))) as Preview
    expect(preview.output.input).toEqual({ issue: "OPS-42", unwatch: false })
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    await methodOf(handlers, "commit_issue_watch").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus })
    const write = fake.calls.find((entry) => entry.tool === "watchJiraIssue")
    expect(write?.input).toEqual({ issueIdOrKey: "OPS-42", action: "watch", cloudId: "11111111-1111-4111-8111-111111111101" })
    const error = await refusal(methodOf(handlers, "plan_issue_watch").run({ issue: "OPS-42", unwatch: "yes" }, methodCall("work")))
    expect(error.refusal.message).toContain("unwatch must be true or false")
  })

  test("a commit refuses a plan another action answered", async () => {
    const { handlers } = handlerDeps()
    const comment = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    const error = await refusal(methodOf(handlers, "commit_issue_create").run({ planId: "plan_test" }, methodCall("work", { plan: comment })))
    expect(error.refusal.code).toBe("PLAN_INVALID")
  })

  test("a commit refuses a plan made for another account", async () => {
    const { handlers } = handlerDeps()
    const comment = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    const error = await refusal(methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, methodCall("personal", { plan: comment })))
    expect(error.refusal.code).toBe("ACCOUNT_MISMATCH")
  })

  test("jira.issue-delete preview refuses on a pinned sign-in before any provider call, with guidance", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const error = await refusal(methodOf(handlers, "plan_issue_delete").run(INPUTS["jira.issue-delete"] ?? {}, methodCall("work")))
    expect(error.refusal.code).toBe("UNAVAILABLE")
    expect(error.refusal.message).toContain("pinned Jira sign-in for work")
    expect(error.refusal.message).toContain("deleteJiraIssue")
    expect(error.refusal.next).toContain("mcp.servers.jira-work")
    expect(fake.calls).toEqual([])
  })

  test("a delete plan from a wider adopted sign-in is refused on a pinned entry before any read or write", async () => {
    const adoptedFake = new FakeJira()
    const adopted = handlerDeps(adoptedFake, undefined, {}, [], undefined, "adopted")
    const preview = (await methodOf(adopted.handlers, "plan_issue_delete").run(INPUTS["jira.issue-delete"] ?? {}, methodCall("work"))) as Preview
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const error = await refusal(methodOf(handlers, "commit_issue_delete").run({ planId: "plan_test" }, methodCall("work", { plan: preview })))
    expect(error.refusal.code).toBe("UNAVAILABLE")
    expect(error.refusal.message).toContain("deleteJiraIssue")
    expect(fake.calls).toEqual([])
  })

  test("a typed commit whose nested vendor call is denied answers PERMISSION_DENIED and emits no changed", async () => {
    const fake = new FakeJira()
    const { deps } = handlerDeps(fake)
    const denied = Object.assign(new Error("Permission denied: jira-work_addOrEditJiraIssueComment"), {
      _tag: "Tool.Error",
      error: { _tag: "Permission.BlockedError", message: "Permission denied: jira-work_addOrEditJiraIssueComment" },
    })
    const executors = fake.executors().map((executor) =>
      executor.id === "jira-work_addOrEditJiraIssueComment"
        ? {
            ...executor,
            execute: async () => {
              throw denied
            },
          }
        : executor,
    )
    const ctx = {
      tool: { list: async () => executors },
      mcp: { list: async () => fake.mcpList() },
    } as unknown as Pick<Plugin.Context, "tool" | "mcp">
    const servers = new Map([
      ["jira-work", { kind: "plugin" as const }],
      ["jira-personal", { kind: "plugin" as const }],
    ])
    const handlers = createHandlers({
      ...deps,
      servers,
      provider: createProvider(ctx, { aliases: ["work", "personal"], servers }),
    })
    const preview = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    const emitted: unknown[] = []
    const bus = { name: "jira", emit: async (event: string, data: unknown) => { emitted.push({ event, data }); return { ok: true as const } } }
    const error = await refusal(methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus }))
    expect(error.refusal.code).toBe("PERMISSION_DENIED")
    expect(error.refusal.message).toContain("nested addOrEditJiraIssueComment")
    expect(error.refusal.next).toContain("Do not ask again")
    expect(emitted).toEqual([])
  })

  test("a commit refuses a plan whose stored call was changed after preview", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const comment = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    const tampered = { ...comment, output: { ...comment.output, call: { tool: "deleteJiraIssue", input: { issueIdOrKey: "OPS-43", cloudId: "11111111-1111-4111-8111-111111111101" } } } }
    fake.calls.length = 0
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    const error = await refusal(methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, { ...methodCall("work", { plan: tampered }), bus }))
    expect(error.refusal.code).toBe("PLAN_INVALID")
    expect(error.refusal.message).toContain("does not match its checked input")
    expect(fake.calls).toEqual([])
  })

  test("a commit refuses a plan whose project changed after preview", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const preview = (await methodOf(handlers, "plan_issue_create").run(INPUTS["jira.issue-create"] ?? {}, methodCall("work"))) as Preview
    const tampered = { ...preview, output: { ...preview.output, input: { ...preview.output.input, project: "OTHER" } } }
    fake.calls.length = 0
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    const error = await refusal(methodOf(handlers, "commit_issue_create").run({ planId: "plan_test" }, { ...methodCall("work", { plan: tampered }), bus }))
    expect(error.refusal.code).toBe("PLAN_INVALID")
    expect(error.refusal.message).toContain("target or values changed")
    expect(fake.calls).toEqual([])
  })

  test("a commit whose Jira transition is declined reports UNAVAILABLE once and emits no nudge", async () => {
    const { deps, handlers } = handlerDeps()
    let transitionCalls = 0
    const base = deps.provider
    const declining = createHandlers({
      ...deps,
      provider: {
        ...base,
        call: async (alias, tool, input, context) => {
          if (tool === "transitionJiraIssue") {
            transitionCalls++
            const { ProviderError } = await import("../../src/provider/atlassian.ts")
            throw new ProviderError("UNAVAILABLE", "Atlassian's transitionJiraIssue failed: the transition was declined", "Run /jira, then call it again.")
          }
          return base.call(alias, tool, input, context)
        },
      },
    })
    const preview = await methodOf(declining, "plan_issue_transition").run(INPUTS["jira.issue-transition"] ?? {}, methodCall("work"))
    expect(transitionCalls).toBe(0)
    const emitted: unknown[] = []
    const bus = { name: "jira", emit: async (event: string, data: unknown) => { emitted.push({ event, data }); return { ok: true as const } } }
    const error = await refusal(methodOf(declining, "commit_issue_transition").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus }))
    expect(error.refusal.code).toBe("UNAVAILABLE")
    expect(transitionCalls).toBe(1)
    expect(emitted).toEqual([])
  })

  test("commit_issue_transition makes no Jira call and emits no changed event when the person declines", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake, { access: "ask-changes", accounts: { work: {} } })
    let rpcHandlers: Record<string, (req: unknown, ctx: unknown) => Promise<unknown>> = {}
    const emitted: unknown[] = []
    const asks: { action: string; required?: unknown }[] = []
    const agents = [{ id: "build", permissions: [{ action: "*", resource: "*", effect: "allow" }] }]
    const evaluateHooks: ((event: { action: string; metadata?: Record<string, unknown>; effect: "allow" | "deny" | "ask"; message?: string }) => void | Promise<void>)[] = []
    const context = {
      options: { access: "ask-changes", accounts: { work: {} } },
      agent: {
        list: async () => ({ data: agents }),
        get: async () => ({ data: { permissions: agents[0]?.permissions ?? [] } }),
        transform: async () => ({ dispose: async () => {} }),
      },
      tool: {
        transform: async (callback: (editor: { list(): readonly unknown[]; update(): void; namespace(): void; add(): void }) => void) => {
          callback({ list: () => [], update: () => {}, namespace: () => {}, add: () => {} })
          return { dispose: async () => {} }
        },
      },
      session: { get: async () => ({ agent: "build", permissions: [] }) },
      permission: {
        hook: async (name: string, callback: (typeof evaluateHooks)[number]) => {
          if (name === "evaluate") evaluateHooks.push(callback)
          return { dispose: async () => {} }
        },
        assert: async (input: { action: string; metadata?: Record<string, unknown> }) => {
          const event: { action: string; metadata?: Record<string, unknown>; effect: "allow" | "deny" | "ask"; message?: string } = { ...input, effect: "allow" }
          for (const hook of evaluateHooks) await hook(event)
          if (event.effect === "ask" || event.metadata?.["required"] === true) {
            asks.push({ action: event.action, required: event.metadata?.["required"] })
            throw new Error("User declined")
          }
        },
        list: async () => [],
        reply: async () => {},
      },
      rpc: {
        register: async (_def: unknown, table: Record<string, (req: unknown, ctx: unknown) => Promise<unknown>>) => {
          rpcHandlers = table
          return { events: { emit: async (event: string, data: unknown) => { emitted.push({ event, data }) } }, dispose: async () => {} }
        },
      },
    } as unknown as RegisterContext
    const registration = await register(context, manifest, handlers, {
      execution: { path: join(mkdtempSync(join(tmpdir(), "jira-decline-")), "execution.sqlite") },
    })
    const call = async (method: string, input: unknown) =>
      rpcHandlers[method]!(
        { sessionID: "example-ses-jira", input },
        {
          signal: new AbortController().signal,
          error: (_t: string, msg: string, data: unknown) => {
            throw Object.assign(new Error(msg), { data })
          },
        },
      )
    try {
      const planned = (await call("plan_issue_transition", { account: "work", site: "11111111-1111-4111-8111-111111111101", ...INPUTS["jira.issue-transition"] })) as { planId: string }
      const before = fake.calls.filter((entry) => entry.tool === "transitionJiraIssue").length
      await expect(call("commit_issue_transition", { planId: planned.planId })).rejects.toThrow(/declined/)
      expect(asks.at(-1)?.action).toBe("jira.commit_issue_transition")
      expect(asks.at(-1)?.required).toBe(true)
      expect(fake.calls.filter((entry) => entry.tool === "transitionJiraIssue")).toHaveLength(before)
      expect(emitted.filter((entry) => (entry as { event?: string }).event === "changed")).toEqual([])
    } finally {
      await registration.dispose()
    }
  })

  test("a preview with no site resolves the only site the sign-in reaches and the commit rechecks it", async () => {
    const fake = new FakeJira()
    fake.set("work", {
      person: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      sites: [{ cloudId: "cloud-only", url: "https://acme-only.atlassian.net", issues: [] }],
    })
    const options = { access: "all", accounts: { work: {}, personal: {} } }
    const { handlers } = handlerDeps(fake, options)
    const preview = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    expect(preview.output.site).toBe("cloud-only")
    expect(preview.output.binding).toEqual({ accountId: "acc-work-ana" })
    expect(preview.output.call.input.cloudId).toBe("cloud-only")
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    await methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus })
    const writes = fake.calls.filter((entry) => entry.tool === "addOrEditJiraIssueComment")
    expect(writes).toHaveLength(1)
    expect(writes[0]?.input.cloudId).toBe("cloud-only")
  })

  test("a preview with no site and several reached sites refuses before any write, listing them", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake, { access: "all", accounts: { work: {}, personal: {} } })
    const error = await refusal(methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work")))
    expect(error.refusal.code).toBe("INPUT_INVALID")
    expect(error.refusal.next).toContain("11111111-1111-4111-8111-111111111101")
    expect(error.refusal.next).toContain("11111111-1111-4111-8111-111111111102")
    expect(fake.calls.filter((entry) => entry.tool === "addOrEditJiraIssueComment")).toEqual([])
  })

  test("a preview accepts a site identified by the actual Jira work scopes and ignores another product", async () => {
    const fake = new FakeJira()
    fake.set("work", {
      person: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      sites: [
        { cloudId: "33333333-3333-4333-8333-333333333301", url: "https://acme-work-scope.atlassian.net", scopes: ["read:jira-work", "write:jira-work", "read:jira-user"], issues: [] },
        { cloudId: "cloud-other", url: "https://acme-other.atlassian.net", products: ["confluence"], issues: [] },
      ],
    })
    const { handlers } = handlerDeps(fake, { access: "all", accounts: { work: { site: "33333333-3333-4333-8333-333333333301" }, personal: {} } })
    const preview = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    expect(preview.output.site).toBe("33333333-3333-4333-8333-333333333301")
    fake.set("work", {
      person: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      sites: [{ cloudId: "33333333-3333-4333-8333-333333333301", url: "https://acme-work-scope.atlassian.net", products: ["confluence"], issues: [] }],
    })
    const refused = await refusal(methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work")))
    expect(refused.refusal.code).toBe("OPTIONS_INVALID")
    expect(fake.calls.filter((entry) => entry.tool === "addOrEditJiraIssueComment")).toEqual([])
  })

  test("a commit refuses when the site profile changed after preview", async () => {
    const fake = new FakeJira()
    const options = { access: "all", accounts: { work: { site: "11111111-1111-4111-8111-111111111101" }, personal: {} } }
    const { handlers } = handlerDeps(fake, options)
    const preview = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    const accounts = options.accounts as Record<string, { site?: string }>
    accounts.work = { site: "11111111-1111-4111-8111-111111111102" }
    const error = await refusal(methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus }))
    expect(error.refusal.code).toBe("PLAN_INVALID")
    expect(error.refusal.message).toContain("site profile changed")
    expect(fake.calls.filter((entry) => entry.tool === "addOrEditJiraIssueComment")).toHaveLength(0)
  })

  test("a commit refuses when the signed-in account changed after preview", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const preview = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    fake.set("work", {
      person: { accountId: "acc-work-other", displayName: "Other Person" },
      sites: [{ cloudId: "11111111-1111-4111-8111-111111111101", url: "https://acme-work.atlassian.net", issues: [] }],
    })
    const error = await refusal(methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus }))
    expect(error.refusal.code).toBe("ACCOUNT_MISMATCH")
    expect(fake.calls.filter((entry) => entry.tool === "addOrEditJiraIssueComment")).toHaveLength(0)
  })

  test("a commit refuses when the planned site is no longer a Jira site the account reaches", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const preview = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    fake.set("work", {
      person: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      sites: [{ cloudId: "11111111-1111-4111-8111-111111111102", url: "https://ops-work.atlassian.net", issues: [] }],
    })
    const error = await refusal(methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus }))
    expect(error.refusal.code).toBe("PLAN_INVALID")
    expect(error.refusal.message).toContain("not a Jira site")
    expect(fake.calls.filter((entry) => entry.tool === "addOrEditJiraIssueComment")).toHaveLength(0)
  })
})

describe("the action input checks", () => {
  const cases: readonly (readonly [string, Readonly<Record<string, unknown>>, string])[] = [
    ["jira.comment", { issue: "OPS-42" }, "body must be a non-empty string"],
    ["jira.comment", { issue: "not a key", body: "text" }, "is not a Jira issue key"],
    ["jira.comment", { issue: "OPS-42", body: "text", site: "not a cloud id!" }, "is not a Jira cloud id"],
    ["jira.issue-create", { project: "OPS", summary: "One" }, "type must be a non-empty string"],
    ["jira.issue-update", { issue: "OPS-42" }, "names no field to change"],
    ["jira.issue-transition", { issue: "OPS-42" }, "names neither a transition nor a status"],
    ["jira.issue-transition", { issue: "OPS-42", transition: "Start", status: "Done" }, "names both a transition and a status"],
    ["jira.worklog-add", { issue: "OPS-42", time_spent: "a while" }, "is not a Jira duration"],
    ["jira.worklog-add", { issue: "OPS-42", time_spent: "2h", started: "yesterday" }, "is not an ISO 8601 time"],
    ["jira.issue-link", { link_type: "Relates", inward: "OPS-42", outward: "OPS-42" }, "cannot link to itself"],
    ["jira.issue-link", { link_type: "?", inward: "OPS-42", outward: "OPS-43" }, "is not a Jira link type name"],
    ["jira.comment", { issue: "OPS-42", body: "text", format: "xml" }, "is not markdown or html"],
    ["jira.comment", { issue: "OPS-42", body: " \t " }, "body is blank"],
    ["jira.issue-create", { project: "OPS", summary: "   ", type: "Task" }, "summary is blank"],
    ["jira.issue-create", { project: "OPS", summary: "One", type: "Task", parent: "not a key" }, "parent"],
    ["jira.comment-update", { issue: "OPS-42", body: "text" }, "comment_id must be a non-empty string"],
    ["jira.issue-assign", { issue: "OPS-42" }, "names neither an assignee nor unassign"],
    ["jira.issue-assign", { issue: "OPS-42", assignee: { name: "Ana" }, unassign: true }, "names both an assignee and unassign"],
    ["jira.sprint-update", { action: "create", name: "Sprint" }, "create requires board_id"],
    ["jira.sprint-update", { action: "start" }, "start requires sprint_id"],
    ["jira.sprint-update", { action: "addIssues", sprint_id: 1 }, "addIssues requires issues"],
    ["jira.sprint-update", { action: "update", sprint_id: 1, start_date: "tomorrow" }, "is not an ISO 8601 time"],
    ["jira.version-create", { project: "OPS", name: "1.0", release_date: "15/12/2026" }, "is not a yyyy-mm-dd date"],
  ]
  for (const [id, input, message] of cases) {
    test(`${id} refuses ${message}`, async () => {
      const declared = manifest.actions.find((entry) => entry.id === id)
      if (declared === undefined) throw new Error(`no action ${id}`)
      const { handlers } = handlerDeps()
      const error = await refusal(methodOf(handlers, declared.preview).run(input, methodCall("work")))
      expect(error.refusal.code).toBe("INPUT_INVALID")
      expect(error.refusal.message).toContain(message)
    })
  }

  test("the fields of an update take one selector and one value", async () => {
    const { handlers } = handlerDeps()
    const cases: readonly [Readonly<Record<string, unknown>>, string][] = [
      [{ issue: "OPS-42", fields: [] }, "must be a non-empty list"],
      [{ issue: "OPS-42", fields: [{ value: 3 }] }, "names no field"],
      [{ issue: "OPS-42", fields: [{ id: "x", name: "y", value: 3 }] }, "names no field, or names two"],
      [{ issue: "OPS-42", fields: [{ name: "Effort" }] }, "carries no value"],
    ]
    for (const [input, message] of cases) {
      const error = await refusal(methodOf(handlers, "plan_issue_update").run(input, methodCall("work")))
      expect(error.refusal.message).toContain(message)
    }
    const ok = (await methodOf(handlers, "plan_issue_update").run({ issue: "OPS-42", fields: [{ name: "Effort", value: 3 }, { id: "customfield_10099", value: null }] }, methodCall("work"))) as Preview
    expect(ok.output.call.input.fields).toEqual([{ name: "Effort", value: 3 }, { id: "customfield_10099", value: null }])
  })

  test("the assignee takes one of an id or a name, never both", async () => {
    const { handlers } = handlerDeps()
    const both = await refusal(methodOf(handlers, "plan_issue_update").run({ issue: "OPS-42", assignee: { id: "acc-1", name: "Ana" } }, methodCall("work")))
    expect(both.refusal.message).toContain("names both an id and a name")
    const empty = await refusal(methodOf(handlers, "plan_issue_update").run({ issue: "OPS-42", assignee: {} }, methodCall("work")))
    expect(empty.refusal.message).toContain("names no person")
    const ok = (await methodOf(handlers, "plan_issue_update").run({ issue: "OPS-42", assignee: { name: "Ana Silva" } }, methodCall("work"))) as Preview
    expect(ok.output.call.input.assignee).toEqual({ name: "Ana Silva" })
  })

  test("a whitespace-only site is refused, and a malformed configured site is OPTIONS_INVALID", async () => {
    const { handlers } = handlerDeps()
    const blank = await refusal(methodOf(handlers, "plan_comment").run({ issue: "OPS-42", body: "text", site: "   " }, methodCall("work")))
    expect(blank.refusal.code).toBe("INPUT_INVALID")
    expect(blank.refusal.message).toContain("site is blank")
    const badOptions = { access: "all", accounts: { work: { site: "11111111-1111-4111-8111-111111111101" }, personal: {} } }
    const bad = handlerDeps(new FakeJira(), badOptions)
    badOptions.accounts.work.site = "not a cloud id!"
    const configured = await refusal(methodOf(bad.handlers, "plan_comment").run({ issue: "OPS-42", body: "text" }, methodCall("work")))
    expect(configured.refusal.code).toBe("OPTIONS_INVALID")
  })

  test("a plan with a malformed site is refused rather than falling back to the only site", async () => {
    const { handlers } = handlerDeps()
    const preview = (await methodOf(handlers, "plan_comment").run({ issue: "OPS-42", body: "text" }, methodCall("work"))) as Preview
    const tampered = { ...preview, output: { ...preview.output, site: "not a cloud id!" } }
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    const error = await refusal(methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, { ...methodCall("work", { plan: tampered }), bus }))
    expect(error.refusal.code).toBe("PLAN_INVALID")
    expect(error.refusal.message).toContain("is not a Jira cloud id")
  })

  test("the labels of a create are a list of texts", async () => {
    const { handlers } = handlerDeps()
    const error = await refusal(methodOf(handlers, "plan_issue_create").run({ project: "OPS", summary: "One", type: "Task", labels: [1] }, methodCall("work")))
    expect(error.refusal.message).toContain("is not a text")
    const ok = (await methodOf(handlers, "plan_issue_create").run({ project: "OPS", summary: "One", type: "Task", labels: ["bug"] }, methodCall("work"))) as Preview
    expect(ok.output.call.input.labels).toEqual(["bug"])
  })
})


test("the new action mappings send the fields their vendor tools declare", async () => {
  const { handlers } = handlerDeps()
  const assign = (await methodOf(handlers, "plan_issue_assign").run({ issue: "OPS-42", assignee: { id: "acc-1" } }, methodCall("work"))) as Preview
  expect(assign.output.call).toEqual({
    tool: "editJiraIssue",
    input: { issueIdOrKey: "OPS-42", fields: { assignee: { accountId: "acc-1" } }, cloudId: "11111111-1111-4111-8111-111111111101" },
  })
  const unassign = (await methodOf(handlers, "plan_issue_assign").run({ issue: "OPS-42", unassign: true }, methodCall("work"))) as Preview
  expect(unassign.output.call.input).toEqual({ issueIdOrKey: "OPS-42", fields: { assignee: null }, cloudId: "11111111-1111-4111-8111-111111111101" })
  const commentUpdate = (await methodOf(handlers, "plan_comment_update").run(INPUTS["jira.comment-update"] ?? {}, methodCall("work"))) as Preview
  expect(commentUpdate.output.call).toEqual({
    tool: "addOrEditJiraIssueComment",
    input: { issueIdOrKey: "OPS-42", commentId: "9001", commentBody: "The migration is ready to ship.", cloudId: "11111111-1111-4111-8111-111111111101" },
  })
  const sprint = (await methodOf(handlers, "plan_sprint_update").run({ action: "addIssues", sprint_id: 101, issues: ["OPS-42"], story_points: { "OPS-42": 3 } }, methodCall("work"))) as Preview
  expect(sprint.output.call).toEqual({
    tool: "manageJiraSprint",
    input: { action: "addIssues", sprintId: 101, issueIdsOrKeys: ["OPS-42"], storyPoints: { "OPS-42": 3 }, cloudId: "11111111-1111-4111-8111-111111111101" },
  })
  const version = (await methodOf(handlers, "plan_version_create").run(INPUTS["jira.version-create"] ?? {}, methodCall("work"))) as Preview
  expect(version.output.call).toEqual({
    tool: "manageJiraProjectVersion",
    input: { action: "create", projectIdOrKey: "OPS", name: "1.2.0", releaseDate: "2026-12-15", cloudId: "11111111-1111-4111-8111-111111111101" },
  })
})

function expectTitles(schema: unknown, path: string): number {
  if (typeof schema !== "object" || schema === null || Array.isArray(schema)) return 0
  const record = schema as Record<string, unknown>
  let count = 0
  const properties = record["properties"]
  if (typeof properties === "object" && properties !== null && !Array.isArray(properties)) {
    for (const [key, property] of Object.entries(properties as Record<string, unknown>)) {
      expect(typeof (property as { title?: unknown }).title === "string" && String((property as { title?: unknown }).title).trim() !== "", `${path}.${key} has no title`).toBe(true)
      count += 1 + expectTitles(property, `${path}.${key}`)
    }
  }
  for (const key of ["items", "additionalProperties"]) count += expectTitles(record[key], `${path}.${key}`)
  return count
}

test("an action's own input schema titles every rendered field, including nested fields", () => {
  for (const action of manifest.actions) {
    if (action.id === "jira.revoke") continue
    expect(expectTitles(action.input, `${action.id}.input`), `${action.id} has no titled fields`).toBeGreaterThan(0)
  }
})
