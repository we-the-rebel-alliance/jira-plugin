// The repository style, held in the repository itself: the README's sections, the MkDocs site with its docs job, and
// no legacy word in the prose a reader meets (principles' how-we-work/repository-style.md). The organisation's
// repository checker applies the same rules over the GitHub API; this test catches a regression before a push.
//
// Code is skipped, as the standard says: a published package or a cloud resource may keep an old name as an
// identifier, in code formatting.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { parse as parseYaml } from "yaml"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../../", import.meta.url))

const read = (path: string) => readFileSync(join(root, path), "utf8")

/** The README's sections, in the standard's order. */
const SECTIONS = ["What it does", "Contract", "Highlights", "30-second start", "Documentation", "Development", "Release", "Licence"] as const

/** The five labels every contract carries, in order. */
const CONTRACT = ["For", "Not for", "Publishes", "Consumes", "Run by"] as const

/** The standard's legacy words, and what each one is. */
const LEGACY: readonly (readonly [RegExp, string])[] = [
  [/(?<![@\w-])joe-broadhead\/(?:opencode-[a-z0-9-]+|messaging|heyjelly-deploy|[a-z0-9-]+-plugin)\b/u, "an old repository path"],
  [/(?<![\w/@])opencode-mem(?:ory)?\b/u, "opencode-mem"],
  [/@joe-broadhead\/[a-z0-9-]+/u, "a package name outside code"],
  [/\bhey[- ]?jelly\b/iu, "HeyJelly"],
  [/\bJelly\b/u, "Jelly, capitalised"],
  [/\bParley\b/u, "Parley"],
  [/\bMneme\b/u, "Mneme"],
  [/\btoqan artifacts\b/iu, "toqan artifacts"],
  [/\b(?:split from|formerly|moved from|renamed from)\b/iu, "history"],
]

