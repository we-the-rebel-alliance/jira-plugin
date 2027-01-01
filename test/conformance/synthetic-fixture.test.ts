/**
 * The programmatic Jira synthetic fixture and adapter.
 *
 * These tests validate the fixture through the public conformance surface, drive the actual adapter over mutable
 * synthetic state, compare every effect and complete state transition against independently declared expectations,
 * and prove unknown tools, wrong servers, wrong accounts, unknown extra arguments, missing fields and changed payloads
 * are rejected or detected. Host-local administration and revoke are proved through the packed host test instead.
 */
import {
  isTrustedSyntheticFixture,
  syntheticProviderFixture,
  type SyntheticEffectInput,
  type SyntheticExpectedEffect,
  type SyntheticProviderContext,
  type SyntheticProviderFixtureSpec,
} from "@we-the-rebel-alliance/plugin-contract/conformance"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
import { atPath, effectProblems, sameJson, stateProblems } from "../support/synthetic-effects.ts"
import {
  JIRA_ACTION_INPUTS,
  JIRA_ACTION_VENDOR_PAYLOADS,
  JIRA_FIXTURE_SITES,
  JIRA_MCP_TOOLS,
  JIRA_RAW_MUTATION_ARGUMENTS,
  callJiraMcp,
  createFixture,
  createJiraFixtureState,
  jiraSyntheticFixture,
} from "./synthetic-fixture.ts"

interface AttemptResult {
  readonly ok: boolean
  readonly state: Record<string, unknown>
  readonly effects: SyntheticEffectInput[]
  readonly attempts: number
  readonly response?: unknown
  readonly error?: string | undefined
}

const toolOfCommit = (method: string): string => {
  const operations = manifest.methods[method]?.operations ?? []
  const tool = operations.at(-1)
  if (tool === undefined) throw new Error(`${method} declares no vendor tool`)
  return tool
}

const mutatingTools = Object.entries(manifest.methods)
  .filter(([method, item]) => method.startsWith("mcp:") && item.class !== "read")
  .map(([method]) => method.slice("mcp:".length))
  .sort()

const actionCommits = manifest.actions.filter((action) => action.id !== "jira.revoke").map((action) => action.commit)

interface FixtureCase {
  readonly label: string
  readonly expectedKey: string
  readonly tool: string
  readonly args: Record<string, unknown>
}

const cases: readonly FixtureCase[] = [
  ...manifest.actions
    .filter((action) => action.id !== "jira.revoke")
    .map((action) => ({
      label: action.id,
      expectedKey: action.commit,
      tool: toolOfCommit(action.commit),
      args: structuredClone(JIRA_ACTION_VENDOR_PAYLOADS[action.commit]) as Record<string, unknown>,
    })),
  ...mutatingTools.map((tool) => ({
    label: `mcp:${tool}`,
    expectedKey: `mcp:${tool}`,
    tool,
    args: structuredClone(JIRA_RAW_MUTATION_ARGUMENTS[tool]) as Record<string, unknown>,
  })),
]

async function attemptAdapter(
  tool: string,
  args: Record<string, unknown>,
  options: {
    readonly state?: Record<string, unknown>
    readonly account?: "work" | "personal"
    readonly server?: string
    readonly callAccount?: string | undefined
    readonly contextAccount?: string | undefined
    readonly attempt?: boolean
  } = {},
): Promise<AttemptResult> {
  const state = options.state ?? (createJiraFixtureState() as unknown as Record<string, unknown>)
  const account = options.account ?? "work"
  const effects: SyntheticEffectInput[] = []
  const contextAccount = Object.hasOwn(options, "contextAccount") ? options.contextAccount : account
  const callAccount = Object.hasOwn(options, "callAccount") ? options.callAccount : account
  const server = Object.hasOwn(options, "server") ? (options.server as string) : `jira-${account}`
  const context: SyntheticProviderContext = {
    state,
    ...(contextAccount === undefined ? {} : { account: contextAccount }),
    credentials: { work: "synthetic-jira-work", personal: "synthetic-jira-personal" },
    recordEffect(input) {
      effects.push(input)
    },
  }
  let attempts = 0
  try {
    attempts += 1
    const response = await callJiraMcp(
      {
        server,
        ...(callAccount === undefined ? {} : { account: callAccount }),
        tool,
        arguments: structuredClone(args),
      },
      context,
    )
    return { ok: true, state, effects, attempts, response }
  } catch (error) {
    return { ok: false, state, effects, attempts, error: error instanceof Error ? error.message : String(error) }
  }
}

