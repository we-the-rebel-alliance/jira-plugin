// The conformance recording: the whole `fixtures/conformance.json`, computed from the real handlers over the fake
// Atlassian boundary for two synthetic aliases. `RECORD=1` writes it; every other run deep-equals the committed file and
// never writes. `plugin-kit check` replays the same file against T0 and the real 2.5.1 host.
//
// The grants section is recorded test data, not a handler answer: the kit's redaction would replace its tokens, so a
// record keeps the committed section exactly as it is. `scripts/record-grants.mjs` writes it once, with a key that is not
// committed: the fixture carries the public key and the signed cases only.
import { readFileSync, writeFileSync } from "node:fs"
import { resolveAccount } from "@we-the-rebel-alliance/plugin-contract/accounts"
import { RegisterError } from "@we-the-rebel-alliance/plugin-contract/register"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
import { PACKAGE, SOURCE_ID } from "../../src/provider/activity.ts"
import { FakeJira } from "../support/fake-jira.ts"
import { handlerDeps, methodCall, TEST_OPTIONS } from "../support/deps.ts"

const path = new URL("../../fixtures/conformance.json", import.meta.url)
const SINCE = "2026-11-25T11:30:00.000Z"

/** One input per plan method and one per write that is not a commit: T1 replays each of them. */
const RPC_INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  probe: { source: "jira" },
  issues_read: { source: "issues" },
  sprints_read: { source: "sprints" },
  plan_revoke: {},
  plan_comment: { issue: "OPS-42", body: "The migration is ready for review." },
  plan_issue_create: { project: "OPS", summary: "Rehearsal notes", type: "Task" },
  plan_issue_update: { issue: "OPS-42", summary: "Queue migration notes, revised" },
  plan_issue_transition: { issue: "OPS-42", transition: "Start Progress" },
  plan_worklog_add: { issue: "OPS-42", time_spent: "2h 30m" },
  plan_issue_link: { link_type: "Relates", inward: "OPS-42", outward: "OPS-43" },
  plan_issue_watch: { issue: "OPS-42" },
  plan_issue_delete: { issue: "OPS-42" },
}

function refusedCode(result: { ok: boolean; code?: string }): string {
  if (result.ok) throw new Error("the account resolved, and this case expects a refusal")
  return result.code ?? "NO_CODE"
}

type Handler = { run(input: Readonly<Record<string, unknown>>, call: ReturnType<typeof methodCall>): Promise<unknown> }

/** A preview or a commit's answer, as the fixture keeps it: the five fields §8 defines, and nothing else. */
function previewOf(answer: unknown) {
  const held = (typeof answer === "object" && answer !== null ? answer : {}) as Record<string, unknown>
  return {
    answer: {
      output: held["output"],
      reaches: held["reaches"],
      changes: held["changes"],
      cost: held["cost"],
      trust: held["trust"],
    },
  }
}

/** The grants the committed fixture records, kept as they are when the file is written again. */
function heldGrants(): unknown {
  try {
    const committed = JSON.parse(readFileSync(path, "utf8")) as { readonly grants?: unknown }
    return committed.grants
  } catch {
    return undefined
  }
}

