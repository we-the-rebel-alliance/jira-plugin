// The lockfile stays out of the advisories we know: every copy of cross-spawn it resolves is 7.1.2 or later, past
// GHSA-ghv9-86vm-4v8m (CVE-2026-137199), where spawning a batch file on Windows is a command injection. `@opencode/util`
// 2.4.5 pins 7.0.6 and no 2.4.x release of it moves, so `package.json` overrides cross-spawn; this test is what notices
// when an install undoes that.
import { readFileSync } from "node:fs"
import { describe, expect, test } from "vitest"

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")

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

// Bloat (AGENTS.md rule 8): a direct dependency that no source file imports is weight a consumer's install pays for
// and nobody reads. `effect` was declared at 4.1.0 and imported nowhere: `@opencode/plugin` and `@opencode/sdk` bring
// their own copy, and the bundle takes the contract's chunks, not this one. This test is what notices when it returns.
describe("the direct dependencies", () => {
  const pkg = JSON.parse(read("package.json")) as { devDependencies?: Record<string, string> }
  const declared = Object.keys(pkg.devDependencies ?? {})

  test("declare no package the tree never imports", () => {
    expect(declared, "the plugin declares an effect runtime it never imports").not.toContain("effect")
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
