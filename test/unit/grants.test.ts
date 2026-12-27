// A preview's and commit's fenced `act()` session carries one allow for each operation its method declares. Both
// resolve the signed-in account and Jira resources; only a commit declares its write tool. This test compiles each
// action's own fenced rules and proves the reads, the action's own tool and the commit method are the only allows.
import { actSessionRules, toolAction } from "@we-the-rebel-alliance/plugin-contract/access"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"

/** The fenced session rules for one action phase, as `act` compiles them for a grant to `work`. */
function fenced(action: (typeof manifest.actions)[number], phase: "preview" | "commit") {
  const result = actSessionRules(
    manifest,
    action,
    { action: action.id, account: "work" },
    phase,
    ["work", "personal"],
  )
  if (!result.ok) throw new Error(result.problems.join("; "))
  return result.value
}

describe("each commit's fenced grant", () => {
  for (const action of manifest.actions) {
    if (action.id === "jira.revoke") continue
    test(`${action.id} preview allows only its read checks and its own method`, () => {
      const rules = fenced(action, "preview")
      const allowed = new Set(rules.filter((rule) => rule.effect === "allow").map((rule) => rule.action))
      expect(rules[0]).toEqual({ action: "*", resource: "*", effect: "deny" })
      expect(allowed.has(`jira.${action.preview}`)).toBe(true)
      expect(allowed.has(toolAction("jira-work", "atlassianUserInfo"))).toBe(true)
      expect(allowed.has(toolAction("jira-work", "getAccessibleAtlassianResources"))).toBe(true)
      const writeTool = manifest.methods[action.commit]?.operations?.find((operation) => operation !== "atlassianUserInfo" && operation !== "getAccessibleAtlassianResources")
      if (writeTool === undefined) throw new Error(`${action.commit} declares no write tool`)
      expect(allowed.has(toolAction("jira-work", writeTool)), `${action.preview} must not allow ${writeTool}`).toBe(false)
      if (action.id === "jira.issue-delete") {
        expect(allowed.has(toolAction("jira-work", "getJiraIssue"))).toBe(true)
        expect(allowed.size).toBe(4)
      } else {
        expect(allowed.size).toBe(3)
      }
    })

    test(`${action.id} commit allows the identity and site checks beside its own tool`, () => {
      const rules = fenced(action, "commit")
      const allowed = new Set(rules.filter((rule) => rule.effect === "allow").map((rule) => rule.action))
      expect(rules[0]).toEqual({ action: "*", resource: "*", effect: "deny" })
      expect(allowed.has(`jira.${action.commit}`)).toBe(true)
      expect(allowed.has(toolAction("jira-work", "atlassianUserInfo"))).toBe(true)
      expect(allowed.has(toolAction("jira-work", "getAccessibleAtlassianResources"))).toBe(true)
      for (const operation of manifest.methods[action.commit]?.operations ?? []) {
        expect(allowed.has(toolAction("jira-work", operation)), `${action.id} allows ${operation}`).toBe(true)
      }
    })
  }

  test("a commit declares the identity check, site lookup and its own tool, and nothing else", () => {
    for (const action of manifest.actions) {
      if (action.id === "jira.revoke") continue
      const operations = manifest.methods[action.commit]?.operations ?? []
      expect(operations, `${action.commit} declares the identity check`).toContain("atlassianUserInfo")
      expect(operations, `${action.commit} declares the site lookup`).toContain("getAccessibleAtlassianResources")
      expect(operations.length, `${action.commit} declares no other operation`).toBe(3)
    }
  })
})
