// The docs name the host this beta supports, once, from `package.json`: the exact OpenCode release the manifest accepts
// and the package it builds against. `tested` stays empty until stock binary evidence exists, so examples show the
// supported release and the manifest's tested list together. `CHANGELOG.md` is history and is left out.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../../", import.meta.url))

const read = (path: string) => readFileSync(join(root, path), "utf8")

/** The pages a reader meets today: the repository's own guides, the docs site and the skills. */
function pages(): string[] {
  const found: string[] = ["README.md", "AGENTS.md", "CONTRIBUTING.md"]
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

describe("the host the docs name", () => {
  test("the manifest supports exact OpenCode 2.6.7, leaves tested empty pending binary evidence, and builds against it", () => {
    expect(range).toBe("2.6.7")
    expect(tested).toEqual([])
    for (const name of ["@opencode/client", "@opencode/plugin", "@opencode/sdk"]) {
      expect(pkg.devDependencies[name], `${name} is not 2.6.7`).toBe("2.6.7")
    }
  })

  test("every example status names the supported release and the manifest's range", () => {
    const examples: string[] = []
    for (const path of pages()) {
      for (const match of read(path).matchAll(/Jira \d+\.\d+\.\d+(?:-beta(?:\.\d+)?)? on OpenCode (\d+\.\d+\.\d+) \(([^)]+)\)/gu)) {
        examples.push(`${path}: ${match[1]} (${match[2]})`)
        expect(match[1], `${path} shows a host the manifest does not accept`).toBe(range)
        expect(match[2], `${path} shows a range the manifest does not accept`).toBe(range)
      }
      for (const match of read(path).matchAll(/"host": \{ "version": "(\d+\.\d+\.\d+)", "range": "([^"]+)", "tested": \[([^\]]*)\] \}/gu)) {
        examples.push(`${path}: host ${match[1]}`)
        expect(match[1], `${path}'s status example names another host release`).toBe(range)
        expect(match[2], `${path}'s status example names a range the manifest does not accept`).toBe(range)
        const listed = [...(match[3] ?? "").matchAll(/"(\d+\.\d+\.\d+)"/gu)].map((entry) => entry[1])
        expect(listed, `${path}'s status example lists another tested set`).toEqual([...tested])
      }
    }
    expect(examples.length, "no page shows the status line a reader meets").toBeGreaterThan(0)
  })

  test("a page that names the accepted range names the manifest's", () => {
    const drift: string[] = []
    for (const path of pages()) {
      for (const match of read(path).matchAll(/`(>=\d+\.\d+\.\d+ <\d+\.\d+\.\d+)`/gu)) drift.push(`${path}: ${match[1]}`)
    }
    expect(drift, "a page names another host range").toEqual([])
  })

  test("no page names another host release beside OpenCode, a host, or an @opencode package", () => {
    const drift: string[] = []
    const phrases = [
      /\bOpenCode (\d+\.\d+\.\d+)/gu,
      /`@opencode\/[a-z]+` (\d+\.\d+\.\d+)/gu,
      /\b(\d+\.\d+\.\d+) host\b/gu,
      /\btested on\s+(\d+\.\d+\.\d+)\b/gu,
    ]
    for (const path of pages()) {
      const text = read(path).replace(/<!--[\s\S]*?-->/gu, "")
      for (const phrase of phrases) {
        for (const match of text.matchAll(phrase)) {
          if (match[1] !== range) drift.push(`${path}: ${match[0].replace(/\s+/gu, " ")}`)
        }
      }
    }
    expect(drift, "a page names another host release").toEqual([])
  })
})
