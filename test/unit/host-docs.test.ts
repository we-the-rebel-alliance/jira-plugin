// The docs name the host the plugin is tested on, once, from `package.json`: the interval the host gate accepts and
// the release that was tested inside it. A page that still says 2.4.1 for either is drift, and the reason the gate
// exists. The rule is checked against the manifest, so the pages and the gate move together and neither is written by
// hand from the other.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../../", import.meta.url))

const read = (path: string) => readFileSync(join(root, path), "utf8")

/** Every Markdown file a reader meets: the README, the docs site and the repository's own guides. */
function pages(): string[] {
  const found: string[] = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory()) continue
    if (entry.name.endsWith(".md")) found.push(entry.name)
  }
  const walk = (folder: string) => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      const path = `${folder}/${entry.name}`
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith(".md")) found.push(path)
    }
  }
  walk("docs")
  walk("skills")
  return found
}

interface Manifest {
  readonly capabilities: { readonly plugin: { readonly host: { readonly opencode: string; readonly tested: readonly string[] } } }
  readonly devDependencies: Readonly<Record<string, string>>
}

const pkg = JSON.parse(read("package.json")) as Manifest
const range = pkg.capabilities.plugin.host.opencode
const tested = pkg.capabilities.plugin.host.tested
const plugin = pkg.devDependencies["@opencode/plugin"] ?? ""

describe("the host the docs name", () => {
  test("the manifest's range is built from the OpenCode packages the plugin builds against", () => {
    expect(tested, "the manifest tests one host release").toHaveLength(1)
    expect(tested[0], "the tested release is the @opencode/plugin the plugin builds against").toBe(plugin)
    expect(range, "the accepted range starts at the tested release's minor line").toMatch(/^>=\d+\.\d+\.[0-9]+ <\d+\.\d+\.0$/u)
  })

  test("every page's example status names the tested release and the manifest's range", () => {
    const examples: string[] = []
    for (const path of pages()) {
      for (const match of read(path).matchAll(/Jira \d+\.\d+\.\d+ on OpenCode (\d+\.\d+\.\d+) \(([^)]+)\)/gu)) {
        examples.push(`${path}: ${match[1]} (${match[2]})`)
        expect(match[1], `${path} shows a host the plugin does not test`).toBe(tested[0])
        expect(match[2], `${path} shows a range the manifest does not accept`).toBe(range)
      }
    }
    expect(examples.length, "no page shows the status line a reader meets").toBeGreaterThan(0)
  })

  test("a page that names the accepted range names the manifest's, and none names an older one as the range", () => {
    const drift: string[] = []
    for (const path of pages()) {
      for (const match of read(path).matchAll(/`(>=\d+\.\d+\.[0-9]+ <\d+\.\d+\.0)`/gu)) {
        if (match[1] !== range) drift.push(`${path}: ${match[1]}`)
      }
    }
    expect(drift, "a page names a host range the manifest does not accept").toEqual([])
  })

  test("no page tells a person to use a host the plugin does not test", () => {
    const drift: string[] = []
    const stale = /Use OpenCode (\d+\.\d+\.\d+)/gu
    for (const path of pages()) {
      for (const match of read(path).matchAll(stale)) {
        if (match[1] !== tested[0]) drift.push(`${path}: Use OpenCode ${match[1]}`)
      }
    }
    expect(drift).toEqual([])
  })
})
