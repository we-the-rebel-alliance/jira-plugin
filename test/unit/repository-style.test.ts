// The repository style, held in the repository itself: the README's sections, the MkDocs site with its docs job, and
// no legacy word in the prose a reader meets (principles' how-we-work/repository-style.md). The release workflow's
// checksums are here for the same reason: this test catches a regression before a push, and the organisation's
// repository checker applies the style's rules over the GitHub API.
//
// Code is skipped, as the standard says: a published package or a cloud resource may keep an old name as an
// identifier, in code formatting.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { forbiddenFindings } from "@we-the-rebel-alliance/plugin-contract/kit"
import { parse as parseYaml } from "yaml"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../../", import.meta.url))

const read = (path: string) => readFileSync(join(root, path), "utf8")

/** The README's sections, in the standard's order. */
const SECTIONS = ["What it does", "Contract", "Highlights", "30-second start", "Documentation", "Capabilities", "Errors", "Development", "Release", "Licence"] as const

/** The five labels every contract carries, in order. */
const CONTRACT = ["For", "Not for", "Publishes", "Consumes", "Run by"] as const

/** The product names this test refuses, built from parts so the test source carries no brand word. */
const FIRST = ["jel", "ly"].join("")
const FIRST_CAPITALISED = FIRST.charAt(0).toUpperCase() + FIRST.slice(1)
const SECOND = ["to", "qan"].join("")
const THIRD = ["ru", "ne"].join("")
const JOINED = ["hey", FIRST].join("")

/** The standard's legacy words, and what each one is. */
const LEGACY: readonly (readonly [RegExp, string])[] = [
  [new RegExp(`(?<![@\\w-])joe-broadhead/(?:opencode-[a-z0-9-]+|messaging|${JOINED}-deploy|[a-z0-9-]+-plugin)\\b`, "u"), "an old repository path"],
  [/(?<![\w/@])opencode-mem(?:ory)?\b/u, "opencode-mem"],
  [/@joe-broadhead\/[a-z0-9-]+/u, "a package name outside code"],
  [new RegExp(`\\b${JOINED}\\b`, "iu"), "a joined brand form"],
  [new RegExp(`\\b${FIRST_CAPITALISED}\\b`, "u"), "a capitalised brand word"],
  [/\bParley\b/u, "Parley"],
  [/\bMneme\b/u, "Mneme"],
  [new RegExp(`\\b${SECOND} artifacts\\b`, "iu"), "a brand phrase"],
  [new RegExp(`(?<![A-Za-z0-9])${THIRD}s?(?![A-Za-z0-9])`, "iu"), "a standalone brand word"],
  [/\b(?:split from|formerly|moved from|renamed from)\b/iu, "history"],
]

