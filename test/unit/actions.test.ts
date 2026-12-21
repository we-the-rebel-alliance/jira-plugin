// The eight typed actions: each preview answers the exact call and names who it reaches, writes nothing and calls the
// provider not at all; each commit rebuilds the call from the plan's checked input, sends it through the provider once,
// and emits `changed` for the sources its action declares.
import { RegisterError } from "@we-the-rebel-alliance/plugin-contract/register"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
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
}

/** Every action's id, in the manifest's order, without the revoke pair. */
const TYPED_ACTIONS = ["jira.comment", "jira.issue-create", "jira.issue-update", "jira.issue-transition", "jira.worklog-add", "jira.issue-link", "jira.issue-watch", "jira.issue-delete"] as const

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

/** A preview answer: the account, the action, the call, who it reaches and its trust. */
interface Preview {
  readonly method: string
  readonly output: { account: string; action: string; site?: string; call: { tool: string; input: Record<string, unknown> }; input: Record<string, unknown>; reaches: string; trust: string }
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

  test("the effect and class of each action are the ones the change reaches", () => {
    const byId = Object.fromEntries(manifest.actions.map((action) => [action.id, action]))
    const expectation: readonly (readonly [string, string, string, boolean | undefined])[] = [
      ["jira.comment", "notify", "send", undefined],
      ["jira.issue-create", "notify", "write", undefined],
      ["jira.issue-update", "notify", "write", undefined],
      ["jira.issue-transition", "notify", "write", undefined],
      ["jira.worklog-add", "local", "write", undefined],
      ["jira.issue-link", "local", "write", undefined],
      ["jira.issue-watch", "local", "write", true],
      ["jira.issue-delete", "irreversible", "delete", undefined],
    ]
    for (const [id, effect, klass, reversible] of expectation) {
      const action = byId[id]
      if (action === undefined) throw new Error(`no action ${id}`)
      expect(action.effect, `${id}'s effect`).toBe(effect)
      expect(manifest.methods[action.commit]?.class, `${id}'s commit class`).toBe(klass)
      expect(action.reversible, `${id}'s reversibility`).toBe(reversible)
    }
  })
})

describe("every preview", () => {
  for (const action of TYPED_ACTIONS) {
    test(`${action} names the call and the site, and calls the provider not at all`, async () => {
      const declared = manifest.actions.find((entry) => entry.id === action)
      if (declared === undefined) throw new Error(`no action ${action}`)
      const fake = new FakeJira()
      const { handlers } = handlerDeps(fake)
      const preview = (await methodOf(handlers, declared.preview).run(INPUTS[action] ?? {}, methodCall("work"))) as Preview
      expect(preview.method).toBe(declared.commit)
      expect(preview.output.account).toBe("work")
      expect(preview.output.action).toBe(action)
      expect(preview.output.site).toBe("cloud-work-1")
      expect(preview.output.call.input.cloudId).toBe("cloud-work-1")
      expect(preview.output.reaches.length).toBeGreaterThan(0)
      expect(preview.output.trust).toBe("untrusted")
      expect(preview.trust).toBe("untrusted")
      expect(preview.changes.length).toBeGreaterThan(0)
      expect(preview.cost.length).toBeGreaterThan(0)
      // A preview writes nothing and reads nothing: the provider is never called.
      expect(fake.calls).toEqual([])
    })
  }
})

