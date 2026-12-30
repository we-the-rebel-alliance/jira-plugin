// Documentation is checked against the code, not against prose: the access table is compared with the contract's own
// `effectFor` for every class and level, the install line names the released tag, and model-facing text stays within
// the skill and tool description budgets and names no server-prefixed tool.
import { existsSync, readFileSync } from "node:fs"
import { ACCESS_LEVELS, effectFor, rulesFor, toolAction } from "@we-the-rebel-alliance/plugin-contract/access"
import { ERROR_CODES } from "@we-the-rebel-alliance/plugin-contract/events"
import { METHOD_CLASSES } from "@we-the-rebel-alliance/plugin-contract/manifest"
import { describe, expect, test } from "vitest"
import { manifest } from "../../src/manifest.ts"
import { handlerDeps } from "../support/deps.ts"
import { skillsOf } from "../support/skills.ts"

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")

/** The access table as docs/configuration.md writes it: one row per contract class. */
function documentedAccess(): Map<string, Record<string, string>> {
  const text = read("docs/configuration.md")
  const rows = new Map<string, Record<string, string>>()
  for (const match of text.matchAll(/^\| `([a-z]+)` \| (allow|ask|deny) \| (allow|ask|deny) \| (allow|ask|deny) \|$/gm)) {
    const [, klass, all, ask, readOnly] = match
    if (klass === undefined || all === undefined || ask === undefined || readOnly === undefined) continue
    rows.set(klass, { all, "ask-changes": ask, "read-only": readOnly })
  }
  return rows
}

describe("the documented access table", () => {
  test("has one row per contract class", () => {
    expect([...documentedAccess().keys()].sort()).toEqual([...METHOD_CLASSES].sort())
  })

  test("matches effectFor for every class and level", () => {
    const table = documentedAccess()
    for (const klass of METHOD_CLASSES) {
      const row = table.get(klass)
      expect(row, `docs/configuration.md documents no ${klass} row`).toBeDefined()
      for (const level of ACCESS_LEVELS) {
        expect(row?.[level], `docs/configuration.md: ${klass} at ${level}`).toBe(effectFor({ class: klass }, level))
      }
    }
  })

  test("every method's class appears in the table", () => {
    const table = documentedAccess()
    for (const [method, item] of Object.entries(manifest.methods)) expect(table.has(item.class), `${method} is class ${item.class}`).toBe(true)
  })
})

describe("the permission recipes", () => {
  test("the generated rules follow the documented table for every method and level", () => {
    for (const level of ACCESS_LEVELS) {
      const rules = rulesFor(manifest, level, ["default"])
      for (const [method, item] of Object.entries(manifest.methods)) {
        const action = method.startsWith("mcp:") ? toolAction("jira", method.slice(4)) : `jira.${method}`
        const rule = rules.find((entry) => entry.action === action && entry.resource === "*")
        expect(rule?.effect, `${method} at ${level}`).toBe(effectFor(item, level))
      }
    }
  })

  test("the documented per-method recipes name declared tools and a narrowing effect", () => {
    const text = read("docs/configuration.md")
    for (const action of ["jira_manageJiraSprint", "jira_createJiraIssue", "jira_deleteJiraIssue"]) {
      expect(text).toContain(`"action": "${action}"`)
    }
    const sprint = manifest.methods["mcp:manageJiraSprint"]
    const issue = manifest.methods["mcp:createJiraIssue"]
    if (sprint === undefined || issue === undefined) throw new Error("the recipe names an undeclared tool")
    expect(effectFor(sprint, "read-only")).toBe("deny")
    expect(effectFor(issue, "read-only")).toBe("deny")
    expect(text).toContain('"effect": "deny"')
  })
})

describe("the restored pass-through tools in the docs", () => {
  test("non-action raw tools follow their class and attachment tools are documented by class", () => {
    const restored = [
      "convertJiraIssueHierarchy", "createJiraBoard", "createJiraIssueRemoteIssueLink", "editJiraEntityProperty",
      "manageJiraProjectVersion", "manageJiraProjectVersionRelatedWork", "manageJiraSprint", "uploadAttachmentToJiraIssue",
      "deleteJiraComment", "deleteJiraIssueAttachment", "createJiraProject", "updateJiraProject", "updateJiraScreen",
      "downloadJiraIssueAttachment",
    ]
    for (const tool of restored) {
      const method = manifest.methods[`mcp:${tool}`]
      expect(method, tool).toBeDefined()
      expect(method?.effect, `${tool} carries no ask or deny row`).toBeUndefined()
    }
    expect(manifest.methods["mcp:uploadAttachmentToJiraIssue"]?.class).toBe("write")
    expect(manifest.methods["mcp:downloadJiraIssueAttachment"]?.class).toBe("export")
    const security = read("docs/reference/security.md")
    expect(security).toContain("downloadJiraIssueAttachment")
    expect(security).toContain("uploadAttachmentToJiraIssue")
    expect(security).not.toContain('carries `effect: "deny"`')
    const configuration = read("docs/configuration.md")
    expect(configuration).toContain("allow-by-default")
  })
})

