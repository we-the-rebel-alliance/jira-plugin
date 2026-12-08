// The docs name the host the plugin is tested on, once, from `package.json`: the interval the host gate accepts and
// the release that was tested inside it. A page that still says 2.4.1 for either is drift, and the reason the gate
// exists. The rule is checked against the manifest, so the pages and the gate move together and neither is written by
// hand from the other.
//
// `CHANGELOG.md` is history: an entry records the release it shipped with, and the range a later release moves must not
// rewrite it. Only the pages a reader meets today are held to the manifest.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../../", import.meta.url))

const read = (path: string) => readFileSync(join(root, path), "utf8")

/**
 * The pages a reader meets today: the repository's own guides, the docs site and the skills. `CHANGELOG.md` is left out
 * because it records what a past release shipped, not what the plugin does now.
 */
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

/** The lowest release a range accepts, such as `>=2.4.1 <2.5.0` giving 2.4.1. */
function floorOf(spec: string): string {
  const match = /^>=(\d+\.\d+\.\d+) </u.exec(spec)
  if (match?.[1] === undefined) throw new Error(`the manifest's range ${spec} is not a floor and a ceiling`)
  return match[1]
}

/** Whether a release falls inside a range of the shape the manifest declares. */
function inRange(version: string, spec: string): boolean {
  const parts = (value: string) => value.split(".").map((part) => Number.parseInt(part, 10))
  const [major = 0, minor = 0, patch = 0] = parts(version)
  const floor = parts(floorOf(spec))
  const ceiling = parts(/<(\d+\.\d+\.\d+)$/u.exec(spec)?.[1] ?? "")
  const atLeast = major !== floor[0] ? major > (floor[0] ?? 0) : minor !== floor[1] ? minor > (floor[1] ?? 0) : patch >= (floor[2] ?? 0)
  const below = major !== ceiling[0] ? major < (ceiling[0] ?? 0) : minor !== ceiling[1] ? minor < (ceiling[1] ?? 0) : patch < (ceiling[2] ?? 0)
  return atLeast && below
}

const plugin = pkg.devDependencies["@opencode/plugin"] ?? ""

describe("the host the docs name", () => {
  test("the manifest tests a release the range accepts, and the package it builds against declares it", () => {
    expect(tested.length, "the manifest tests no host release").toBeGreaterThan(0)
    for (const version of tested) expect(inRange(version, range), `${version} is tested but outside ${range}`).toBe(true)
    // A matrix adds a release to `tested`; the host package the plugin builds against is one of them, never a host the
    // tree does not compile.
    expect(tested, "the plugin builds against a host the manifest does not test").toContain(plugin)
  })

  test("every example status names a tested release and the manifest's range", () => {
    const examples: string[] = []
    for (const path of pages()) {
      for (const match of read(path).matchAll(/Jira \d+\.\d+\.\d+ on OpenCode (\d+\.\d+\.\d+) \(([^)]+)\)/gu)) {
        examples.push(`${path}: ${match[1]} (${match[2]})`)
        expect(tested, `${path} shows a host the plugin does not test`).toContain(match[1])
        expect(match[2], `${path} shows a range the manifest does not accept`).toBe(range)
      }
      // The same status as JSON, which the RPC section of the quick start prints.
      for (const match of read(path).matchAll(/"host": \{ "version": "(\d+\.\d+\.\d+)", "range": "([^"]+)", "tested": \[([^\]]+)\] \}/gu)) {
        examples.push(`${path}: host ${match[1]}`)
        expect(tested, `${path}'s status example names a host the plugin does not test`).toContain(match[1])
        expect(match[2], `${path}'s status example names a range the manifest does not accept`).toBe(range)
        const listed = [...(match[3] ?? "").matchAll(/"(\d+\.\d+\.\d+)"/gu)].map((entry) => entry[1])
        expect(listed, `${path}'s status example lists another tested set`).toEqual([...tested])
      }
    }
    expect(examples.length, "no page shows the status line a reader meets").toBeGreaterThan(0)
  })

  test("a page that names the accepted range names the manifest's", () => {
    // Every backticked range a page states, `>=2.4.1 <2.5.0` in the README, installation, troubleshooting and the
    // contract page, is the manifest's range. A page cannot widen or narrow it in prose.
    const drift: string[] = []
    for (const path of pages()) {
      for (const match of read(path).matchAll(/`(>=\d+\.\d+\.\d+ <\d+\.\d+\.\d+)`/gu)) {
        if (match[1] !== range) drift.push(`${path}: ${match[1]}`)
      }
    }
    expect(drift, "a page names a host range the manifest does not accept").toEqual([])
  })

  test("no page names another host release beside OpenCode, a host, or an @opencode package", () => {
    // Every phrase a page names a host release with: `OpenCode 2.4.5`, `` `@opencode/plugin` 2.4.5 ``, `the real 2.4.5
    // host` and `tested on 2.4.5`. A release there that the manifest does not test is drift, whatever else the page
    // says. `Use OpenCode 2.4.5` is the first phrase, so it needs no separate rule.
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
          if (!tested.includes(match[1] ?? "")) drift.push(`${path}: ${match[0].replace(/\s+/gu, " ")}`)
        }
      }
    }
    expect(drift, "a page names a host release the plugin does not test").toEqual([])
  })
})
