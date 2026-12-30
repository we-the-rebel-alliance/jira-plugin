// The conformance recording: the whole `fixtures/conformance.json`, computed from the real handlers over the fake
// Atlassian boundary for two synthetic aliases. `RECORD=1` writes it; every other run deep-equals the committed file and
// never writes. `plugin-kit check` replays the same file against T0 and the real 2.6.7 host.
//
// The grants section is recorded test data, not a handler answer: the kit's redaction would replace its tokens, so a
// record keeps the committed section exactly as it is. `scripts/record-grants.mjs` writes it once, with a key that is not
// committed: the fixture carries the public key and the signed cases only.
import { readFileSync, writeFileSync } from "node:fs"
import { resolveAccount } from "@we-the-rebel-alliance/plugin-contract/accounts"
import { RegisterError } from "@we-the-rebel-alliance/plugin-contract/register"
import { describe, expect, test } from "vitest"
import { createHandlers } from "../../src/handlers/index.ts"
import { manifest } from "../../src/manifest.ts"
import { FakeJira } from "../support/fake-jira.ts"
import { handlerDeps, methodCall, TEST_OPTIONS } from "../support/deps.ts"

const path = new URL("../../fixtures/conformance.json", import.meta.url)
const PACKAGE = (JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { name: string }).name
const SOURCE_ID = "jira.activity"
const SINCE = "2026-11-25T11:30:00.000Z"

/** One input per supported plan method and one per write that is not a commit: T1 replays each of them. */
const RPC_INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  probe: { source: "jira" },
  accounts_add: { alias: "a0123456789ab", profile: {}, label: "Dynamic Jira" },
  accounts_remove: { alias: "a0123456789ab" },
  issues_read: { source: "issues" },
  sprints_read: { source: "sprints" },
  boards_read: { source: "boards" },
  versions_read: { source: "versions" },
  filters_read: { source: "filters" },
  plan_comment: { issue: "OPS-42", body: "The migration is ready for review." },
  plan_issue_create: { project: "OPS", summary: "Rehearsal notes", type: "Task" },
  plan_issue_update: { issue: "OPS-42", summary: "Queue migration notes, revised" },
  plan_issue_transition: { issue: "OPS-42", transition: "Start Progress" },
  plan_worklog_add: { issue: "OPS-42", time_spent: "2h 30m" },
  plan_issue_link: { link_type: "Relates", inward: "OPS-42", outward: "OPS-43" },
  plan_issue_watch: { issue: "OPS-42" },
  plan_issue_delete: { issue: "OPS-42" },
  plan_comment_update: { issue: "OPS-42", comment_id: "9001", body: "The migration is ready to ship." },
  plan_issue_assign: { issue: "OPS-42", assignee: { name: "Ana Silva" } },
  plan_sprint_update: { action: "update", sprint_id: 101, name: "Sprint 42", goal: "Ship the migration" },
  plan_version_create: { project: "OPS", name: "1.2.0", release_date: "2026-12-15" },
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

function handlerOf(target: unknown, method: string): Handler {
  const handler = (target as Record<string, Handler | undefined>)[method]
  if (handler === undefined) throw new Error(`no handler ${method}`)
  return handler
}

