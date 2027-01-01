/**
 * The programmatic Jira synthetic fixture and adapter.
 *
 * These tests validate the fixture through the public conformance surface, drive the actual adapter over mutable
 * synthetic state on both profiles, compare every effect and complete ordered state transition against an independent
 * immutable pre-factory expectation, and prove unknown tools, wrong servers, wrong accounts, unknown extra arguments,
 * missing fields and changed payloads are rejected with zero effects. Host-local administration and revoke are proved
 * through the packed host test instead.
 */
import { toolAction } from "@we-the-rebel-alliance/plugin-contract/access"
import {
  isTrustedSyntheticFixture,
  syntheticProviderFixture,
  type SyntheticEffectInput,
  type SyntheticExpectedEffect,
  type SyntheticProviderContext,
  type SyntheticProviderFixture,
  type SyntheticProviderFixtureSpec,
} from "@we-the-rebel-alliance/plugin-contract/conformance"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
import { EXPECTED_JIRA_FIXTURE } from "../support/jira-fixture-expectation.ts"
import { EXPECTED_PERSONAL_RESPONSES, EXPECTED_WORK_RESPONSES } from "../support/jira-fixture-responses.ts"
import { atPath, effectProblems, sameJson, stateProblems } from "../support/synthetic-effects.ts"
import {
  JIRA_ACTION_INPUTS,
  JIRA_ACTION_VENDOR_PAYLOADS,
  JIRA_FIXTURE_SITES,
  JIRA_MCP_TOOLS,
  JIRA_PERSONAL_ACTION_INPUTS,
  JIRA_PERSONAL_ACTION_VENDOR_PAYLOADS,
  JIRA_PERSONAL_RAW_MUTATION_ARGUMENTS,
  JIRA_RAW_MUTATION_ARGUMENTS,
  callJiraMcp,
  createFixture,
  createJiraFixtureProvider,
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

const casesFor = (account: "work" | "personal"): readonly FixtureCase[] => {
  const actionPayloads = account === "work" ? EXPECTED_JIRA_FIXTURE.actionVendorPayloads : EXPECTED_JIRA_FIXTURE.personal.actionVendorPayloads
  const rawArguments = account === "work" ? EXPECTED_JIRA_FIXTURE.rawMutationArguments : EXPECTED_JIRA_FIXTURE.personal.rawMutationArguments
  return [
    ...manifest.actions
      .filter((action) => action.id !== "jira.revoke")
      .map((action) => ({
        label: `${account}:${action.id}`,
        expectedKey: action.commit,
        tool: toolOfCommit(action.commit),
        args: structuredClone(actionPayloads[action.commit]) as Record<string, unknown>,
      })),
    ...mutatingTools.map((tool) => ({
      label: `${account}:mcp:${tool}`,
      expectedKey: `mcp:${tool}`,
      tool,
      args: structuredClone(rawArguments[tool]) as Record<string, unknown>,
    })),
  ]
}

const workCases = casesFor("work")
const personalCases = casesFor("personal")

const expectedFor = (account: "work" | "personal", key: string): SyntheticExpectedEffect | undefined =>
  account === "work" ? EXPECTED_JIRA_FIXTURE.expectedEffects[key] : EXPECTED_JIRA_FIXTURE.personal.expectedEffects[key]

const expectedResponseFor = (account: "work" | "personal", key: string): unknown =>
  account === "work" ? EXPECTED_WORK_RESPONSES[key] : EXPECTED_PERSONAL_RESPONSES[key]

async function attemptAdapter(
  tool: string,
  args: Record<string, unknown>,
  options: {
    readonly state?: Record<string, unknown>
    readonly account?: "work" | "personal"
    readonly server?: string
    readonly callAccount?: string | undefined
    readonly contextAccount?: string | undefined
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

const mutateString = (key: string, value: string, account: "work" | "personal"): string => {
  if (key === "cloudId") return account === "work" ? EXPECTED_JIRA_FIXTURE.sites.personal : EXPECTED_JIRA_FIXTURE.sites.work
  if (key === "url") return "https://fixture.example/mutated-link"
  return `${value}-mutated`
}

const mutateValue = (key: string, value: unknown, account: "work" | "personal"): unknown => {
  if (typeof value === "string") return mutateString(key, value, account)
  if (typeof value === "number") return value + 1
  if (typeof value === "boolean") return !value
  if (Array.isArray(value)) {
    if (value.length === 0) return ["mutated"]
    const first = mutateValue(key, value[0], account)
    return [first, ...value.slice(1)]
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) return { mutated: true }
    const [firstKey, firstValue] = entries[0] as [string, unknown]
    return { ...(value as Record<string, unknown>), [firstKey]: mutateValue(firstKey, firstValue, account) }
  }
  return "mutated"
}

const genericMutationArgs = (tool: string, account: "work" | "personal"): Record<string, unknown> => {
  const cloudId = account === "work" ? EXPECTED_JIRA_FIXTURE.sites.work : EXPECTED_JIRA_FIXTURE.sites.personal
  if (tool === "addOrEditJiraIssueComment") return { cloudId, issueIdOrKey: "OPS-42", commentBody: "Personal fixture comment" }
  if (tool === "watchJiraIssue") return { cloudId, issueIdOrKey: "OPS-42", action: "watch" }
  return { cloudId, issueIdOrKey: "OPS-42" }
}

const deepFrozen = (value: unknown): boolean => {
  if (typeof value !== "object" || value === null) return true
  if (!Object.isFrozen(value)) return false
  return Object.values(value as Record<string, unknown>).every(deepFrozen)
}

describe("the programmatic Jira syntheticProviderFixture", () => {
  test("is trusted, matches the independent immutable pre-factory expectation, and has exact factory callbacks", async () => {
    expect(deepFrozen(EXPECTED_JIRA_FIXTURE)).toBe(true)
    const expectation = structuredClone(EXPECTED_JIRA_FIXTURE)
    const returned: SyntheticProviderFixture[] = []
    let calls = 0
    let seen: SyntheticProviderFixtureSpec | undefined
    const fixture = createFixture((spec: SyntheticProviderFixtureSpec) => {
      calls += 1
      seen = spec
      expect(Object.keys(spec).sort()).toEqual(["accounts", "answerAsk", "expectedEffects", "inputs", "mcp", "plugin", "state"])
      expect(spec.fetch).toBeUndefined()
      expect(spec.uncertain).toBeUndefined()
      expect(spec.plugin).toBe(expectation.plugin)
      expect(spec.accounts).toEqual(expectation.accounts)
      expect(spec.state).toEqual(expectation.state)
      expect(spec.inputs).toEqual(expectation.inputs)
      expect(spec.expectedEffects).toEqual(expectation.expectedEffects)
      expect(spec.mcp?.tools).toEqual(expectation.mcp.tools)
      expect(Object.keys(spec.mcp ?? {}).sort()).toEqual(["call", "tools"])
      expect(typeof spec.answerAsk).toBe("function")
      expect(typeof spec.mcp?.call).toBe("function")
      const made = syntheticProviderFixture(spec)
      returned.push(made)
      return made
    })
    expect(calls).toBe(1)
    expect(seen).toBeDefined()
    expect(fixture).toBe(returned[0])
    expect(isTrustedSyntheticFixture(fixture)).toBe(true)
    expect(Object.keys(fixture).sort()).toEqual(["accounts", "expectedEffects", "inputs", "kind", "plugin", "state"])
    expect(fixture.kind).toBe("synthetic-provider-fixture")
    expect(fixture.plugin).toBe(expectation.plugin)
    expect(fixture.accounts).toEqual(expectation.accounts)
    expect(fixture.state).toEqual(expectation.state)
    expect(fixture.inputs).toEqual(expectation.inputs)
    expect(fixture.expectedEffects).toEqual(expectation.expectedEffects)
    expect(fixture.uncertain).toBeUndefined()

    for (const account of expectation.accounts) expect(account.credential).toMatch(/^synthetic-/)
    expect(Object.keys(fixture.inputs).sort()).toEqual(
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
    expect(fixture.inputs["plan_revoke"]).toEqual({})
    expect(fixture.inputs["accounts_add"]).toEqual({ alias: "fixturetemp", profile: {}, label: "Fixture Dynamic", ownerId: "atlassian:acc-fixture-dynamic" })
    expect(fixture.inputs["accounts_remove"]).toEqual({ alias: "fixturetemp" })
    for (const action of manifest.actions) expect(fixture.inputs[action.preview], action.id).toEqual(EXPECTED_JIRA_FIXTURE.actionInputs[action.id])

    const expectedKeys = [...actionCommits, ...mutatingTools.map((tool) => `mcp:${tool}`)].sort()
    expect(Object.keys(fixture.expectedEffects).sort()).toEqual(expectedKeys)
    expect(Object.keys(fixture.expectedEffects)).toHaveLength(34)
    expect(Object.keys(EXPECTED_JIRA_FIXTURE.personal.expectedEffects).sort()).toEqual(expectedKeys)
    for (const [method, expected] of Object.entries(fixture.expectedEffects)) {
      expect(expected.account, method).toBe("work")
      expect(expected.operation, method).toMatch(/^jira\./)
      expect(expected.target, method).not.toBe("")
      expect(expected.state.path, method).toEqual(["resources", "work", expected.state.path[2]])
      expect(sameJson(expected.state.before, expected.state.after), method).toBe(false)
      const personal = EXPECTED_JIRA_FIXTURE.personal.expectedEffects[method]
      expect(personal?.account, method).toBe("personal")
      expect(personal?.state.path, method).toEqual(["resources", "personal", personal?.state.path[2]])
    }
    expect(Object.hasOwn(fixture.expectedEffects, "commit_revoke")).toBe(false)
    expect(Object.hasOwn(fixture.expectedEffects, "accounts_add")).toBe(false)
    expect(Object.hasOwn(fixture.expectedEffects, "accounts_remove")).toBe(false)

    expect(isTrustedSyntheticFixture(createFixture(syntheticProviderFixture))).toBe(true)
    expect(isTrustedSyntheticFixture({ ...jiraSyntheticFixture })).toBe(false)
    const defaultFixture = createFixture()
    expect(defaultFixture).not.toBe(fixture)
    expect(defaultFixture.plugin).toBe(expectation.plugin)
    expect(defaultFixture.accounts).toEqual(expectation.accounts)
    expect(defaultFixture.state).toEqual(expectation.state)
    expect(defaultFixture.inputs).toEqual(expectation.inputs)
    expect(defaultFixture.expectedEffects).toEqual(expectation.expectedEffects)
    expect(createJiraFixtureState()).toEqual(createJiraFixtureState())
    expect(createJiraFixtureState()).not.toBe(createJiraFixtureState())
    expect(createJiraFixtureState()).toEqual(expectation.state)

    expect(JIRA_FIXTURE_SITES).toEqual(expectation.sites)
    expect(JIRA_ACTION_INPUTS).toEqual(expectation.actionInputs)
    expect(JIRA_ACTION_VENDOR_PAYLOADS).toEqual(expectation.actionVendorPayloads)
    expect(JIRA_RAW_MUTATION_ARGUMENTS).toEqual(expectation.rawMutationArguments)
    expect(JIRA_PERSONAL_ACTION_INPUTS).toEqual(expectation.personal.actionInputs)
    expect(JIRA_PERSONAL_ACTION_VENDOR_PAYLOADS).toEqual(expectation.personal.actionVendorPayloads)
    expect(JIRA_PERSONAL_RAW_MUTATION_ARGUMENTS).toEqual(expectation.personal.rawMutationArguments)
    expect(JIRA_MCP_TOOLS).toEqual(expectation.mcp.tools)
    expect(JIRA_MCP_TOOLS).toHaveLength(55)
    expect(JIRA_MCP_TOOLS.filter((tool) => tool.mutating === true)).toHaveLength(22)

    if (seen === undefined) throw new Error("the injected factory was not called")
    const mcpCall = seen.mcp?.call
    if (mcpCall === undefined) throw new Error("the fixture spec has no MCP call callback")
    const askInput = Object.freeze({ action: "jira.commit_comment", resources: ["work:addOrEditJiraIssueComment"], probe: "normal" as const })
    for (const probe of ["normal", "approval", "repeat", "uncertain"] as const) {
      expect(seen.answerAsk?.({ action: "jira.commit_comment", resources: ["work:addOrEditJiraIssueComment"], probe }), probe).toBe("approve")
    }
    expect(seen.answerAsk?.(askInput)).toBe("approve")
    expect(askInput.probe).toBe("normal")
    expect(seen.answerAsk?.({ action: "jira.commit_comment", resources: ["work:addOrEditJiraIssueComment"], probe: "refusal" })).toBe("deny")
    expect(seen.answerAsk?.({ action: "jira.accounts_remove", resources: ["default:accounts.remove"], probe: "refusal" })).toBe("deny")

    for (const account of ["work", "personal"] as const) {
      const callbackState = structuredClone(expectation.state) as unknown as Record<string, unknown>
      const callbackBefore = structuredClone(callbackState)
      const callbackEffects: SyntheticEffectInput[] = []
      const payload = account === "work" ? EXPECTED_JIRA_FIXTURE.actionVendorPayloads["commit_comment"] : EXPECTED_JIRA_FIXTURE.personal.actionVendorPayloads["commit_comment"]
      const callbackContext: SyntheticProviderContext = {
        state: callbackState,
        account,
        credentials: { work: "synthetic-jira-work", personal: "synthetic-jira-personal" },
        recordEffect(effect) {
          callbackEffects.push(effect)
        },
      }
      const answer = await mcpCall({ server: `jira-${account}`, account, tool: "addOrEditJiraIssueComment", arguments: structuredClone(payload) as Record<string, unknown> }, callbackContext)
      expect(answer, `${account} callback answer`).toEqual(expectedResponseFor(account, "commit_comment"))
      expect(callbackEffects, `${account} callback effect`).toHaveLength(1)
      expect(effectProblems(callbackEffects, callbackBefore, callbackState, expectedFor(account, "commit_comment")), `${account} callback state`).toEqual([])
      const refusedState = structuredClone(expectation.state) as unknown as Record<string, unknown>
      const refusedSnapshot = structuredClone(refusedState)
      const refusedEffects: SyntheticEffectInput[] = []
      await expect(
        mcpCall(
          { server: `jira-${account}`, account, tool: "addOrEditJiraIssueComment", arguments: { ...(structuredClone(payload) as Record<string, unknown>), extra: true } },
          { state: refusedState, account, credentials: { work: "synthetic-jira-work", personal: "synthetic-jira-personal" }, recordEffect: (effect) => refusedEffects.push(effect) },
        ),
      ).rejects.toThrow(/does not declare argument/)
      expect(refusedEffects).toEqual([])
      expect(refusedState).toEqual(refusedSnapshot)
    }
    expect(EXPECTED_JIRA_FIXTURE).toEqual(expectation)
    expect(deepFrozen(EXPECTED_JIRA_FIXTURE)).toBe(true)
  })

  test("drives all 34 positives on both profiles with exact responses, effects and deep sibling snapshots", async () => {
    for (const account of ["work", "personal"] as const) {
      const sibling = account === "work" ? "personal" : "work"
      const cases = account === "work" ? workCases : personalCases
      expect(cases).toHaveLength(34)
      for (const entry of cases) {
        const initial = createJiraFixtureState() as unknown as Record<string, unknown>
        const initialSnapshot = structuredClone(initial)
        const result = await attemptAdapter(entry.tool, entry.args, {
          state: createJiraFixtureState() as unknown as Record<string, unknown>,
          account,
          server: `jira-${account}`,
        })
        expect(result.ok, `${entry.label} failed: ${result.error}`).toBe(true)
        expect(result.response, entry.label).toEqual(expectedResponseFor(account, entry.expectedKey))
        expect(result.attempts, entry.label).toBe(1)
        const expected = expectedFor(account, entry.expectedKey)
        expect(effectProblems(result.effects, initialSnapshot, result.state, expected), entry.label).toEqual([])
        expect(result.effects[0]?.account, entry.label).toBe(account)
        expect(result.effects[0]?.detail, entry.label).toEqual({
          tool: entry.tool,
          collection: expected?.state.path.at(-1),
        })
        expect(atPath(result.state, ["resources", sibling]).value, `${entry.label} sibling resources snapshot`).toEqual(
          atPath(initialSnapshot, ["resources", sibling]).value,
        )
        expect(atPath(result.state, ["accounts", sibling]).value, `${entry.label} sibling account snapshot`).toEqual(
          atPath(initialSnapshot, ["accounts", sibling]).value,
        )
        expect(atPath(result.state, ["accounts"]).value, `${entry.label} accounts snapshot`).toEqual(atPath(initialSnapshot, ["accounts"]).value)
        const targetCollection = expected?.state.path[2]
        for (const collection of Object.keys((initial as { resources: Record<string, Record<string, unknown>> }).resources[account] ?? {})) {
          if (collection === targetCollection) continue
          expect(
            atPath(result.state, ["resources", account, collection]).value,
            `${entry.label} ${account}.${collection} sibling collection snapshot`,
          ).toEqual(atPath(initialSnapshot, ["resources", account, collection]).value)
        }
      }
    }
  })

  test("rejects unknown extra arguments, wrong servers, wrong accounts and foreign tool names before any effect", async () => {
    for (const account of ["work", "personal"] as const) {
      for (const entry of account === "work" ? workCases : personalCases) {
        const extraState = createJiraFixtureState() as unknown as Record<string, unknown>
        const extraSnapshot = structuredClone(extraState)
        const extra = await attemptAdapter(entry.tool, { ...entry.args, __undeclared_argument: "sentinel" }, { state: extraState, account })
        expect(extra.ok, `${entry.label} extra argument`).toBe(false)
        expect(extra.error, entry.label).toMatch(/does not declare argument/)
        expect(extra.attempts, entry.label).toBe(1)
        expect(extra.effects, entry.label).toEqual([])
        expect(extraState, `${entry.label} extra argument mutated state`).toEqual(extraSnapshot)

        const serverState = createJiraFixtureState() as unknown as Record<string, unknown>
        const serverSnapshot = structuredClone(serverState)
        const wrongServer = await attemptAdapter(entry.tool, entry.args, {
          state: serverState,
          account,
          server: account === "work" ? "jira-personal" : "jira-work",
        })
        expect(wrongServer.ok, `${entry.label} server mismatch`).toBe(false)
        expect(wrongServer.error, entry.label).toMatch(new RegExp(`does not match account ${account}`))
        expect(wrongServer.attempts).toBe(1)
        expect(wrongServer.effects).toEqual([])
        expect(serverState, `${entry.label} server mismatch mutated state`).toEqual(serverSnapshot)

        const accountState = createJiraFixtureState() as unknown as Record<string, unknown>
        const accountSnapshot = structuredClone(accountState)
        const wrongAccount = await attemptAdapter(entry.tool, entry.args, {
          state: accountState,
          account,
          server: account === "work" ? "jira-personal" : "jira-work",
          callAccount: account === "work" ? "personal" : "work",
          contextAccount: account,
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
          account,
          server: `jira-${account}`,
          callAccount: account,
          contextAccount: account === "work" ? "personal" : "work",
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
          account,
          server: account === "work" ? "jira-personal" : "jira-work",
          callAccount: undefined,
          contextAccount: undefined,
        })
        expect(noAccount.ok, `${entry.label} missing account`).toBe(false)
        expect(noAccount.error).toMatch(/names no account|does not match account/)
        expect(noAccount.effects).toEqual([])
        expect(noAccountState).toEqual(noAccountSnapshot)
      }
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
    const foreign = await attemptAdapter("getJiraIssue", { cloudId: EXPECTED_JIRA_FIXTURE.sites.work, issueIdOrKey: "OPS-42" }, { state: foreignState, server: "affinity-work" })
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
  })

  test("detects changed and missing payload fields on both profiles and proves every refusal has zero effects", async () => {
    for (const account of ["work", "personal"] as const) {
      for (const entry of account === "work" ? workCases : personalCases) {
        const initial = createJiraFixtureState() as unknown as Record<string, unknown>
        const expected = expectedFor(account, entry.expectedKey)
        for (const key of Object.keys(entry.args)) {
          const args = structuredClone(entry.args)
          args[key] = mutateValue(key, args[key], account)
          const state = createJiraFixtureState() as unknown as Record<string, unknown>
          const snapshot = structuredClone(state)
          const result = await attemptAdapter(entry.tool, args, { state, account, server: `jira-${account}` })
          if (!result.ok) {
            expect(result.effects, `${entry.label} changed ${key} refusal effects`).toEqual([])
            expect(result.attempts, `${entry.label} changed ${key} refusal attempts`).toBe(1)
            expect(state, `${entry.label} changed ${key} refusal state`).toEqual(snapshot)
            continue
          }
          const problems = effectProblems(result.effects, initial, result.state, expected)
          expect(problems.length, `${entry.label} changing ${key} to ${JSON.stringify(args[key])} was accepted`).toBeGreaterThan(0)
        }
        for (const key of Object.keys(entry.args)) {
          const args = structuredClone(entry.args)
          delete args[key]
          const state = createJiraFixtureState() as unknown as Record<string, unknown>
          const snapshot = structuredClone(state)
          const result = await attemptAdapter(entry.tool, args, { state, account, server: `jira-${account}` })
          if (!result.ok) {
            expect(result.effects, `${entry.label} missing ${key} refusal effects`).toEqual([])
            expect(result.attempts, `${entry.label} missing ${key} refusal attempts`).toBe(1)
            expect(state, `${entry.label} missing ${key} refusal state`).toEqual(snapshot)
            continue
          }
          const problems = effectProblems(result.effects, initial, result.state, expected)
          expect(problems.length, `${entry.label} removing ${key} was accepted unchanged`).toBeGreaterThan(0)
        }
        const emptyState = createJiraFixtureState() as unknown as Record<string, unknown>
        const emptySnapshot = structuredClone(emptyState)
        const empty = await attemptAdapter(entry.tool, {}, { state: emptyState, account })
        expect(empty.ok, `${entry.label} empty arguments`).toBe(false)
        expect(empty.effects).toEqual([])
        expect(empty.attempts).toBe(1)
        expect(emptyState).toEqual(emptySnapshot)
      }
    }

    for (const account of ["work", "personal"] as const) {
      const cloudId = account === "work" ? EXPECTED_JIRA_FIXTURE.sites.work : EXPECTED_JIRA_FIXTURE.sites.personal
      const state = createJiraFixtureState() as unknown as Record<string, unknown>
      const snapshot = structuredClone(state)
      const mixed = await attemptAdapter(
        "editJiraIssue",
        {
          cloudId,
          issueIdOrKey: "OPS-42",
          fields: [
            { name: "Summary", value: "This valid summary must not be applied" },
            { name: "Unsupported", value: "Rejected field" },
          ],
        },
        { state, account, server: `jira-${account}` },
      )
      expect(mixed.ok, `${account} mixed field rejection`).toBe(false)
      expect(mixed.error).toMatch(/does not support field Unsupported/)
      expect(mixed.attempts).toBe(1)
      expect(mixed.effects).toEqual([])
      expect(state, `${account} mixed field refusal changed state`).toEqual(snapshot)

      const invalidValue = await attemptAdapter(
        "editJiraIssue",
        {
          cloudId,
          issueIdOrKey: "OPS-42",
          fields: [
            { name: "Summary", value: "This valid summary must not be applied" },
            { name: "Summary", id: "summary", value: "" },
          ],
        },
        { state, account, server: `jira-${account}` },
      )
      expect(invalidValue.ok).toBe(false)
      expect(invalidValue.effects).toEqual([])
      expect(state).toEqual(snapshot)
    }
  })

  test("answers reads faithfully or refuses honestly with effect-free state on both profiles", async () => {
    const readArgs = (site: string, personId: string): readonly (readonly [string, Record<string, unknown>, boolean])[] => [
      ["atlassianUserInfo", {}, true],
      ["getAccessibleAtlassianResources", {}, true],
      ["getJiraCurrentUser", {}, true],
      ["getContentFormatGuide", {}, true],
      ["getJiraIssue", { cloudId: site, issueIdOrKey: "OPS-42" }, true],
      [
        "searchJiraIssuesUsingJql",
        { cloudId: site, jql: 'assignee = currentUser() OR reporter = currentUser() OR watcher = currentUser() AND updated >= "-60000m" ORDER BY updated ASC, key ASC', maxResults: 100 },
        true,
      ],
      ["listJiraBoards", { cloudId: site, maxResults: 50 }, true],
      ["listJiraBoardSprints", { cloudId: site, boardId: 7, state: "all", maxResults: 50 }, true],
      ["getJiraBoardConfig", { cloudId: site, boardId: 7 }, true],
      ["getJiraBoardIssueData", { cloudId: site, boardId: 7 }, true],
      ["getJiraBoardSprintData", { cloudId: site, boardId: 7, state: "all" }, true],
      ["listJiraProjects", { cloudId: site, maxResults: 50 }, true],
      ["getJiraProjectVersions", { cloudId: site, projectIdOrKey: "OPS", maxResults: 50 }, true],
      ["getJiraProjectVersionRelatedWork", { cloudId: site, versionId: "OPS-v2" }, true],
      ["listJiraFilters", { cloudId: site, maxResults: 50 }, true],
      ["getJiraScreen", { cloudId: site, screenId: "screen-1" }, true],
      ["getJiraUser", { cloudId: site, accountId: personId }, true],
      ["listJiraIssueAssignableUsers", { cloudId: site, issueIdOrKey: "OPS-42", query: "Ana" }, true],
      ["listJiraIssueComments", { cloudId: site, issueIdOrKey: "OPS-42" }, true],
      ["listJiraIssueLinkTypes", { cloudId: site }, true],
      ["listJiraIssueRemoteIssueLinks", { cloudId: site, issueIdOrKey: "OPS-42" }, true],
      ["listJiraIssueTransitions", { cloudId: site, issueIdOrKey: "OPS-42" }, true],
      ["listJiraIssueWorklogs", { cloudId: site, issueIdOrKey: "OPS-43" }, true],
      ["listJiraStatuses", { cloudId: site }, true],
      ["lookupJiraAccountId", { cloudId: site, query: "Ana" }, true],
      ["getJiraEntityProperty", { cloudId: site, entityType: "issue", entityId: "OPS-43", propertyKey: "fixture.raw.property" }, false],
      ["getJiraIssueTypeMetaWithFields", { cloudId: site, projectIdOrKey: "OPS" }, false],
      ["getJiraWorkflowEditorLink", { cloudId: site, workflowId: "workflow-1" }, false],
      ["getJiraWorkflows", { cloudId: site }, false],
      ["listJiraDashboards", { cloudId: site }, false],
      ["listJiraIssueChangelogs", { cloudId: site, issueIdOrKey: "OPS-42" }, false],
      ["listJiraProjectComponents", { cloudId: site, projectIdOrKey: "OPS" }, false],
      ["listJiraProjectIssueTypesMetadata", { cloudId: site, projectIdOrKey: "OPS" }, false],
    ]
    expect(readArgs("site", "acc-fixture-work-ana").map(([tool]) => tool).sort()).toEqual(
      JIRA_MCP_TOOLS.filter((tool) => tool.mutating !== true)
        .map((tool) => tool.name)
        .sort(),
    )
    for (const account of ["work", "personal"] as const) {
      const site = account === "work" ? EXPECTED_JIRA_FIXTURE.sites.work : EXPECTED_JIRA_FIXTURE.sites.personal
      const expectedAccount = (EXPECTED_JIRA_FIXTURE.state as { accounts: Record<string, { person: { accountId: string; displayName: string } }> }).accounts[account]
      if (expectedAccount === undefined) throw new Error(`the expectation has no ${account} account`)
      const person = expectedAccount.person
      const state = createJiraFixtureState() as unknown as Record<string, unknown>
      const before = structuredClone(state)
      for (const [tool, args, expectedSuccess] of readArgs(site, person.accountId)) {
        const result = await attemptAdapter(tool, args, { state, account, server: `jira-${account}` })
        expect(result.attempts, tool).toBe(1)
        expect(result.effects, tool).toEqual([])
        expect(state, `${account} ${tool} changed state`).toEqual(before)
        if (expectedSuccess) {
          expect(result.ok, `${account} ${tool}: ${result.error}`).toBe(true)
          expect(result.response, `${account} ${tool}`).toBeDefined()
        } else {
          expect(result.ok, `${account} ${tool} should refuse`).toBe(false)
          if (tool === "getJiraEntityProperty") expect(result.error, tool).toMatch(/has no property/)
          else expect(result.error, tool).toMatch(/does not model/)
        }
      }
      const current = await attemptAdapter("atlassianUserInfo", {}, { state, account })
      expect(current.response).toEqual({ data: { accountId: person.accountId, displayName: person.displayName } })
      const comments = await attemptAdapter("listJiraIssueComments", { cloudId: site, issueIdOrKey: "OPS-42" }, { state, account })
      expect(comments.ok).toBe(true)
      expect(comments.response).toEqual({
        data: {
          values: ((EXPECTED_JIRA_FIXTURE.state as { resources: Record<string, { comments: unknown[] }> }).resources[account]?.comments ?? []).filter(
            (comment) => (comment as { issueKey: string }).issueKey === "OPS-42",
          ),
          isLast: true,
        },
      })
      const worklogs = await attemptAdapter("listJiraIssueWorklogs", { cloudId: site, issueIdOrKey: "OPS-43" }, { state, account })
      expect(worklogs.ok).toBe(true)
      expect(worklogs.response).toEqual({
        data: {
          values: ((EXPECTED_JIRA_FIXTURE.state as { resources: Record<string, { worklogs: unknown[] }> }).resources[account]?.worklogs ?? []).filter(
            (worklog) => (worklog as { issueKey: string }).issueKey === "OPS-43",
          ),
          isLast: true,
        },
      })

      const validComments = await attemptAdapter("listJiraIssueComments", { cloudId: site, issueIdOrKey: "OPS-43" }, { state: createJiraFixtureState() as unknown as Record<string, unknown>, account })
      expect(validComments.ok).toBe(true)
      expect(validComments.response).toEqual({
        data: {
          values: ((EXPECTED_JIRA_FIXTURE.state as { resources: Record<string, { comments: unknown[] }> }).resources[account]?.comments ?? []).filter(
            (comment) => (comment as { issueKey: string }).issueKey === "OPS-43",
          ),
          isLast: true,
        },
      })
      const missingIssueState = createJiraFixtureState() as unknown as Record<string, unknown>
      const missingIssueSnapshot = structuredClone(missingIssueState)
      const missingIssue = await attemptAdapter("listJiraIssueComments", { cloudId: site, issueIdOrKey: "NOPE-1" }, { state: missingIssueState, account })
      expect(missingIssue.ok, "listJiraIssueComments does not fabricate a null issue success").toBe(false)
      expect(missingIssue.error).toMatch(/issue does not exist/)
      expect(missingIssue.effects).toEqual([])
      expect(missingIssueState).toEqual(missingIssueSnapshot)
      const missingSite = await attemptAdapter("listJiraIssueComments", { issueIdOrKey: "OPS-42" }, { state: missingIssueState, account })
      expect(missingSite.ok).toBe(false)
      expect(missingSite.error).toMatch(/requires argument cloudId/)
      expect(missingIssueState).toEqual(missingIssueSnapshot)
      expect(missingSite.effects).toEqual([])
      const wrongSite = await attemptAdapter(
        "listJiraIssueComments",
        { cloudId: account === "work" ? EXPECTED_JIRA_FIXTURE.sites.personal : EXPECTED_JIRA_FIXTURE.sites.work, issueIdOrKey: "OPS-42" },
        { state: missingIssueState, account },
      )
      expect(wrongSite.ok, "listJiraIssueComments rejects another account's site").toBe(false)
      expect(wrongSite.error).toMatch(/is not a site for/)
      expect(wrongSite.effects).toEqual([])
      expect(missingIssueState).toEqual(missingIssueSnapshot)
    }

    const state = createJiraFixtureState() as unknown as Record<string, unknown>
    const snapshot = structuredClone(state)
    const extraRead = await attemptAdapter("getJiraCurrentUser", { __undeclared_argument: "sentinel" }, { state })
    expect(extraRead.ok).toBe(false)
    expect(extraRead.error).toMatch(/does not declare argument/)
    expect(extraRead.effects).toEqual([])
    expect(state).toEqual(snapshot)

    const personalState = createJiraFixtureState() as unknown as Record<string, unknown>
    const workBefore = structuredClone(atPath(personalState, ["resources", "work"]).value)
    const personal = await attemptAdapter("addOrEditJiraIssueComment", genericMutationArgs("addOrEditJiraIssueComment", "personal"), {
      state: personalState,
      account: "personal",
    })
    expect(personal.ok, personal.error).toBe(true)
    expect(personal.effects).toEqual([
      { operation: "jira.addOrEditJiraIssueComment", account: "personal", target: "9002", detail: { tool: "addOrEditJiraIssueComment", collection: "comments" } },
    ])
    expect(atPath(personalState, ["resources", "work"]).value).toEqual(workBefore)
  })

  test("preserves explicit null values and keeps complete ordered state and effect-detail negative controls", async () => {
    for (const account of ["work", "personal"] as const) {
      const site = account === "work" ? EXPECTED_JIRA_FIXTURE.sites.work : EXPECTED_JIRA_FIXTURE.sites.personal
      const state = createJiraFixtureState() as unknown as Record<string, unknown>
      const before = structuredClone(state)
      const result = await attemptAdapter(
        "editJiraIssue",
        { cloudId: site, issueIdOrKey: "OPS-42", fields: { assignee: null } },
        { state, account, server: `jira-${account}` },
      )
      expect(result.ok, result.error).toBe(true)
      expect(result.response).toEqual({ data: { key: "OPS-42", updated: "2026-11-25T09:00:00.000+0000" } })
      const issue = (atPath(state, ["resources", account, "issues"]).value as Record<string, unknown>[]).find((entry) => entry["key"] === "OPS-42")
      expect(issue?.["assignee"]).toBeNull()
      expect(result.effects).toEqual([
        { operation: "jira.editJiraIssue", account, target: "OPS-42", detail: { tool: "editJiraIssue", collection: "issues" } },
      ])
      const expected: SyntheticExpectedEffect = {
        operation: "jira.editJiraIssue",
        account,
        target: "OPS-42",
        state: {
          path: ["resources", account, "issues"],
          identity: { key: "OPS-42" },
          before: (atPath(before, ["resources", account, "issues"]).value as Record<string, unknown>[]).find((entry) => entry["key"] === "OPS-42"),
          after: issue,
        },
      }
      expect(effectProblems(result.effects, before, state, expected)).toEqual([])
    }

  })

  test("records complete provider attempts around refusals, success and applied response loss", async () => {
    const provider = createJiraFixtureProvider()
    const initial = createJiraFixtureState() as unknown as Record<string, unknown>
    const tools = await provider.ctx.tool.list()
    const commentTool = tools.find((tool) => tool.id === toolAction("jira-work", "addOrEditJiraIssueComment"))
    if (commentTool === undefined) throw new Error("the provider has no work comment tool")
    const valid = EXPECTED_JIRA_FIXTURE.actionVendorPayloads["commit_comment"] as Record<string, unknown>
    const invalid = { ...structuredClone(valid), __undeclared_argument: "sentinel" }
    await expect(commentTool.execute(invalid)).rejects.toThrow(/does not declare argument/)
    expect(provider.attempts).toEqual([
      {
        tool: "addOrEditJiraIssueComment",
        server: "jira-work",
        account: "work",
        arguments: invalid,
        ok: false,
        error: expect.stringContaining("does not declare argument"),
      },
    ])
    expect(provider.effects).toEqual([])
    expect(provider.state).toEqual(initial)

    const succeeded = await commentTool.execute(valid)
    expect(succeeded).toEqual({ output: EXPECTED_WORK_RESPONSES["commit_comment"] })
    expect(provider.attempts).toHaveLength(2)
    expect(provider.attempts[1]).toEqual({ tool: "addOrEditJiraIssueComment", server: "jira-work", account: "work", arguments: valid, ok: true })
    expect(provider.attempts[1]).not.toHaveProperty("error")
    expect(provider.effects).toEqual([
      {
        tool: "addOrEditJiraIssueComment",
        account: "work",
        arguments: valid,
        effect: {
          operation: "jira.addOrEditJiraIssueComment",
          account: "work",
          target: "9002",
          detail: { tool: "addOrEditJiraIssueComment", collection: "comments" },
        },
      },
    ])
    const afterSuccess = structuredClone(provider.state)
    expect(effectProblems(provider.effects.map((entry) => entry.effect), initial, provider.state, EXPECTED_JIRA_FIXTURE.expectedEffects["commit_comment"])).toEqual([])

    await expect(commentTool.execute(invalid)).rejects.toThrow(/does not declare argument/)
    expect(provider.attempts).toHaveLength(3)
    expect(provider.attempts[2]).toMatchObject({ tool: "addOrEditJiraIssueComment", account: "work", ok: false, arguments: invalid })
    expect(provider.effects).toHaveLength(1)
    expect(provider.state).toEqual(afterSuccess)

    const retainedProvider = createJiraFixtureProvider()
    retainedProvider.failAfterEffectOnce("addOrEditJiraIssueComment")
    const retainedTools = await retainedProvider.ctx.tool.list()
    const retainedComment = retainedTools.find((tool) => tool.id === toolAction("jira-work", "addOrEditJiraIssueComment"))
    if (retainedComment === undefined) throw new Error("the provider has no retained comment tool")
    await expect(retainedComment.execute(valid)).rejects.toThrow(/lost the addOrEditJiraIssueComment response after the effect was applied/)
    expect(retainedProvider.attempts).toHaveLength(1)
    expect(retainedProvider.attempts[0]).toMatchObject({
      tool: "addOrEditJiraIssueComment",
      server: "jira-work",
      account: "work",
      arguments: valid,
      ok: false,
      error: expect.stringContaining("lost the addOrEditJiraIssueComment response after the effect was applied"),
    })
    expect(retainedProvider.effects).toHaveLength(1)
    expect(effectProblems(retainedProvider.effects.map((entry) => entry.effect), initial, retainedProvider.state, EXPECTED_JIRA_FIXTURE.expectedEffects["commit_comment"])).toEqual([])
    const afterLoss = structuredClone(retainedProvider.state)
    await expect(retainedComment.execute(invalid)).rejects.toThrow(/does not declare argument/)
    expect(retainedProvider.attempts).toHaveLength(2)
    expect(retainedProvider.attempts[1]).toMatchObject({ ok: false, arguments: invalid })
    expect(retainedProvider.effects).toHaveLength(1)
    expect(retainedProvider.state).toEqual(afterLoss)

    const personalProvider = createJiraFixtureProvider()
    const personalTools = await personalProvider.ctx.tool.list()
    const personalComment = personalTools.find((tool) => tool.id === toolAction("jira-personal", "addOrEditJiraIssueComment"))
    if (personalComment === undefined) throw new Error("the provider has no personal comment tool")
    const personalPayload = EXPECTED_JIRA_FIXTURE.personal.actionVendorPayloads["commit_comment"] as Record<string, unknown>
    const personalBefore = structuredClone(personalProvider.state)
    const personalResult = await personalComment.execute(personalPayload)
    expect(personalResult).toEqual({ output: EXPECTED_PERSONAL_RESPONSES["commit_comment"] })
    expect(personalProvider.attempts).toEqual([
      { tool: "addOrEditJiraIssueComment", server: "jira-personal", account: "personal", arguments: personalPayload, ok: true },
    ])
    expect(personalProvider.effects).toHaveLength(1)
    expect(effectProblems(personalProvider.effects.map((entry) => entry.effect), personalBefore, personalProvider.state, EXPECTED_JIRA_FIXTURE.personal.expectedEffects["commit_comment"])).toEqual([])
    expect(atPath(personalProvider.state, ["resources", "work"]).value).toEqual(atPath(personalBefore, ["resources", "work"]).value)

    const nullProvider = createJiraFixtureProvider()
    const nullTools = await nullProvider.ctx.tool.list()
    const editIssue = nullTools.find((tool) => tool.id === toolAction("jira-work", "editJiraIssue"))
    if (editIssue === undefined) throw new Error("the provider has no editJiraIssue tool")
    const nullArgs = { cloudId: EXPECTED_JIRA_FIXTURE.sites.work, issueIdOrKey: "OPS-42", fields: { assignee: null } }
    await expect(editIssue.execute(nullArgs)).resolves.toEqual({ output: { data: { key: "OPS-42", updated: "2026-11-25T09:00:00.000+0000" } } })
    const nullAttempt = nullProvider.attempts[0]
    if (nullAttempt === undefined) throw new Error("the null provider recorded no attempt")
    expect(nullAttempt.arguments).toEqual(nullArgs)
    expect((nullAttempt.arguments as { fields: { assignee: unknown } }).fields.assignee).toBeNull()
    const nullIssue = (atPath(nullProvider.state, ["resources", "work", "issues"]).value as Record<string, unknown>[]).find((entry) => entry["key"] === "OPS-42")
    expect(nullIssue?.["assignee"]).toBeNull()
  })

  test("negative controls fail on missing, doubled, misrouted, wrong-detail or stale effects and state", async () => {
    const initial = createJiraFixtureState() as unknown as Record<string, unknown>
    const expected = EXPECTED_JIRA_FIXTURE.expectedEffects["commit_comment"]
    if (expected === undefined) throw new Error("the expectation has no commit_comment")
    const result = await attemptAdapter("addOrEditJiraIssueComment", EXPECTED_JIRA_FIXTURE.actionVendorPayloads["commit_comment"] as Record<string, unknown>)
    expect(result.ok).toBe(true)
    const firstEffect = result.effects[0]
    if (firstEffect === undefined) throw new Error("the adapter recorded no comment effect")
    expect(effectProblems([], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([...result.effects, ...result.effects], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([{ ...firstEffect, operation: "jira.wrong" }], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([{ ...firstEffect, account: "personal" }], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([{ ...firstEffect, target: "9999" }], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([{ ...firstEffect, detail: { tool: "addOrEditJiraIssueComment", collection: "issues" } }], initial, result.state, expected)).not.toEqual([])
    expect(effectProblems([{ ...firstEffect, detail: undefined }], initial, result.state, expected)).not.toEqual([])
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
    const reordered = structuredClone(initial)
    const comments = atPath(reordered, ["resources", "work", "comments"]) as { value: Record<string, unknown>[] }
    const target = comments.value.find((entry) => entry["id"] === "9000")
    if (target === undefined) throw new Error("the fixture has no comment 9000")
    target["body"] = "Fixture action updated comment"
    comments.value.splice(comments.value.indexOf(target), 1)
    comments.value.push(target)
    expect(stateProblems(initial, reordered, EXPECTED_JIRA_FIXTURE.expectedEffects["commit_comment_update"])).toContain("target entity changed position")
    const createdFirst = structuredClone(initial)
    const createdComments = atPath(createdFirst, ["resources", "work", "comments"]) as { value: Record<string, unknown>[] }
    createdComments.value.unshift({ id: "9002", issueKey: "OPS-42", siteId: EXPECTED_JIRA_FIXTURE.sites.work, body: "Fixture action comment", author: "acc-fixture-work-ana" })
    expect(stateProblems(initial, createdFirst, expected)).toContain("created target entity is not at the end of the ordered collection")
    const wrongTransition: SyntheticExpectedEffect = {
      ...expected,
      state: { ...expected.state, after: { id: "9002", wrong: true } },
    }
    expect(stateProblems(initial, result.state, wrongTransition)).not.toEqual([])
    expect(stateProblems(initial, result.state, undefined)).toEqual(["no expected effect was declared"])
  })
})