/** The README states what is true today: no decision or issue number and no plan. */
const HISTORY: readonly (readonly [RegExp, string])[] = [
  [/\bD\d{3,4}\b/u, "a decision number"],
  [/(?<![\w&])#\d+\b/u, "an issue or pull request number"],
]

/** The files the style holds, besides the README and the docs. */
const METADATA = ["mkdocs.yml", "AGENTS.md", "CONTRIBUTING.md", "SECURITY.md", "package.json"] as const

/** The text a reader meets: fenced code, HTML comments and inline code removed. */
function prose(text: string): string {
  return text
    .replace(/(```|~~~).*?\1/gsu, "")
    .replace(/<!--.*?-->/gsu, "")
    .replace(/`[^`\n]*`/gu, "")
}

/** The README's `## Contract` body, with fences and comments removed but identifiers in code kept. */
function contractBody(): string {
  const text = read("README.md")
    .replace(/(```|~~~).*?\1/gsu, "")
    .replace(/<!--.*?-->/gsu, "")
  const at = text.search(/^##\s+Contract\s*$/mu)
  if (at < 0) return ""
  const after = text.slice(at).replace(/^##[^\n]*\n?/u, "")
  return after.split(/^##\s/mu)[0] ?? ""
}

/** Every Markdown file under a folder, at any depth. */
function markdownFiles(folder: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const path = `${folder}/${entry.name}`
    if (entry.isDirectory()) found.push(...markdownFiles(path))
    else if (entry.name.endsWith(".md")) found.push(path)
  }
  return found
}

/** The docs the style's legacy-word rule covers; a decision record keeps its words. */
function docsPages(): string[] {
  return markdownFiles("docs").filter((path) => !/^docs\/(?:decisions|adr|adrs)\//u.test(path))
}

describe("the README", () => {
  test("is titled with the product's name, not a package", () => {
    const title = /^#\s+(.+)$/mu.exec(prose(read("README.md")))?.[1]?.trim()
    expect(title).toBe("Jira plugin")
  })

  test("has the standard's sections, in the standard's order", () => {
    const heads = [...prose(read("README.md")).matchAll(/^##\s+(.+)$/gmu)].map((match) => match[1]?.trim().toLowerCase() ?? "")
    const positions = SECTIONS.map((section) => {
      const at = heads.findIndex((head) => head.startsWith(section.toLowerCase()))
      expect(at, `the README has no \`## ${section}\` section`).toBeGreaterThanOrEqual(0)
      return at
    })
    expect(positions, "the README's sections are in the standard's order").toEqual([...positions].sort((a, b) => a - b))
  })

  test("says nothing that happened", () => {
    const text = prose(read("README.md"))
    for (const [pattern, what] of HISTORY) expect(text, `the README names ${what}`).not.toMatch(pattern)
  })

  test("names the released tag a consumer pins", () => {
    expect(read("README.md")).toContain("github:we-the-rebel-alliance/jira-plugin#v0.0.1")
  })

  test("every install line in the README and the docs names the package's version", () => {
    const pkg = JSON.parse(read("package.json")) as { version: string }
    const pins: string[] = []
    for (const path of ["README.md", ...markdownFiles("docs")]) {
      for (const match of read(path).matchAll(/github:we-the-rebel-alliance\/jira-plugin#v(\d+\.\d+\.\d+)/gu)) {
        pins.push(`${path}: v${match[1]}`)
      }
    }
    expect(pins.length, "no install line pins the plugin").toBeGreaterThan(0)
    expect(pins.filter((pin) => !pin.endsWith(`v${pkg.version}`))).toEqual([])
  })

  test("every relative link it makes resolves", () => {
    const text = read("README.md")
    const targets = [...text.matchAll(/\]\(([^)\s]+)\)/gu)]
      .map((match) => match[1] ?? "")
      .filter((target) => !/^[a-z][a-z0-9+.-]*:/iu.test(target) && !target.startsWith("#"))
      .map((target) => target.split("#")[0] ?? "")
      .filter((target) => target !== "")
    expect(targets.length).toBeGreaterThan(0)
    for (const target of targets) expect(existsSync(join(root, target)), `README.md links to ${target}, which is not here`).toBe(true)
  })
})