async function computed() {
  const { handlers, deps, profiles } = handlerDeps(new FakeJira(), TEST_OPTIONS)
  const run = (method: string, input: Readonly<Record<string, unknown>>, account = "work", plan?: unknown) =>
    handlerOf(handlers, method).run(input, methodCall(account, plan === undefined ? {} : { plan }))

  const workPage = await handlers.events_list.run({ source: "jira" }, methodCall("work"))
  const emptyPage = await handlers.events_list.run({ source: "jira", since: SINCE }, methodCall("work"))
  const personalPage = await handlers.events_list.run({ source: "jira" }, methodCall("personal"))
  const probeWork = await run("probe", RPC_INPUTS["probe"] ?? {})
  const probeIssues = await run("probe", { source: "issues" })
  const probeSprints = await run("probe", { source: "sprints" })
  const probeBoards = await run("probe", { source: "boards" })
  const probeVersions = await run("probe", { source: "versions" })
  const probeFilters = await run("probe", { source: "filters" })
  await handlers.probe.run({ source: "jira" }, methodCall("personal"))
  const issues = await run("issues_read", RPC_INPUTS["issues_read"] ?? {})
  const sprints = await run("sprints_read", RPC_INPUTS["sprints_read"] ?? {})
  const boards = await run("boards_read", RPC_INPUTS["boards_read"] ?? {})
  const versions = await run("versions_read", RPC_INPUTS["versions_read"] ?? {})
  const filters = await run("filters_read", RPC_INPUTS["filters_read"] ?? {})

  const actions: unknown[] = []
  for (const action of manifest.actions) {
    if (action.id === "jira.revoke") continue
    const input = RPC_INPUTS[action.preview]
    if (input === undefined) throw new Error(`no rpc input for ${action.preview}`)
    // The pinned sign-in excludes the delete tool, so its recorded preview and commit use a wider adopted entry.
    const target = action.id === "jira.issue-delete" ? handlerDeps(new FakeJira(), TEST_OPTIONS, {}, [], undefined, "adopted").handlers : handlers
    const preview = await handlerOf(target, action.preview).run(input, methodCall("work"))
    const planId = `plan_fixture_${action.preview}`
    const commit = await handlerOf(target, action.commit).run({ planId }, methodCall("work", { plan: preview }))
    actions.push({ id: action.id, preview: previewOf(preview), commit: { answer: commit } })
  }

  const required = resolveAccount(profiles, {})
  const unknown = resolveAccount(profiles, { account: "nobodyhere" })
  const crossed = await handlers.events_list.run({ source: "jira", cursor: (workPage as { cursor: string }).cursor }, methodCall("personal")).catch((error: unknown) => error)
  if (!(crossed instanceof RegisterError)) throw new Error("the crossed cursor did not refuse with a RegisterError")
  const workOwnerId = (workPage as { owner: { id: string } }).owner.id
  const personalOwnerId = (personalPage as { owner: { id: string } }).owner.id
  const workIds = new Set((workPage as { events: { external_id: string }[] }).events.map((event) => event.external_id))
  const personalIds = new Set((personalPage as { events: { external_id: string }[] }).events.map((event) => event.external_id))
  const isolated = workOwnerId !== personalOwnerId && [...workIds].every((id) => !personalIds.has(id))
  if (!isolated) throw new Error("work and personal event pages were not isolated")
  const swappedHandlers = createHandlers({
    ...deps,
    provider: {
      ...deps.provider,
      call: async (alias, tool, input, context) => {
        if (tool === "atlassianUserInfo") {
          return { account_id: "acc-work-swapped", name: "Swapped Account" }
        }
        return deps.provider.call(alias, tool, input, context)
      },
    },
  })
  const swapped = await swappedHandlers.events_list
    .run({ source: "jira", cursor: (workPage as { cursor: string }).cursor }, methodCall("work"))
    .catch((error: unknown) => error)
  if (!(swapped instanceof RegisterError)) throw new Error("the owner-swapped cursor did not refuse with a RegisterError")
  const status = await handlers.status.run({}, methodCall("work"))

  return {
    $comment:
      "Recorded from the plugin's own handlers over a fake Atlassian MCP boundary: two mcp accounts (work and personal), six sources, probes, the four table snapshots and the list snapshot, one preview and commit per action, and the status answer. Case labels use `case`, and actors carry role and id only, so `plugin-kit record --check` reads no personal field. Every person, site, work item, sprint, board, version, filter and key is invented.",
    plugin: PACKAGE,
    accounts: {
      real: false,
      aliases: deps.aliases,
      required: { method: "events_list", code: refusedCode(required) },
      unknown: { method: "events_list", account: "nobodyhere", code: refusedCode(unknown) },
      cursors: [{ method: "events_list", account: "work", other: "personal", code: crossed.refusal.code }],
      ownerSwap: {
        method: "events_list",
        account: "work",
        previousOwner: workOwnerId,
        nextOwner: "atlassian:acc-work-swapped",
        code: swapped.refusal.code,
      },
      isolation: {
        method: "events_list",
        first: "work",
        second: "personal",
        isolated: true,
      },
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
      "jira.boards": {
        snapshot: { input: { source: "boards", account: "work" }, answer: boards },
        probe: { input: { source: "boards", account: "work" }, answer: probeBoards },
      },
      "jira.versions": {
        snapshot: { input: { source: "versions", account: "work" }, answer: versions },
        probe: { input: { source: "versions", account: "work" }, answer: probeVersions },
      },
      "jira.filters": {
        snapshot: { input: { source: "filters", account: "work" }, answer: filters },
        probe: { input: { source: "filters", account: "work" }, answer: probeFilters },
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
