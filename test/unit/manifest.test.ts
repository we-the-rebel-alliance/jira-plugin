// The v2 manifest facts that keep the advertised methods, sources, actions and Jira-only scopes truthful against the
// real handler table and the shared contract validator.
import { checkManifest, manifestHash } from "@we-the-rebel-alliance/plugin-contract/manifest"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
import { IDENTITY_SERVICE } from "../../src/provider/atlassian.ts"
import { handlerDeps } from "../support/deps.ts"

describe("the v2 manifest", () => {
  test("validates as wire version 2 without changing its hashed value", () => {
    expect(manifest.version).toBe(2)
    const checked = checkManifest(manifest)
    expect(checked.ok, checked.ok ? "" : checked.problems.join("; ")).toBe(true)
    if (!checked.ok) return
    expect(manifestHash(checked.value)).toBe(manifestHash(manifest))
  })

  test("declares every handler method and no handler outside the manifest", () => {
    const { handlers } = handlerDeps()
    const declared = Object.keys(manifest.methods).filter((name) => !name.startsWith("mcp:")).sort()
    expect(Object.keys(handlers).sort()).toEqual(declared)
    for (const name of declared) {
      const method = manifest.methods[name]
      expect(method?.class, `${name} has no class`).toBeDefined()
      expect((handlers as unknown as Record<string, { run?: unknown }>)[name]?.run, `${name} has no run`).toBeTypeOf("function")
      if ((method?.operations ?? []).length > 0) expect(new Set(method?.operations).size, `${name} repeats an operation`).toBe(method?.operations?.length)
    }
  })

  test("pins the concrete MCP tools and refuses an unclassified wildcard", () => {
    expect(manifest.methods["mcp:*"], "a wildcard would classify unlisted tools loosely").toBeUndefined()
    const concrete = Object.entries(manifest.methods).filter(([name]) => name.startsWith("mcp:"))
    expect(concrete.length).toBe(55)
    for (const [name, method] of concrete) {
      const tool = name.slice("mcp:".length)
      expect(method.accounts ?? "none", `${name} takes no account`).toBe("none")
      expect(method.operations, `${name} asserts only its own tool`).toEqual([tool])
      expect(method.class).toBeDefined()
    }
  })

  test("classifies every source explicitly and advertises only supported signals", () => {
    expect(manifest.sources.map((source) => source.id)).toEqual(["jira.activity", "jira.issues", "jira.sprints"])
    for (const source of manifest.sources) {
      expect(source.category, `${source.id} category`).toBe("work")
      expect(source.private, `${source.id} privacy`).toBe(true)
      expect(source.cost).toEqual({ class: "free" })
      expect(source.maxBytes).toBe(65536)
      expect(source.scope, `${source.id} declares no filter, so consent is whole-source`).toBeUndefined()
      if (source.kind === "snapshot") expect(source.params, `${source.id} declares no params`).toBeUndefined()
      const method = manifest.methods[source.method]
      expect(method?.class, `${source.id} method is a read`).toBe("read")
      for (const operation of source.operations) expect(method?.operations, `${source.id} operation ${operation}`).toContain(operation)
    }
    expect(manifest.sources.find((source) => source.id === "jira.activity")?.signals).toEqual(["bus"])
    expect(manifest.sources.find((source) => source.id === "jira.activity")?.identityService).toBe(IDENTITY_SERVICE)
    expect(manifest.sources.find((source) => source.id === "jira.issues")?.signals).toEqual(["bus"])
    expect(manifest.sources.find((source) => source.id === "jira.sprints")?.signals).toBeUndefined()
  })

  test("previews declare only read checks, commits ask under all, and action-backed raw writes are hook-guarded", () => {
    const writes = new Set([
      "addOrEditJiraIssueComment",
      "createJiraIssue",
      "editJiraIssue",
      "transitionJiraIssue",
      "addOrEditJiraIssueWorklog",
      "createJiraIssueLink",
      "watchJiraIssue",
      "deleteJiraIssue",
    ])
    for (const action of manifest.actions) {
      const preview = manifest.methods[action.preview]
      const commit = manifest.methods[action.commit]
      expect(commit?.effect, `${action.commit} asks even under all`).toBe("ask")
      if (action.id === "jira.revoke") {
        expect(preview?.operations).toBeUndefined()
        expect(commit?.operations).toBeUndefined()
        continue
      }
      expect(preview?.operations).toEqual(
        action.id === "jira.issue-delete"
          ? ["atlassianUserInfo", "getAccessibleAtlassianResources", "getJiraIssue"]
          : ["atlassianUserInfo", "getAccessibleAtlassianResources"],
      )
      for (const operation of preview?.operations ?? []) expect(writes.has(operation)).toBe(false)
      expect(commit?.operations?.[0]).toBe("atlassianUserInfo")
      expect(commit?.operations?.[1]).toBe("getAccessibleAtlassianResources")
      expect(commit?.operations).toHaveLength(3)
      expect(writes.has(commit?.operations?.[2] ?? "")).toBe(true)
    }
    expect(manifest.methods.revoke?.effect).toBe("ask")
    for (const [name, method] of Object.entries(manifest.methods)) {
      if (!name.startsWith("mcp:")) continue
      const tool = name.slice("mcp:".length)
      if (method.class === "read") expect(method.effect, `${name} read stays allowed`).toBeUndefined()
      else if (writes.has(tool)) expect(method.effect, `${name} is hook-guarded ask`).toBe("ask")
      else if (method.class === "write") expect(method.effect, `${name} non-action write follows its class`).toBeUndefined()
      else expect(method.effect, `${name} strict non-action raw tool asks`).toBe("ask")
    }
  })

  test("every action has a title, description, combined effects, explicit reversibility and no unsupported undo", () => {
    for (const action of manifest.actions) {
      expect(action.title.trim().length, `${action.id} title`).toBeGreaterThan(0)
      expect(action.description.trim().length, `${action.id} description`).toBeGreaterThan(0)
      expect(action.effects.length, `${action.id} effects`).toBeGreaterThan(0)
      expect(new Set(action.effects).size, `${action.id} repeats an effect`).toBe(action.effects.length)
      if (action.effects.includes("local")) expect(action.effects, `${action.id} local is exclusive`).toEqual(["local"])
      expect(typeof action.reversible, `${action.id} declares reversibility`).toBe("boolean")
      expect(Object.hasOwn(action, "effect"), `${action.id} has no legacy effect field`).toBe(false)
      if (action.reversible) expect(action.undo, `${action.id} claims a real undo action`).toBeDefined()
      else expect(action.undo, `${action.id} has no undo reference`).toBeUndefined()
    }
  })
})