/** The README states what is true today: no decision or issue number and no plan. */
const HISTORY: readonly (readonly [RegExp, string])[] = [
  [/\bD\d{3,4}\b/u, "a decision number"],
  [/(?<![\w&])#\d+\b/u, "an issue or pull request number"],
]

/** The files the style holds, besides the README and the docs. The organisation holds `SECURITY.md` once, so a copy
 * here is not one of them. */
const METADATA = ["mkdocs.yml", "AGENTS.md", "CONTRIBUTING.md", "package.json"] as const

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

/** The docs the style's legacy-word rule covers; a decision record keeps its words, and a font directory is an asset. */
function docsPages(): string[] {
  return markdownFiles("docs").filter((path) => !/^docs\/(?:decisions|adr|adrs|fonts)\//u.test(path))
}

describe("the README", () => {
  test("is titled with the product's name, not a package", () => {
    const title = /^#\s+(.+)$/mu.exec(prose(read("README.md")))?.[1]?.trim()
    expect(title).toBe("Jira plugin")
  })

  test("has the standard's sections, in the standard's order", () => {
    const heads = [...prose(read("README.md")).matchAll(/^##\s+(.+)$/gmu)].map((match) => match[1]?.trim().toLowerCase() ?? "")
    expect(heads).toEqual(SECTIONS.map((section) => section.toLowerCase()))
    const positions = SECTIONS.map((section) => {
      const at = heads.findIndex((head) => head.startsWith(section.toLowerCase()))
      expect(at, `the README has no \`## ${section}\` section`).toBeGreaterThanOrEqual(0)
      return at
    })
    expect(positions, "the README's sections are in the standard's order").toEqual([...positions].sort((a, b) => a - b))
  })

  test("says nothing that happened", () => {
    // The managed header's in-page links, `#30-second-start` among them, are anchors rather than issue numbers.
    const text = prose(read("README.md").replace(/\]\(#[^)]+\)/gu, "]"))
    for (const [pattern, what] of HISTORY) expect(text, `the README names ${what}`).not.toMatch(pattern)
  })

  test("names the release tag a consumer pins", () => {
    expect(read("README.md")).toContain("github:we-the-rebel-alliance/jira-plugin#v0.0.12")
  })

  test("every install line in the README and the docs names the package's version", () => {
    const pkg = JSON.parse(read("package.json")) as { version: string }
    const expected = `v${pkg.version}`
    const pins: string[] = []
    for (const path of ["README.md", ...markdownFiles("docs")]) {
      for (const match of read(path).matchAll(/github:we-the-rebel-alliance\/jira-plugin#((?:beta-)?v\d+\.\d+\.\d+(?:-(?:beta(?:\.\d+)?|rc\.\d+))?)/gu)) {
        pins.push(`${path}: ${match[1]}`)
      }
    }
    expect(pins.length, "no install line pins the plugin").toBeGreaterThan(0)
    expect(pins.filter((pin) => !pin.endsWith(expected))).toEqual([])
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

/** The manifest's own facts: the version this release carries, the host it accepts and the contract it pins. */
describe("the manifest", () => {
  const manifest = JSON.parse(read("package.json")) as {
    version: string
    private?: boolean
    devDependencies: Record<string, string>
    capabilities: { plugin: { host: { opencode: string; tested: string[] } } }
  }
  const lock = JSON.parse(read("package-lock.json")) as {
    packages?: Record<string, { version?: string; resolved?: string } | undefined>
  }

  test("is on version 0.0.12, private, and publishes nothing to npm", () => {
    expect(manifest.version).toBe("0.0.12")
    expect(manifest.private).toBe(true)
  })

  test("builds against OpenCode 2.6.7, targets 2.6.7, and leaves tested empty pending binary proof", () => {
    const host = manifest.capabilities.plugin.host
    expect(host.opencode).toBe("2.6.7")
    expect(host.tested).toEqual([])
    for (const name of ["@opencode/client", "@opencode/plugin", "@opencode/sdk"]) expect(manifest.devDependencies[name], `${name} is not 2.6.7`).toBe("2.6.7")
  })

  test("pins plugin-contract at commit cccf84a3 (0.8.3), resolved over git+https", () => {
    expect(manifest.devDependencies["@we-the-rebel-alliance/plugin-contract"]).toBe(
      "git+https://github.com/we-the-rebel-alliance/plugin-contract.git#v0.8.3",
    )
    const entry = lock.packages?.["node_modules/@we-the-rebel-alliance/plugin-contract"]
    expect(entry?.version).toBe("0.8.3")
    expect(entry?.resolved).toBe("git+https://github.com/we-the-rebel-alliance/plugin-contract.git#cccf84a31421717b335bde9f7d06bf86e5a863ec")
  })

  test("resolves no dependency over git+ssh, so an install needs no SSH key", () => {
    expect(read("package-lock.json")).not.toContain("git+ssh://")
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

  test("the contract's deny list finds no app name in any file it scans", () => {
    const findings = forbiddenFindings(root).filter((finding) => finding.id === "FORBIDDEN.app-name")
    expect(findings.map((finding) => `${finding.path}: ${finding.message}`)).toEqual([])
  })

  test("the forbidden allowlist holds no app-name exception", () => {
    if (!existsSync(join(root, ".plugin-kit/forbidden-allow"))) return
    const entries = read(".plugin-kit/forbidden-allow")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"))
    expect(entries.filter((line) => /^[^:]+:(?:FORBIDDEN\.)?app-name\s+/u.test(line))).toEqual([])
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

  test("carries the standard's diagram renderer, so a page that draws a diagram works", () => {
    // how-we-work/repository-style.md takes the references' Markdown extensions whole, Mermaid as a superfences custom
    // fence, and pins the renderer in extra_javascript. The site ships it even where no page draws a diagram yet.
    const config = read("mkdocs.yml")
    expect(config, "mkdocs.yml has no mermaid custom fence").toContain("name: mermaid")
    expect(config, "mkdocs.yml loads no diagram renderer").toContain("javascripts/mermaid-init.js")
    expect(existsSync(join(root, "docs/javascripts/mermaid-init.js")), "docs/javascripts/mermaid-init.js is missing").toBe(true)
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

type WorkflowJob = {
  name?: string
  uses?: string
  with?: Record<string, unknown>
  permissions?: Record<string, string>
  needs?: string | string[]
  if?: string
  "runs-on"?: string
  steps?: { run?: string; uses?: string; env?: Record<string, string> }[]
}
type Workflow = { jobs?: Record<string, WorkflowJob> }

const workflow = (path: string) => parseYaml(read(path)) as Workflow

/** The organisation's reusable workflows, each at the ref this repository runs it from. */
const reusable = (workflow: string) => `we-the-rebel-alliance/.github/.github/workflows/${workflow}@master`
/** The commit of we-the-rebel-alliance/.github that the organisation reviewed for the release workflow. */
const RELEASE_PIN = "676c58ee37ae4d3661ffca68150f37bfe84adabc"
/** The commit of we-the-rebel-alliance/.github that the organisation reviewed for the plugin CI. */
const PLUGIN_CI_PIN = "b05dc2ef3d171ecce412b4bae157f82f879744ac"
/** The commit of we-the-rebel-alliance/.github that publishes the site; the org's reference pins this one by commit. */
const DOCS_PUBLISH_PIN = "9845d9676dc7424f09171cec82ebefa97e77b88a"

describe("CI", () => {
  test("calls the reusable plugin CI on the public fleet, with the install smoke test on OpenCode 2.6.7", () => {
    const plugin = workflow(".github/workflows/ci.yml").jobs?.plugin
    expect(plugin, "ci.yml has no plugin job").toBeDefined()
    expect(plugin?.uses, "the plugin job does not call the reusable plugin CI at the reviewed commit").toBe(
      `we-the-rebel-alliance/.github/.github/workflows/reusable-plugin-ci.yml@${PLUGIN_CI_PIN}`,
    )
    expect(plugin?.with, "the plugin job does not name its runner, install and supported release").toMatchObject({
      runner: "boxd-public",
      install: true,
      "opencode-version": "2.6.7",
    })
  })

  test("calls the organisation's repository check at master", () => {
    const repoCheck = workflow(".github/workflows/ci.yml").jobs?.["repo-check"]
    expect(repoCheck, "ci.yml has no repo-check job").toBeDefined()
    expect(repoCheck?.uses, "the repo-check job does not call the reusable repository check at master").toBe(reusable("reusable-repository-check.yml"))
    expect(repoCheck?.with, "the repo-check job does not name its runner and kind").toMatchObject({ runner: "boxd-public", kind: "plugin" })
  })

  test("the required check is named ci, and it fails when a job it needs does", () => {
    const verdict = workflow(".github/workflows/ci.yml").jobs?.ci
    expect(verdict?.name, "the required check is named exactly ci").toBe("ci")
    expect([verdict?.needs ?? []].flat(), "the ci job does not need the plugin call").toContain("plugin")
    expect([verdict?.needs ?? []].flat(), "the ci job does not need the pack test").toContain("pack")
    expect([verdict?.needs ?? []].flat(), "the ci job does not need the docs job").toContain("docs")
    expect([verdict?.needs ?? []].flat(), "the ci job does not need the brand job").toContain("brand")
    expect([verdict?.needs ?? []].flat(), "the ci job does not need the repository check").toContain("repo-check")
    expect(verdict?.if, "the ci job does not run when a needed job failed, so its verdict would be absent").toMatch(/always\(\)/u)
    expect(verdict?.steps?.some((step) => step.env?.RESULTS?.includes("needs.*.result")), "the ci job does not read the needed jobs' results").toBe(true)
  })

  test("keeps the pack test the reusable does not run", () => {
    const pack = workflow(".github/workflows/ci.yml").jobs?.pack
    expect(pack?.["runs-on"], "the pack job runs on the public fleet").toBe("boxd-public")
    expect(pack?.steps?.some((step) => step.run === "npm run test:pack"), "the pack job does not run the pack test").toBe(true)
  })

  test("builds the docs strictly and runs the brand guard on the public fleet", () => {
    const jobs = workflow(".github/workflows/ci.yml").jobs
    const docs = jobs?.docs
    expect(docs, "ci.yml has no docs job").toBeDefined()
    expect(docs?.["runs-on"], "the docs job runs on the public fleet").toBe("boxd-public")
    expect(docs?.steps?.some((step) => step.run?.includes("mkdocs build --strict")), "the docs job does not build the site").toBe(true)
    expect(docs?.steps?.some((step) => step.run?.includes("--md-code-font")), "the docs job does not prove the site carries its faces").toBe(true)
    const brand = jobs?.brand
    expect(brand, "ci.yml has no brand job").toBeDefined()
    expect(brand?.["runs-on"], "the brand job runs on the public fleet").toBe("boxd-public")
    expect(brand?.steps?.some((step) => step.run === "node scripts/brand-guard.mjs"), "the brand job does not run the guard").toBe(true)
    expect(brand?.steps?.some((step) => step.run === "node scripts/brand-guard.mjs --self-test"), "the brand job does not run the guard's self-test").toBe(true)
  })

  test("actionlint knows every runner label", () => {
    const config = read(".github/actionlint.yaml")
    for (const label of ["boxd", "boxd-public", "boxd-windows", "boxd-deploy"]) expect(config, `.github/actionlint.yaml does not name ${label}`).toContain(`- ${label}`)
  })

  test("publishes the site to Pages through the reusable docs workflow", () => {
    const pages = workflow(".github/workflows/docs.yml").jobs?.pages
    expect(pages, "docs.yml has no pages job").toBeDefined()
    expect(pages?.uses, "the pages job does not call the reusable docs publish at the reviewed commit").toBe(
      `we-the-rebel-alliance/.github/.github/workflows/reusable-docs-publish.yml@${DOCS_PUBLISH_PIN}`,
    )
    expect(pages?.with, "the pages job does not name its runner").toMatchObject({ runner: "boxd-public" })
    expect(pages?.permissions, "the pages job cannot publish without the pages scope").toMatchObject({
      pages: "write",
      "id-token": "write",
    })
  })

  test("names a ref on every call of the organisation's workflows, at master or by commit", () => {
    const calls: { readonly path: string; readonly uses: string }[] = []
    for (const name of readdirSync(join(root, ".github/workflows"))) {
      if (!name.endsWith(".yml") && !name.endsWith(".yaml")) continue
      const path = `.github/workflows/${name}`
      for (const job of Object.values(workflow(path).jobs ?? {})) {
        if (typeof job.uses === "string" && job.uses.startsWith("we-the-rebel-alliance/.github/")) calls.push({ path, uses: job.uses })
      }
    }
    expect(calls.length, "no workflow calls the organisation's reusable workflows").toBeGreaterThan(0)
    for (const { path, uses } of calls) {
      const ref = uses.slice(uses.lastIndexOf("@") + 1)
      expect(ref === "master" || /^[0-9a-f]{40}$/u.test(ref), `${path} calls ${uses} without a ref`).toBe(true)
    }
  })
})

describe("the release workflow", () => {
  test("leaves the release files to the reusable release workflow, at the reviewed commit", () => {
    const release = workflow(".github/workflows/release.yml").jobs?.release
    expect(release, "release.yml has no release job").toBeDefined()
    expect(release?.uses, "the release job does not call the reusable release at the reviewed commit").toBe(
      `we-the-rebel-alliance/.github/.github/workflows/reusable-plugin-release.yml@${RELEASE_PIN}`,
    )
    expect(release?.with, "the release job does not name its runner").toMatchObject({ runner: "boxd-public" })
    expect(release?.permissions, "the release job cannot publish without contents: write").toMatchObject({ contents: "write" })
  })
})