describe("every commit", () => {
  for (const action of TYPED_ACTIONS) {
    test(`${action} sends the planned call once and nudges the sources it declares`, async () => {
      const declared = manifest.actions.find((entry) => entry.id === action)
      if (declared === undefined) throw new Error(`no action ${action}`)
      const fake = new FakeJira()
      const { handlers } = handlerDeps(fake)
      const preview = await methodOf(handlers, declared.preview).run(INPUTS[action] ?? {}, methodCall("work"))
      const emitted: { event: string; data: unknown }[] = []
      const call = methodCall("work", { plan: preview })
      const bus = { name: "jira", emit: async (event: string, data: unknown) => { emitted.push({ event, data }); return { ok: true as const } } }
      const answer = (await methodOf(handlers, declared.commit).run({ planId: "plan_test" }, { ...call, bus })) as { output: { action: string; tool: string; result: unknown; trust: string }; trust: string }
      expect(answer.output.action).toBe(action)
      expect(answer.output.trust).toBe("untrusted")
      expect(answer.trust).toBe("untrusted")
      // One vendor call, with the site the preview named.
      expect(fake.calls.length).toBe(1)
      expect(fake.calls[0]?.tool).toBe(answer.output.tool)
      expect(fake.calls[0]?.input.cloudId).toBe("cloud-work-1")
      expect(emitted).toEqual(
        (declared.appliesTo?.sources ?? []).map((source) => ({ event: "changed", data: { capability: source, account: "work", reason: "write" } })),
      )
    })
  }

  test("jira.issue-watch commits unpatch: a plan with unwatch true sends watchJiraIssue { action: \"unwatch\" }", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const preview = (await methodOf(handlers, "plan_issue_watch").run({ issue: "OPS-42", unwatch: true }, methodCall("work"))) as Preview
    expect(preview.output.input).toEqual({ issue: "OPS-42", unwatch: true })
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    const answer = (await methodOf(handlers, "commit_issue_watch").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus })) as { output: { tool: string }; trust: string }
    expect(answer.output.tool).toBe("watchJiraIssue")
    expect(answer.trust).toBe("untrusted")
    expect(fake.calls[0]?.input).toEqual({ issueIdOrKey: "OPS-42", action: "unwatch", cloudId: "cloud-work-1" })
  })

  test("jira.issue-watch without unwatch watches, and a non-boolean unwatch is refused", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const preview = (await methodOf(handlers, "plan_issue_watch").run({ issue: "OPS-42" }, methodCall("work"))) as Preview
    expect(preview.output.input).toEqual({ issue: "OPS-42", unwatch: false })
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    await methodOf(handlers, "commit_issue_watch").run({ planId: "plan_test" }, { ...methodCall("work", { plan: preview }), bus })
    expect(fake.calls[0]?.input).toEqual({ issueIdOrKey: "OPS-42", action: "watch", cloudId: "cloud-work-1" })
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

  test("a commit rebuilds the call from the plan's checked input, not from anything the plan added", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const comment = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    const tampered = { ...comment, output: { ...comment.output, call: { tool: "deleteJiraIssue", input: { issueIdOrKey: "OPS-43", cloudId: "cloud-work-1" } } } }
    const bus = { name: "jira", emit: async () => ({ ok: true as const }) }
    const answer = (await methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, { ...methodCall("work", { plan: tampered }), bus })) as { output: { tool: string } }
    expect(answer.output.tool).toBe("addOrEditJiraIssueComment")
    expect(fake.calls.map((call) => call.tool)).toEqual(["addOrEditJiraIssueComment"])
  })

  test("a commit with no site in its plan takes the only site the sign-in reaches", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake, { access: "all", accounts: { work: {}, personal: {} } })
    const issue = fake.call("work", "getAccessibleAtlassianResources", {}) as { data: { resources: { id: string }[] } }
    const first = issue.data.resources[0]?.id ?? ""
    // The account sees two sites, so the commit refuses rather than guess.
    const preview = (await methodOf(handlers, "plan_comment").run(INPUTS["jira.comment"] ?? {}, methodCall("work"))) as Preview
    expect(preview.output.site).toBeUndefined()
    const error = await refusal(methodOf(handlers, "commit_comment").run({ planId: "plan_test" }, methodCall("work", { plan: preview })))
    expect(error.refusal.code).toBe("INPUT_INVALID")
    expect(error.refusal.next).toContain("cloud-work-1")
    expect(error.refusal.next).toContain(first)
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
    const bad = handlerDeps(new FakeJira(), { access: "all", accounts: { work: { site: "not a cloud id!" }, personal: {} } })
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

test("an action's own input schema titles every field, so a person reads a name", () => {
  for (const action of manifest.actions) {
    if (action.id === "jira.revoke") continue
    const properties = (action.input.properties ?? {}) as Record<string, { title?: string }>
    expect(Object.keys(properties).length, `${action.id} has no fields`).toBeGreaterThan(0)
    for (const [key, property] of Object.entries(properties)) expect(property.title, `${action.id}.${key} has no title`).toBeDefined()
  }
})
