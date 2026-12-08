// The lockfile stays out of the advisories we know: every copy of cross-spawn it resolves is 7.1.2 or later, past
// GHSA-ghv9-86vm-4v8m (CVE-2026-137199), where spawning a batch file on Windows is a command injection. `@opencode/util`
// 2.4.5 pins 7.0.6 and no 2.4.x release of it moves, so `package.json` overrides cross-spawn; this test is what notices
// when an install undoes that.
import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, test } from "vitest"

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")

/** Every `.ts` or `.mjs` file under a folder, at any depth, as repository-relative paths. */
function files(folders: readonly string[]): string[] {
  const found: string[] = []
  const walk = (folder: string) => {
    for (const entry of readdirSync(new URL(`../../${folder}/`, import.meta.url), { withFileTypes: true })) {
      const path = `${folder}/${entry.name}`
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith(".ts") || entry.name.endsWith(".mjs")) found.push(path)
    }
  }
  for (const folder of folders) walk(folder)
  return found
}

type Lockfile = { packages?: Record<string, { version?: string }> }

/** Every copy of a package the lockfile resolves, at the root of the tree or nested under another. */
function resolved(lock: Lockfile, name: string): { path: string; version: string }[] {
  const suffix = `node_modules/${name}`
  return Object.entries(lock.packages ?? {})
    .filter(([path, entry]) => (path === suffix || path.endsWith(`/${suffix}`)) && typeof entry.version === "string")
    .map(([path, entry]) => ({ path, version: entry.version ?? "" }))
}

/** Whether a version is at least a floor, compared number by number rather than as text. */
function atLeast(version: string, floor: string): boolean {
  const parts = (value: string) => value.split(".").map((part) => Number.parseInt(part, 10))
  const [major = 0, minor = 0, patch = 0] = parts(version)
  const [floorMajor = 0, floorMinor = 0, floorPatch = 0] = parts(floor)
  if (major !== floorMajor) return major > floorMajor
  if (minor !== floorMinor) return minor > floorMinor
  return patch >= floorPatch
}

describe("the lockfile", () => {
  test("resolves cross-spawn at 7.1.2 or later, past GHSA-ghv9-86vm-4v8m", () => {
    const copies = resolved(JSON.parse(read("package-lock.json")) as Lockfile, "cross-spawn")
    expect(copies.length, "the lockfile resolves no cross-spawn").toBeGreaterThan(0)
    const below = copies.filter((copy) => !atLeast(copy.version, "7.1.2")).map((copy) => `${copy.path}: ${copy.version}`)
    expect(below, "the lockfile resolves cross-spawn below 7.1.2").toEqual([])
  })

  test("resolves plugin-contract over git+https at the tag package.json pins", () => {
    const pkg = JSON.parse(read("package.json")) as { devDependencies?: Record<string, string> }
    const tag = /#v(\d+\.\d+\.\d+)$/u.exec(pkg.devDependencies?.["@we-the-rebel-alliance/plugin-contract"] ?? "")?.[1]
    expect(tag).toBeDefined()
    const lock = JSON.parse(read("package-lock.json")) as {
      packages?: Record<string, { version?: string; resolved?: string }>
    }
    const entry = lock.packages?.["node_modules/@we-the-rebel-alliance/plugin-contract"]
    expect(entry?.version).toBe(tag)
    expect(entry?.resolved).toMatch(/^git\+https:\/\/github\.com\/we-the-rebel-alliance\/plugin-contract\.git#[0-9a-f]{40}$/u)
    expect(entry?.resolved).not.toContain("git+ssh://")
  })
})

// Bloat (AGENTS.md rule 8): a direct dependency that no source file imports is weight a developer's install carries
// and nobody reads. `effect` was declared at 4.1.0 and imported nowhere: `@opencode/plugin` and `@opencode/sdk` bring
// their own copy, and the bundle takes the contract's chunks, not this one. This test is what notices when it returns.
//
// `@opencode/client` is the one exception, and it is deliberate: plugin-standard §3 names it in `devDependencies` beside
// `@opencode/plugin` and `@opencode/sdk`, so it stays whether or not a source file imports it. It is listed here with
// its reason rather than dropped, and this file records that decision once.
describe("the direct dependencies", () => {
  const pkg = JSON.parse(read("package.json")) as { devDependencies?: Record<string, string> }
  const declared = Object.keys(pkg.devDependencies ?? {})

  /** A dependency the standard names but this tree does not import, with the reason it stays. */
  const BY_STANDARD: Readonly<Record<string, string>> = {
    "@opencode/client": "plugin-standard §3 names it beside @opencode/plugin and @opencode/sdk",
  }

  test("import a package, or the standard names them without one", () => {
    expect(declared, "the plugin declares an effect runtime it never imports").not.toContain("effect")
    // Every declared package beyond the standard's own list is one this tree imports.
    const tree = ["src", "test", "scripts"]
    const text = files(tree).map((path) => read(path)).join("\n")
    const unimported = declared.filter((name) => !(name in BY_STANDARD) && !new RegExp(`["']${name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?:["'/])`, "u").test(text))
    expect(unimported, "a direct dependency no file imports and no rule explains").toEqual([])
  })

  test("are the ones the plugin standard names, and nothing else", () => {
    // plugin-standard §3: the host packages, the contract, and the build and test tooling.
    const standard = [
      "@biomejs/biome",
      "@opencode/client",
      "@opencode/plugin",
      "@opencode/sdk",
      "@types/node",
      "@we-the-rebel-alliance/plugin-contract",
      "esbuild",
      "typescript",
      "vitest",
      "yaml",
    ]
    expect(declared.sort()).toEqual(standard.sort())
  })
})