describe("the documented error codes", () => {
  /** The error table as a Markdown file writes it: code to meaning. */
  function errorTable(path: string): Map<string, string> {
    const rows = new Map<string, string>()
    for (const match of read(path).matchAll(/^\| `([A-Z][A-Z_]+)` \| ([^|]+) \|$/gm)) {
      const [, code, meaning] = match
      if (code !== undefined && meaning !== undefined) rows.set(code, meaning.trim())
    }
    return rows
  }

  test("the errors reference lists every contract code, with the meaning the README generates", () => {
    const generated = errorTable("README.md")
    const reference = errorTable("docs/reference/errors.md")
    expect([...reference.keys()].sort()).toEqual([...ERROR_CODES].sort())
    for (const code of ERROR_CODES) {
      expect(generated.get(code), `README.md has no ${code} row`).toBeDefined()
      expect(reference.get(code), `docs/reference/errors.md disagrees with the README on ${code}`).toBe(generated.get(code))
    }
  })
})

describe("the contract pin", () => {
  const pkg = JSON.parse(read("package.json")) as { devDependencies?: Record<string, string> }
  const lock = JSON.parse(read("package-lock.json")) as { packages?: Record<string, { version?: string; resolved?: string }> }
  const spec = pkg.devDependencies?.["@we-the-rebel-alliance/plugin-contract"] ?? ""
  const entry = lock.packages?.["node_modules/@we-the-rebel-alliance/plugin-contract"]
  const tag = entry?.version ? `v${entry.version}` : ""
  const commit = /#([0-9a-f]{40})$/u.exec(entry?.resolved ?? "")?.[1] ?? ""

  test("package.json pins the contract ref and the lockfile resolves its commit over git+https", () => {
    expect(spec).toMatch(/^(?:github:we-the-rebel-alliance\/plugin-contract|git\+https:\/\/github\.com\/we-the-rebel-alliance\/plugin-contract\.git)#(?:v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?|[0-9a-f]{40})$/u)
    expect(tag).not.toBe("")
    expect(entry?.resolved).toMatch(/^git\+https:\/\/github\.com\/we-the-rebel-alliance\/plugin-contract\.git#[0-9a-f]{40}$/u)
    expect(commit).not.toBe("")
    const specCommit = /#([0-9a-f]{40})$/u.exec(spec)?.[1]
    if (specCommit !== undefined) expect(commit).toBe(specCommit)
  })

  test("every file that names the pin matches the tag and commit", () => {
    for (const path of ["README.md", "docs/reference/contract.md", "CONTRIBUTING.md", "docs/getting-started/installation.md"]) {
      if (!existsSync(new URL(`../../${path}`, import.meta.url))) continue
      const text = read(path)
      if (!text.includes("plugin-contract")) continue
      expect(text, `${path} does not name ${tag}`).toContain(tag)
      expect(text, `${path} does not name ${commit}`).toContain(commit)
      for (const line of text.split("\n").filter((line) => line.includes("plugin-contract"))) {
        for (const match of line.matchAll(/\bv\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\b/gu)) expect(match[0], `${path} names another contract tag`).toBe(tag)
      }
      for (const match of text.matchAll(/\b[0-9a-f]{40}\b/gu)) expect(match[0], `${path} names another commit`).toBe(commit)
    }
  })
})

describe("the install line", () => {
  test("names the release tag and claims no absence of releases", () => {
    const text = read("README.md")
    expect(text).toContain("github:we-the-rebel-alliance/jira-plugin#v0.0.12")
    expect(text).not.toMatch(/no release/i)
    expect(text).not.toMatch(/there is no release/i)
  })
})

describe("model-facing text", () => {
  test("every tool description is one line of at most 300 characters and the namespace is at most 400", () => {
    expect(manifest.plugin.summary.length).toBeLessThanOrEqual(400)
    expect(manifest.plugin.summary).not.toMatch(/[\r\n]/)
    const { handlers } = handlerDeps()
    for (const [method, handler] of Object.entries(handlers)) {
      const description = (handler as { description?: unknown }).description
      expect(typeof description, method).toBe("string")
      const text = description as string
      expect(text.length, method).toBeLessThanOrEqual(300)
      expect(text, method).not.toMatch(/[\r\n]/)
    }
  })

  test("skill descriptions are at most 300 characters, and the names are jira and jira-write", () => {
    const skills = skillsOf()
    expect(skills.map((skill) => skill.name).sort()).toEqual(["jira", "jira-write"])
    for (const skill of skills) {
      expect(skill.description, skill.file).toBeDefined()
      expect((skill.description ?? "").length, skill.file).toBeLessThanOrEqual(300)
    }
  })

  test("a skill never writes a server-prefixed tool name", () => {
    for (const skill of skillsOf()) {
      const text = readFileSync(new URL(`../../${skill.file}`, import.meta.url), "utf8")
      expect(text, skill.file).not.toMatch(/\bjira(?:-[a-z0-9]+)?_[a-z]/)
    }
  })

  test("the Jira skill declines another Atlassian product once, with no Jira stand-in", () => {
    const text = read("skills/jira/SKILL.md")
    expect(text).toContain("Jira only")
    expect(text).toContain("Confluence")
    expect(text).toMatch(/say once/i)
    expect(text).toMatch(/Do not search Jira for a stand-in/i)
  })

  test("the skills cover every declared source and action", () => {
    const jira = read("skills/jira/SKILL.md")
    for (const source of manifest.sources) expect(jira, `skills/jira/SKILL.md has no ${source.id} source`).toContain(source.id)
    const write = read("skills/jira-write/SKILL.md")
    for (const action of manifest.actions) expect(write, `skills/jira-write/SKILL.md has no ${action.id} action`).toContain(action.id)
  })
})
