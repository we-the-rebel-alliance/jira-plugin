// The lockfile stays out of the advisories we know: every copy of cross-spawn it resolves is 7.1.2 or later, past
// GHSA-ghv9-86vm-4v8m (CVE-2026-137199), where spawning a batch file on Windows is a command injection. `@opencode/util`
// @opencode/util declares 7.1.2, so no override is needed; this test is what notices when an install resolves a copy below the
// floor.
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

  test("resolves plugin-contract over git+https at the ref package.json pins", () => {
    const pkg = JSON.parse(read("package.json")) as { devDependencies?: Record<string, string> }
    const spec = pkg.devDependencies?.["@we-the-rebel-alliance/plugin-contract"] ?? ""
    const tag = /#v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/u.exec(spec)?.[1]
    const commit = /#([0-9a-f]{40})$/u.exec(spec)?.[1]
    expect(tag ?? commit).toBeDefined()
    const lock = JSON.parse(read("package-lock.json")) as {
      packages?: Record<string, { version?: string; resolved?: string }>
    }
    const entry = lock.packages?.["node_modules/@we-the-rebel-alliance/plugin-contract"]
    if (tag !== undefined) expect(entry?.version).toBe(tag)
    if (commit !== undefined) expect(entry?.resolved).toBe(`git+https://github.com/we-the-rebel-alliance/plugin-contract.git#${commit}`)
    expect(entry?.resolved).toMatch(/^git\+https:\/\/github\.com\/we-the-rebel-alliance\/plugin-contract\.git#[0-9a-f]{40}$/u)
    expect(entry?.resolved).not.toContain("git+ssh://")
  })
})

// Bloat (AGENTS.md rule 8): a direct dependency that no source file imports is weight a developer's install carries
// and nobody reads. `effect` was declared at 4.1.0 and imported nowhere: `@opencode/plugin` and `@opencode/sdk` bring
// their own copy, and the bundle takes the contract's chunks, not this one. This test is what notices when it returns.
describe("the direct dependencies", () => {
  const pkg = JSON.parse(read("package.json")) as { devDependencies?: Record<string, string> }
  const declared = Object.keys(pkg.devDependencies ?? {})

  /**
   * A declared package that no `import` names, and why it is still declared: a command the scripts run, ambient type
   * declarations the compiler reads, or a package the plugin standard names beside the host modules. Every entry is a
   * reason, not a suppression: a package with neither an import nor an entry here fails the test.
   */
  const NOT_IMPORTED: Readonly<Record<string, string>> = {
    "@biomejs/biome": "the `biome` command `npm run lint` runs",
    "@opencode/client": "plugin-standard §3 names it beside @opencode/plugin and @opencode/sdk",
    "@types/node": "the ambient Node type declarations `tsconfig.json` sets through `types`",
    "typescript": "the `tsc` command `npm run typecheck` runs",
  }

  /** Every module specifier the tree imports or requires, in `src/`, `test/` and `scripts/`. */
  function specifiers(): Set<string> {
    const found = new Set<string>()
    // This file names every declared package in its own prose and lists, so reading it would let any package pass.
    const self = "test/unit/dependencies.test.ts"
    for (const path of files(["src", "test", "scripts"]).filter((entry) => entry !== self)) {
      for (const match of read(path).matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\(\s*|^\s*import\s+)["']([^"']+)["']/gmu)) {
        const specifier = match[1] ?? ""
        // A package specifier is its name: everything before the second slash of a scoped name, or the first of a bare.
        const name = specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : (specifier.split("/")[0] ?? "")
        if (name !== "") found.add(name)
      }
    }
    return found
  }

  test("are imported by the tree, run as a command, or named by the standard", () => {
    expect(declared, "the plugin declares an effect runtime it never imports").not.toContain("effect")
    const imported = specifiers()
    const unexplained = declared.filter((name) => !imported.has(name) && !(name in NOT_IMPORTED))
    expect(unexplained, "a direct dependency no file imports and no rule explains").toEqual([])
  })

  test("every reason in the list is still needed: a package the tree imports needs no entry", () => {
    const imported = specifiers()
    const stale = Object.keys(NOT_IMPORTED).filter((name) => imported.has(name) || !declared.includes(name))
    expect(stale, "a package in the not-imported list is imported, or no longer declared").toEqual([])
  })

  test("are the ones this repository declares, so a package arrives only with a reason", () => {
    // The set this repository carries: the plugin standard's §3 list (the host modules, the contract, and the build and
    // test tooling) plus `@types/node` for the ambient Node types and `yaml`, which reads a skill's frontmatter at
    // setup. It is this repository's list, not the standard's: a new package is added here deliberately.
    const thisRepository = [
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
    expect(declared.sort()).toEqual(thisRepository.sort())
  })
})
