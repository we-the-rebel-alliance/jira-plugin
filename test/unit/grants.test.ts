// A commit's fenced `act()` session carries one allow for each operation its method declares. A commit's one-site
// fallback reads `getAccessibleAtlassianResources` inside that session, so the operation must be declared on every
// commit, or the fallback answers PERMISSION_DENIED through a valid grant. This test compiles each action's own fenced
// rules and proves the site lookup, the action's own tool and the commit method are each allowed.
import { actSessionRules, toolAction } from "@we-the-rebel-alliance/plugin-contract/access"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"

/** The commit's fenced session rules for one action, as `act` compiles them for a grant to `work`. */
function fenced(action: (typeof manifest.actions)[number]) {
  const result = actSessionRules(
    manifest,
    action,
    { action: action.id, account: "work" },
    "commit",
    ["work", "personal"],
  )
  if (!result.ok) throw new Error(result.problems.join("; "))
  return result.value
}

describe("each commit's fenced grant", () => {
  for (const action of manifest.actions) {
    if (action.id === "jira.revoke") continue
    test(`${action.id} allows the site lookup beside its own tool`, () => {
      const rules = fenced(action)
      const allowed = new Set(rules.filter((rule) => rule.effect === "allow").map((rule) => rule.action))
      // The fenced session always carries a deny-all first, and an allow for the commit method itself.
      expect(rules[0]).toEqual({ action: "*", resource: "*", effect: "deny" })
      expect(allowed.has(`jira.${action.commit}`)).toBe(true)
      // The site lookup the commit's fallback runs, on the alias's own server.
      expect(allowed.has(toolAction("jira-work", "getAccessibleAtlassianResources"))).toBe(true)
      // The action's own tool, from its commit's operations.
      for (const operation of manifest.methods[action.commit]?.operations ?? []) {
        expect(allowed.has(toolAction("jira-work", operation)), `${action.id} allows ${operation}`).toBe(true)
      }
    })
  }

  test("a commit declares the site lookup and its own tool, and nothing else the action does not use", () => {
    for (const action of manifest.actions) {
      if (action.id === "jira.revoke") continue
      const operations = manifest.methods[action.commit]?.operations ?? []
      expect(operations, `${action.commit} declares the site lookup`).toContain("getAccessibleAtlassianResources")
      expect(operations.length, `${action.commit} declares no other operation`).toBe(2)
    }
  })
})