async function computed() {
  const { handlers, deps, profiles } = handlerDeps(new FakeJira(), TEST_OPTIONS)
  const table = handlers as unknown as Record<string, Handler>
  const run = (method: string, input: Readonly<Record<string, unknown>>, account = "work", plan?: unknown) => {
    const handler = table[method]
    if (handler === undefined) throw new Error(`no handler ${method}`)
    return handler.run(input, methodCall(account, plan === undefined ? {} : { plan }))
  }

  const workPage = await handlers.events_list.run({ source: "jira" }, methodCall("work"))
  const emptyPage = await handlers.events_list.run({ source: "jira", since: SINCE }, methodCall("work"))
  const personalPage = await handlers.events_list.run({ source: "jira" }, methodCall("personal"))
  const probeWork = await run("probe", RPC_INPUTS["probe"] ?? {})
  const probeIssues = await run("probe", { source: "issues" })
  const probeSprints = await run("probe", { source: "sprints" })
  await handlers.probe.run({ source: "jira" }, methodCall("personal"))
  const issues = await run("issues_read", RPC_INPUTS["issues_read"] ?? {})
  const sprints = await run("sprints_read", RPC_INPUTS["sprints_read"] ?? {})
  const revokePreview = (await handlers.plan_revoke.run({}, methodCall("work"))) as { output: unknown; changes: unknown; cost: unknown; trust: unknown }
  const revokeCommit = await handlers.revoke.run({ planId: "plan_fixture_revoke_1" }, methodCall("work", { plan: revokePreview }))

  const actions: unknown[] = [
    {
      id: "jira.revoke",
      preview: { answer: { output: revokePreview.output, changes: revokePreview.changes, cost: revokePreview.cost, trust: revokePreview.trust } },
      commit: { answer: revokeCommit },
    },
  ]
  for (const action of manifest.actions) {
    if (action.id === "jira.revoke") continue
    const input = RPC_INPUTS[action.preview]
    if (input === undefined) throw new Error(`no rpc input for ${action.preview}`)
    const preview = await run(action.preview, input)
    const planId = `plan_fixture_${action.preview}`
    const commit = await run(action.commit, { planId }, "work", preview)
    actions.push({ id: action.id, preview: previewOf(preview), commit: { answer: commit } })
  }

  const required = resolveAccount(profiles, {})
  const unknown = resolveAccount(profiles, { account: "nobodyhere" })
  const crossed = await handlers.events_list.run({ source: "jira", cursor: (workPage as { cursor: string }).cursor }, methodCall("personal")).catch((error: unknown) => error)
  if (!(crossed instanceof RegisterError)) throw new Error("the crossed cursor did not refuse with a RegisterError")
  const status = await handlers.status.run({}, methodCall("work"))

  return {
    $comment:
      "Recorded from the plugin's own handlers over a fake Atlassian MCP boundary: two mcp accounts (work and personal), three sources, probes, the two table snapshots, one preview and commit per action, and the status answer. Case labels use `case`, and actors carry role and id only, so `plugin-kit record --check` reads no personal field. Every person, site, work item, sprint and key is invented.",
    plugin: PACKAGE,
    accounts: {
      real: false,
      aliases: deps.aliases,
      required: { method: "events_list", code: refusedCode(required) },
      unknown: { method: "events_list", account: "nobodyhere", code: refusedCode(unknown) },
      cursors: [{ method: "events_list", account: "work", other: "personal", code: crossed.refusal.code }],
    },
    sources: {
      [SOURCE_ID]: {
        cases: [
          { case: "the work account's configured site", input: { source: "jira" }, expect: "page", answer: workPage },
          { case: "a since after every update", input: { source: "jira", since: SINCE }, expect: "empty", answer: emptyPage },
          { case: "the personal account's own site", input: { source: "jira" }, expect: "page", answer: personalPage },
        ],
        probe: { input: { source: "jira", account: "work" }, answer: probeWork },
      },
      "jira.issues": {
        snapshot: { input: { source: "issues", account: "work" }, answer: issues },
        probe: { input: { source: "issues", account: "work" }, answer: probeIssues },
      },
      "jira.sprints": {
        snapshot: { input: { source: "sprints", account: "work" }, answer: sprints },
        probe: { input: { source: "sprints", account: "work" }, answer: probeSprints },
      },
    },
    events: { emitted: ["changed", "account"], status },
    actions,
    rpc: { inputs: RPC_INPUTS },
    namespace: manifest.plugin.summary,
  }
}

describe("fixtures/conformance.json", () => {
  test("is what the handlers answer for two synthetic aliases", async () => {
    const fixture = await computed()
    const grants = heldGrants()
    const full = grants === undefined ? fixture : { ...fixture, grants }
    const text = `${JSON.stringify(full, null, 2)}\n`
    if (process.env.RECORD === "1") {
      writeFileSync(path, text)
      return
    }
    expect(text).toBe(readFileSync(path, "utf8"))
  })
})