describe("the contract", () => {
  test("comes right after What it does", () => {
    const heads = [...prose(read("README.md")).matchAll(/^##\s+(.+)$/gmu)].map((match) => match[1]?.trim().toLowerCase() ?? "")
    const what = heads.indexOf("what it does")
    expect(what, "the README has no `## What it does` section").toBeGreaterThanOrEqual(0)
    expect(heads[what + 1], "the README's contract does not come right after What it does").toBe("contract")
  })

  test("has its five labelled lines, each saying something", () => {
    const body = contractBody()
    expect(body, "the README has no `## Contract` section").not.toBe("")
    for (const label of CONTRACT) {
      const line = new RegExp(`^\\s*[-*]\\s+\\*\\*${label}:\\*\\*(.*)$`, "mu").exec(body)
      expect(line, `the contract has no **${label}:** line`).not.toBeNull()
      expect(line?.[1]?.trim(), `the contract's **${label}:** line says nothing`).not.toBe("")
    }
  })

  test("says the same in full on the docs site, under Reference", () => {
    const page = read("docs/reference/contract.md")
    for (const label of CONTRACT) expect(page, `docs/reference/contract.md has no ${label} section`).toContain(`## ${label}`)
    const config = parseYaml(read("mkdocs.yml"), { logLevel: "silent" }) as { nav?: Record<string, string | Record<string, string>[]>[] }
    const nav = config.nav ?? []
    const reference = nav.find((entry) => "Reference" in entry)?.Reference
    expect(reference, "mkdocs.yml's Reference section does not list the contract page").toContainEqual({ Contract: "reference/contract.md" })
  })
})

describe("the prose", () => {
  test("carries no legacy word in the README, the metadata or the docs", () => {
    const paths = ["README.md", ...METADATA.filter((path) => existsSync(join(root, path))), ...docsPages()]
    const found: string[] = []
    for (const path of paths) {
      const lines = prose(read(path)).split("\n")
      for (const [pattern, what] of LEGACY) {
        const at = lines.findIndex((line) => pattern.test(line))
        if (at >= 0) found.push(`${path}:${at + 1}: ${what}`)
      }
    }
    expect(found).toEqual([])
  })
})

describe("the site", () => {
  test("is MkDocs on the Material theme, with the four sections in its nav", () => {
    const config = read("mkdocs.yml")
    expect(config).toContain("name: material")
    expect(config).toContain("site_url: https://we-the-rebel-alliance.github.io/jira-plugin/")
    for (const section of ["Getting started", "Guides", "Reference", "Development"]) expect(config, `mkdocs.yml has no ${section} section`).toContain(`  - ${section}:`)
    expect(read("docs/index.md").length).toBeGreaterThan(0)
  })

  test("holds every page in its nav, so the strict build has no orphan", () => {
    const config = read("mkdocs.yml")
    for (const path of docsPages()) {
      const relative = path.slice("docs/".length)
      expect(config, `mkdocs.yml's nav does not list ${relative}`).toContain(`: ${relative}`)
    }
  })

  test("pins every documentation requirement", () => {
    const requirements = read("docs/requirements.txt")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"))
    expect(requirements.length).toBeGreaterThan(0)
    expect(requirements.filter((line) => !line.includes("=="))).toEqual([])
  })
})

type Workflow = { jobs?: Record<string, { name?: string; "runs-on"?: string; needs?: string | string[]; if?: string; steps?: { run?: string; uses?: string }[] }> }

const workflow = (path: string) => parseYaml(read(path)) as Workflow

describe("CI", () => {
  test("builds the site with --strict on the boxd fleet", () => {
    const docs = workflow(".github/workflows/ci.yml").jobs?.docs
    expect(docs, "ci.yml has no docs job").toBeDefined()
    expect(docs?.["runs-on"], "the docs job runs on the public fleet").toBe("boxd-public")
    expect(docs?.steps?.some((step) => step.run?.includes("mkdocs build --strict"))).toBe(true)
  })

  test("the required check is named ci, and it fails when the docs job does", () => {
    const verdict = workflow(".github/workflows/ci.yml").jobs?.ci
    expect(verdict?.name, "the required check is named exactly ci").toBe("ci")
    expect([verdict?.needs ?? []].flat(), "the ci job does not need the docs job").toContain("docs")
    expect(verdict?.if, "the ci job does not run when the docs job failed, so its verdict would be absent").toMatch(/!cancelled\(\)/u)
    expect(verdict?.steps?.some((step) => step.run?.includes("needs.docs.result")), "the ci job does not read the docs job's result").toBe(true)
  })

  test("publishes the site to Pages only from a push to the default branch", () => {
    const deploy = workflow(".github/workflows/docs.yml").jobs?.deploy
    expect(deploy, "docs.yml has no deploy job").toBeDefined()
    expect(deploy?.["runs-on"], "the deploy runs on the public fleet").toBe("boxd-public")
    expect(deploy?.steps?.some((step) => step.uses?.startsWith("actions/deploy-pages@"))).toBe(true)
    expect(deploy?.if, "the deploy job's own if: does not hold it to a push to master").toMatch(/github\.event_name\s*==\s*'push'/u)
    expect(deploy?.if, "the deploy job's own if: does not hold it to a push to master").toMatch(/github\.ref\s*==\s*'refs\/heads\/master'/u)
  })

  test("builds the site on the public fleet before a deploy", () => {
    const build = workflow(".github/workflows/docs.yml").jobs?.build
    expect(build?.["runs-on"]).toBe("boxd-public")
    expect(build?.steps?.some((step) => step.run?.includes("mkdocs build --strict"))).toBe(true)
  })
})