const mutateString = (key: string, value: string): string => {
  if (key === "cloudId") return value === JIRA_FIXTURE_SITES.work ? JIRA_FIXTURE_SITES.personal : JIRA_FIXTURE_SITES.work
  if (key === "url") return "https://fixture.example/mutated-link"
  return `${value}-mutated`
}

const mutateValue = (key: string, value: unknown): unknown => {
  if (typeof value === "string") return mutateString(key, value)
  if (typeof value === "number") return value + 1
  if (typeof value === "boolean") return !value
  if (Array.isArray(value)) {
    if (value.length === 0) return ["mutated"]
    const first = mutateValue(key, value[0])
    return [first, ...value.slice(1)]
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) return { mutated: true }
    const [firstKey, firstValue] = entries[0] as [string, unknown]
    return { ...(value as Record<string, unknown>), [firstKey]: mutateValue(firstKey, firstValue) }
  }
  return "mutated"
}

const expectedResponses: Readonly<Record<string, unknown>> = {
  commit_comment: { data: { id: "9002", body: "Fixture action comment" } },
  commit_issue_create: { data: { id: "1045", key: "OPS-45", self: "https://fixture-work.atlassian.net/rest/api/3/issue/1045" } },
  commit_issue_update: { data: { key: "OPS-42", updated: "2026-11-25T09:00:00.000+0000" } },
  commit_issue_transition: { data: { key: "OPS-42", status: "In Progress" } },
  commit_worklog_add: { data: { id: "8001", timeSpent: "2h 30m" } },
  commit_issue_link: { data: { id: "7001", linkType: "Relates", inwardIssue: "OPS-42", outwardIssue: "OPS-43" } },
  commit_issue_watch: { data: { key: "OPS-42", watching: true } },
  commit_issue_delete: { data: { key: "OPS-42", deleted: true } },
  commit_comment_update: { data: { id: "9000", body: "Fixture action updated comment" } },
  commit_issue_assign: { data: { key: "OPS-42", updated: "2026-11-25T09:00:00.000+0000" } },
  commit_sprint_update: { data: { id: 101, name: "Sprint 42", action: "update" } },
  commit_version_create: { data: { id: "OPS-v3", name: "1.2.0", action: "create" } },
  "mcp:addOrEditJiraIssueComment": { data: { id: "9001", body: "Fixture raw updated comment" } },
  "mcp:addOrEditJiraIssueWorklog": { data: { id: "8000", timeSpent: "1h 15m" } },
  "mcp:convertJiraIssueHierarchy": { data: { key: "OPS-44", parent: "OPS-42", hierarchy: "subtask" } },
  "mcp:createJiraBoard": { data: { id: 8, name: "Fixture raw board", type: "scrum", projectKey: "OPS" } },
  "mcp:createJiraIssue": { data: { id: "1045", key: "FIX-1", self: "https://fixture-work.atlassian.net/rest/api/3/issue/1045" } },
  "mcp:createJiraIssueLink": { data: { id: "7001", linkType: "Blocks", inwardIssue: "OPS-44", outwardIssue: "OPS-42" } },
  "mcp:createJiraIssueRemoteIssueLink": { data: { id: "rl-1", issueKey: "OPS-44", url: "https://fixture.example/raw-remote-link", title: "Fixture raw remote link" } },
  "mcp:editJiraEntityProperty": { data: { entityType: "issue", entityId: "OPS-43", key: "fixture.raw.property", value: { note: "Fixture raw property" } } },
  "mcp:editJiraIssue": { data: { key: "OPS-43", updated: "2026-11-25T10:30:00.000+0000" } },
  "mcp:manageJiraProjectVersion": { data: { id: "FIX-v1", name: "raw-2.0.0", action: "create" } },
  "mcp:manageJiraProjectVersionRelatedWork": { data: { id: "vl-1", versionId: "OPS-v2", issueKey: "OPS-43", action: "add" } },
  "mcp:manageJiraSprint": { data: { id: 102, name: "Fixture raw sprint", action: "create" } },
  "mcp:transitionJiraIssue": { data: { key: "OPS-43", status: "In Review" } },
  "mcp:uploadAttachmentToJiraIssue": { data: { id: "att-3", issueKey: "OPS-43", filename: "fixture-upload-raw.txt", contentType: "text/plain", size: 20 } },
  "mcp:watchJiraIssue": { data: { key: "OPS-43", watching: true } },
  "mcp:deleteJiraComment": { data: { id: "9001", issueKey: "OPS-43", deleted: true } },
  "mcp:deleteJiraIssue": { data: { key: "OPS-43", deleted: true } },
  "mcp:deleteJiraIssueAttachment": { data: { id: "att-2", issueKey: "OPS-42", deleted: true } },
  "mcp:createJiraProject": { data: { id: "10003", key: "RAW", name: "Fixture Raw Project" } },
  "mcp:updateJiraProject": { data: { key: "OPS", name: "Fixture Updated Ops", description: "Fixture updated project" } },
  "mcp:updateJiraScreen": { data: { id: "screen-1", name: "Fixture Updated Screen", description: "Fixture updated screen" } },
  "mcp:downloadJiraIssueAttachment": {
    data: {
      id: "dl-1",
      issueKey: "OPS-42",
      siteId: "11111111-1111-4111-8111-111111111101",
      attachmentId: "att-1",
      filename: "fixture-spec.txt",
      contentType: "text/plain",
      size: 22,
      content: "synthetic-fixture-spec",
    },
  },
}

const genericMutationArgs = (tool: string): Record<string, unknown> => {
  if (tool === "addOrEditJiraIssueComment") return { cloudId: JIRA_FIXTURE_SITES.personal, issueIdOrKey: "HOME-7", commentBody: "Personal fixture comment" }
  if (tool === "watchJiraIssue") return { cloudId: JIRA_FIXTURE_SITES.personal, issueIdOrKey: "HOME-7", action: "watch" }
  return { cloudId: JIRA_FIXTURE_SITES.personal, issueIdOrKey: "HOME-7" }
}

describe("the programmatic Jira syntheticProviderFixture", () => {
  test("is trusted, complete for all typed action commits and raw MCP mutations, and uses the public factory", () => {
    let captured: SyntheticProviderFixtureSpec | undefined
    const factory = (spec: SyntheticProviderFixtureSpec) => {
      captured = spec
      return syntheticProviderFixture(spec)
    }
    const fixture = createFixture(factory)
    expect(isTrustedSyntheticFixture(fixture)).toBe(true)
    expect(fixture.kind).toBe("synthetic-provider-fixture")
    expect(fixture.plugin).toBe("jira")
    expect(fixture.accounts).toEqual([
      { alias: "work", profile: { site: JIRA_FIXTURE_SITES.work }, credential: "synthetic-jira-work" },
      { alias: "personal", profile: { site: JIRA_FIXTURE_SITES.personal }, credential: "synthetic-jira-personal" },
    ])
    expect(captured?.plugin).toBe("jira")
    expect(captured?.mcp?.tools).toHaveLength(55)
    expect(captured?.mcp?.tools?.filter((tool) => tool.mutating === true)).toHaveLength(22)
    expect(captured?.mcp?.tools?.map((tool) => tool.name).sort()).toEqual(
      Object.keys(manifest.methods)
        .filter((method) => method.startsWith("mcp:"))
        .map((method) => method.slice("mcp:".length))
        .sort(),
    )
    expect(typeof captured?.mcp?.call).toBe("function")
    expect(typeof captured?.answerAsk).toBe("function")
    expect(captured?.answerAsk?.({ action: "jira.commit_comment", resources: ["*"], probe: "refusal" })).toBe("deny")
    expect(captured?.answerAsk?.({ action: "jira.commit_comment", resources: ["*"], probe: "approval" })).toBe("approve")
    expect(captured?.answerAsk?.({ action: "jira.commit_comment", resources: ["*"], probe: "repeat" })).toBe("approve")
    expect(isTrustedSyntheticFixture(createFixture(syntheticProviderFixture))).toBe(true)
    expect(isTrustedSyntheticFixture({ ...jiraSyntheticFixture })).toBe(false)
    expect(jiraSyntheticFixture.plugin).toBe(manifest.plugin.name)
    expect(jiraSyntheticFixture.accounts.map((account) => account.alias)).toEqual(["work", "personal"])
    for (const account of jiraSyntheticFixture.accounts) expect(account.credential).toMatch(/^synthetic-/)

    expect(Object.keys(jiraSyntheticFixture.inputs).sort()).toEqual(
      [
        ...manifest.actions.map((action) => action.preview),
        "status",
        "accounts_list",
        "probe",
        "events_list",
        "issues_read",
        "sprints_read",
        "boards_read",
        "versions_read",
        "filters_read",
        "accounts_add",
        "accounts_remove",
      ].sort(),
    )
    expect(jiraSyntheticFixture.inputs["plan_revoke"]).toEqual({})
    expect(jiraSyntheticFixture.inputs["accounts_add"]).toEqual({ alias: "fixturetemp", profile: {}, label: "Fixture Dynamic", ownerId: "atlassian:acc-fixture-dynamic" })
    expect(jiraSyntheticFixture.inputs["accounts_remove"]).toEqual({ alias: "fixturetemp" })
    for (const action of manifest.actions) {
      expect(jiraSyntheticFixture.inputs[action.preview], action.id).toEqual(JIRA_ACTION_INPUTS[action.id])
    }
    expect(JIRA_MCP_TOOLS.map((tool) => tool.name).sort()).toEqual(
      Object.keys(manifest.methods)
        .filter((method) => method.startsWith("mcp:"))
        .map((method) => method.slice("mcp:".length))
        .sort(),
    )
    expect(JIRA_MCP_TOOLS.filter((tool) => tool.mutating === true).map((tool) => tool.name).sort()).toEqual(mutatingTools)
    for (const tool of JIRA_MCP_TOOLS) {
      if (tool.mutating === true) expect(tool.arguments, tool.name).toEqual(JIRA_RAW_MUTATION_ARGUMENTS[tool.name])
      else expect(tool.arguments, tool.name).toBeUndefined()
    }

    const expectedKeys = [...actionCommits, ...mutatingTools.map((tool) => `mcp:${tool}`)].sort()
    expect(Object.keys(jiraSyntheticFixture.expectedEffects).sort()).toEqual(expectedKeys)
    expect(Object.keys(jiraSyntheticFixture.expectedEffects)).toHaveLength(34)
    expect(Object.hasOwn(jiraSyntheticFixture.expectedEffects, "commit_revoke")).toBe(false)
    expect(Object.hasOwn(jiraSyntheticFixture.expectedEffects, "accounts_add")).toBe(false)
    expect(Object.hasOwn(jiraSyntheticFixture.expectedEffects, "accounts_remove")).toBe(false)
    for (const [method, expected] of Object.entries(jiraSyntheticFixture.expectedEffects)) {
      expect(expected.account, method).toBe("work")
      expect(expected.operation, method).toMatch(/^jira\./)
      expect(expected.target, method).not.toBe("")
      expect(Object.hasOwn(expected.state, "before") || Object.hasOwn(expected.state, "after"), method).toBe(true)
      if ("before" in expected.state && "after" in expected.state) expect(sameJson(expected.state.before, expected.state.after), method).toBe(false)
      expect(expected.state.path, method).toEqual(["resources", "work", expected.state.path[2]])
    }
    expect(createJiraFixtureState()).toEqual(createJiraFixtureState())
    expect(createJiraFixtureState()).not.toBe(createJiraFixtureState())
  })

  test("drives the actual adapter for every action commit and raw MCP mutation with exact effects and state", async () => {
    const initial = createJiraFixtureState() as unknown as Record<string, unknown>
    const personalInitial = atPath(initial, ["resources", "personal"]).value
    for (const entry of cases) {
      const result = await attemptAdapter(entry.tool, entry.args)
      expect(result.ok, `${entry.label} failed: ${result.error}`).toBe(true)
      expect(result.response, entry.label).toEqual(expectedResponses[entry.expectedKey])
      expect(Object.keys(expectedResponses).sort(), "one exact expected response per case").toEqual(cases.map((entry) => entry.expectedKey).sort())
      expect(result.attempts, entry.label).toBe(1)
      const expected = jiraSyntheticFixture.expectedEffects[entry.expectedKey]
      expect(effectProblems(result.effects, initial, result.state, expected), entry.label).toEqual([])
      expect(atPath(result.state, ["resources", "personal"]).value, `${entry.label} personal isolation`).toEqual(personalInitial)
      expect(atPath(result.state, ["accounts", "personal"]).value, `${entry.label} personal account isolation`).toEqual(atPath(initial, ["accounts", "personal"]).value)
    }
  })

  test("rejects unknown extra arguments, wrong servers, wrong accounts and foreign tool names before any effect", async () => {
    const initial = createJiraFixtureState() as unknown as Record<string, unknown>
    for (const entry of cases) {
      const extraState = createJiraFixtureState() as unknown as Record<string, unknown>
      const extraSnapshot = structuredClone(extraState)
      const extra = await attemptAdapter(entry.tool, { ...entry.args, __undeclared_argument: "sentinel" }, { state: extraState })
      expect(extra.ok, `${entry.label} extra argument`).toBe(false)
      expect(extra.error, entry.label).toMatch(/does not declare argument/)
      expect(extra.attempts, entry.label).toBe(1)
      expect(extra.effects, entry.label).toEqual([])
      expect(extraState, `${entry.label} extra argument mutated state`).toEqual(extraSnapshot)

      const serverState = createJiraFixtureState() as unknown as Record<string, unknown>
      const serverSnapshot = structuredClone(serverState)
      const wrongServer = await attemptAdapter(entry.tool, entry.args, { state: serverState, account: "work", server: "jira-personal" })
      expect(wrongServer.ok, `${entry.label} server mismatch`).toBe(false)
      expect(wrongServer.error, entry.label).toMatch(/does not match account work/)
      expect(wrongServer.attempts).toBe(1)
      expect(wrongServer.effects).toEqual([])
      expect(serverState, `${entry.label} server mismatch mutated state`).toEqual(serverSnapshot)

      const accountState = createJiraFixtureState() as unknown as Record<string, unknown>
      const accountSnapshot = structuredClone(accountState)
      const wrongAccount = await attemptAdapter(entry.tool, entry.args, {
        state: accountState,
        account: "work",
        server: "jira-personal",
        callAccount: "personal",
        contextAccount: "work",
      })
      expect(wrongAccount.ok, `${entry.label} account mismatch`).toBe(false)
      expect(wrongAccount.error, entry.label).toMatch(/does not match active account/)
      expect(wrongAccount.attempts).toBe(1)
      expect(wrongAccount.effects).toEqual([])
      expect(accountState, `${entry.label} account mismatch mutated state`).toEqual(accountSnapshot)

      const contextState = createJiraFixtureState() as unknown as Record<string, unknown>
      const contextSnapshot = structuredClone(contextState)
      const wrongContext = await attemptAdapter(entry.tool, entry.args, {
        state: contextState,
        account: "work",
        server: "jira-work",
        callAccount: "work",
        contextAccount: "personal",
      })
      expect(wrongContext.ok, `${entry.label} context account mismatch`).toBe(false)
      expect(wrongContext.error, entry.label).toMatch(/does not match active account/)
      expect(wrongContext.attempts).toBe(1)
      expect(wrongContext.effects).toEqual([])
      expect(contextState).toEqual(contextSnapshot)

      const noAccountState = createJiraFixtureState() as unknown as Record<string, unknown>
      const noAccountSnapshot = structuredClone(noAccountState)
      const noAccount = await attemptAdapter(entry.tool, entry.args, {
        state: noAccountState,
        account: "work",
        server: "jira-personal",
        callAccount: undefined,
        contextAccount: undefined,
      })
      expect(noAccount.ok, `${entry.label} missing account`).toBe(false)
      expect(noAccount.error).toMatch(/names no account|does not match account/)
      expect(noAccount.effects).toEqual([])
      expect(noAccountState).toEqual(noAccountSnapshot)
    }

    const state = createJiraFixtureState() as unknown as Record<string, unknown>
    const snapshot = structuredClone(state)
    const unknownTool = await attemptAdapter("notAJiraTool", {}, { state })
    expect(unknownTool.ok).toBe(false)
    expect(unknownTool.error).toMatch(/no declared MCP tool/)
    expect(unknownTool.attempts).toBe(1)
    expect(unknownTool.effects).toEqual([])
    expect(state).toEqual(snapshot)

    const foreignState = createJiraFixtureState() as unknown as Record<string, unknown>
    const foreignSnapshot = structuredClone(foreignState)
    const foreign = await attemptAdapter("getJiraIssue", { cloudId: JIRA_FIXTURE_SITES.work, issueIdOrKey: "OPS-42" }, { state: foreignState, server: "affinity-work" })
    expect(foreign.ok).toBe(false)
    expect(foreign.error).toMatch(/does not match account work/)
    expect(foreign.effects).toEqual([])
    expect(foreignState).toEqual(foreignSnapshot)

    const aliasState = createJiraFixtureState() as unknown as Record<string, unknown>
    const aliasSnapshot = structuredClone(aliasState)
    const alias = await attemptAdapter("atlassianUserInfo", {}, {
      state: aliasState,
      account: "work",
      server: "jira-ghost",
      callAccount: "ghost",
      contextAccount: "ghost",
    })
    expect(alias.ok).toBe(false)
    expect(alias.error).toMatch(/unknown fixture account/)
    expect(alias.effects).toEqual([])
    expect(aliasState).toEqual(aliasSnapshot)
    expect(initial).toBeDefined()
  })

  test("detects a changed top-level payload field and a missing argument for every request", async () => {
    for (const entry of cases) {
      const initial = createJiraFixtureState() as unknown as Record<string, unknown>
      const expected = jiraSyntheticFixture.expectedEffects[entry.expectedKey]
      for (const key of Object.keys(entry.args)) {
        const args = structuredClone(entry.args)
        args[key] = mutateValue(key, args[key])
        const result = await attemptAdapter(entry.tool, args, { state: createJiraFixtureState() as unknown as Record<string, unknown> })
        if (!result.ok) continue
        const problems = effectProblems(result.effects, initial, result.state, expected)
        expect(problems.length, `${entry.label} changing ${key} to ${JSON.stringify(args[key])} was accepted`).toBeGreaterThan(0)
      }
      for (const key of Object.keys(entry.args)) {
        const args = structuredClone(entry.args)
        delete args[key]
        const result = await attemptAdapter(entry.tool, args, { state: createJiraFixtureState() as unknown as Record<string, unknown> })
        if (!result.ok) continue
        const problems = effectProblems(result.effects, initial, result.state, expected)
        expect(problems.length, `${entry.label} removing ${key} was accepted unchanged`).toBeGreaterThan(0)
      }
      const empty = await attemptAdapter(entry.tool, {}, { state: createJiraFixtureState() as unknown as Record<string, unknown> })
      expect(empty.ok, `${entry.label} empty arguments`).toBe(false)
    }
  })

  test("keeps reads effect-free, isolates accounts, and preserves caller values in personal mutations", async () => {
    const state = createJiraFixtureState() as unknown as Record<string, unknown>
    const before = structuredClone(state)
    const reads: readonly (readonly [string, Record<string, unknown>])[] = [
      ["atlassianUserInfo", {}],
      ["getAccessibleAtlassianResources", {}],
      ["getJiraIssue", { cloudId: JIRA_FIXTURE_SITES.work, issueIdOrKey: "OPS-42" }],
      ["searchJiraIssuesUsingJql", { cloudId: JIRA_FIXTURE_SITES.work, jql: 'assignee = currentUser() OR reporter = currentUser() OR watcher = currentUser() AND updated >= "-60000m" ORDER BY updated ASC, key ASC', maxResults: 100 }],
      ["listJiraBoards", { cloudId: JIRA_FIXTURE_SITES.work, maxResults: 50 }],
      ["listJiraBoardSprints", { cloudId: JIRA_FIXTURE_SITES.work, boardId: 7, state: "all", maxResults: 50 }],
      ["listJiraProjects", { cloudId: JIRA_FIXTURE_SITES.work, maxResults: 50 }],
      ["getJiraProjectVersions", { cloudId: JIRA_FIXTURE_SITES.work, projectIdOrKey: "OPS", maxResults: 50 }],
      ["listJiraFilters", { cloudId: JIRA_FIXTURE_SITES.work, maxResults: 50 }],
      ["getJiraCurrentUser", {}],
    ]
    for (const [tool, args] of reads) {
      const result = await attemptAdapter(tool, args, { state })
      expect(result.ok, `${tool}: ${result.error}`).toBe(true)
      expect(result.effects, tool).toEqual([])
      expect(result.attempts, tool).toBe(1)
      expect(state, `${tool} changed state`).toEqual(before)
    }
    const extraRead = await attemptAdapter("getJiraCurrentUser", { __undeclared_argument: "sentinel" }, { state })
    expect(extraRead.ok).toBe(false)
    expect(extraRead.error).toMatch(/does not declare argument/)
    expect(extraRead.effects).toEqual([])
    expect(state).toEqual(before)

    const personalState = createJiraFixtureState() as unknown as Record<string, unknown>
    const workBefore = atPath(personalState, ["resources", "work"]).value
    const personal = await attemptAdapter("addOrEditJiraIssueComment", genericMutationArgs("addOrEditJiraIssueComment"), {
      state: personalState,
      account: "personal",
    })
    expect(personal.ok, personal.error).toBe(true)
    expect(personal.effects).toEqual([
      { operation: "jira.addOrEditJiraIssueComment", account: "personal", target: "9001", detail: { tool: "addOrEditJiraIssueComment" } },
    ])
    expect(atPath(personalState, ["resources", "work"]).value).toEqual(workBefore)
    expect(atPath(personalState, ["resources", "personal", "comments"]).value).toEqual([
      { id: "9001", issueKey: "HOME-7", siteId: JIRA_FIXTURE_SITES.personal, body: "Personal fixture comment", author: "acc-fixture-personal-ana" },
    ])
  })

  test("negative controls fail on missing, doubled, misrouted or stale effects and state", async () => {
    const initial = createJiraFixtureState() as unknown as Record<string, unknown>
    const expected = jiraSyntheticFixture.expectedEffects["commit_comment"]
    if (expected === undefined) throw new Error("the fixture has no commit_comment expectation")
    const result = await attemptAdapter("addOrEditJiraIssueComment", JIRA_ACTION_VENDOR_PAYLOADS["commit_comment"] as Record<string, unknown>)
    expect(result.ok).toBe(true)
    const firstEffect = result.effects[0]
    if (firstEffect === undefined) throw new Error("the adapter recorded no comment effect")
    expect(effectProblems([], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([...(result.effects as SyntheticEffectInput[]), ...(result.effects as SyntheticEffectInput[])], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([{ ...firstEffect, operation: "jira.wrong" }], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([{ ...firstEffect, account: "personal" }], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([{ ...firstEffect, target: "9999" }], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems(result.effects, initial, initial, expected)).not.toEqual([])
    expect(effectProblems(result.effects, result.state, result.state, expected)).not.toEqual([])
    expect(stateProblems(result.state, result.state, expected)).not.toEqual([])
    const outside = structuredClone(result.state)
    const personal = atPath(outside, ["resources", "personal"]) as { value: Record<string, unknown> }
    personal.value["mutated"] = true
    expect(stateProblems(initial, outside, expected)).toContain('state changed outside ["resources","work","comments"]')
    const wrongBefore = structuredClone(initial)
    const comment = atPath(wrongBefore, ["resources", "work", "comments"]) as { value: Record<string, unknown>[] }
    const firstComment = comment.value[0]
    if (firstComment === undefined) throw new Error("the fixture has no first comment")
    firstComment["body"] = "wrong before"
    expect(stateProblems(wrongBefore, result.state, expected)).not.toEqual([])
    expect(stateProblems(initial, result.state, undefined)).toEqual(["no expected effect was declared"])
    const wrongTransition: SyntheticExpectedEffect = {
      ...expected,
      state: { ...expected.state, after: { id: "9002", wrong: true } },
    }
    expect(stateProblems(initial, result.state, wrongTransition)).not.toEqual([])
  })
})
