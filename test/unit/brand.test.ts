// The brand guard: no product brand in the source, docs, skills, tests, scripts or changelog, in a file's name or in
// its text.
//
// The guard reads the tree relative to this checkout, and a temporary tree proves it fails on a real hit. The names
// are built from parts so this test does not carry them either.
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../../", import.meta.url))
const guard = join(root, "scripts", "brand-guard.mjs")
const BRANDS = [["jel", "ly"].join(""), ["to", "qan"].join(""), ["ru", "ne"].join("")]
const JOINED = ["hey", BRANDS[0]].join("")
const ORDINARY = ["pru", "ne"].join("")

function run(directory: string, args: readonly string[] = []): { readonly status: number | null; readonly output: string } {
  const result = spawnSync(process.execPath, [guard, "--root", directory, ...args], { encoding: "utf8" })
  return { status: result.status, output: `${result.stdout}${result.stderr}` }
}

describe("the brand guard", () => {
  test("passes on the tree", () => {
    const result = run(root)
    expect(result.status, result.output).toBe(0)
    expect(result.output).toContain("no brand word")
  })

  test("passes its self-test", () => {
    const result = run(root, ["--self-test"])
    expect(result.status, result.output).toBe(0)
    expect(result.output).toContain("self-test ok")
  })

  test("passes on ordinary words that contain the third name's letters", () => {
    const directory = mkdtempSync(join(tmpdir(), "brand-guard-"))
    try {
      writeFileSync(join(directory, "notes.md"), `A page talks about a ${ORDINARY} and ${ORDINARY}s.\n`)
      const result = run(directory)
      expect(result.status, result.output).toBe(0)
      expect(result.output).toContain("no brand word")
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  test("does not follow a skipped directory symlink", () => {
    const directory = mkdtempSync(join(tmpdir(), "brand-guard-"))
    const target = mkdtempSync(join(tmpdir(), "brand-guard-target-"))
    try {
      writeFileSync(join(directory, "notes.md"), "A clean page.\n")
      symlinkSync(target, join(directory, "node_modules"), "dir")
      const result = run(directory)
      expect(result.status, result.output).toBe(0)
      expect(result.output).toContain("no brand word")
    } finally {
      rmSync(directory, { recursive: true, force: true })
      rmSync(target, { recursive: true, force: true })
    }
  })

  test("fails on a name in a page, a source file, a script, a path, an unknown extension and an extensionless file", () => {
    const directory = mkdtempSync(join(tmpdir(), "brand-guard-"))
    try {
      writeFileSync(join(directory, "notes.md"), `A page names work_${BRANDS[0]}, My${BRANDS[1]} and ${JOINED}.\n`)
      writeFileSync(join(directory, "source.ts"), `const name = "${BRANDS[0]}_ops"\n`)
      writeFileSync(join(directory, "script.sh"), `echo work_${BRANDS[2]}\n`)
      writeFileSync(join(directory, "unknown.rs"), `const name = "${BRANDS[2]}_tool"\n`)
      mkdirSync(dirname(join(directory, `src/work_${BRANDS[0]}.ts`)), { recursive: true })
      writeFileSync(join(directory, `src/work_${BRANDS[0]}.ts`), "A file whose name carries a brand.\n")
      writeFileSync(join(directory, `src/work_${BRANDS[2]}.ts`), "A file whose name carries a brand.\n")
      writeFileSync(join(directory, "NOTICE"), `An extensionless file names ${BRANDS[1]}_artifacts.\n`)
      const result = run(directory)
      expect(result.status, result.output).toBe(1)
      for (const line of ["notes.md:1:", "source.ts:1:", "script.sh:1:", "unknown.rs:1:", "NOTICE:1:"]) {
        expect(result.output).toContain(line)
      }
      for (const token of [
        `work_${BRANDS[0]}`,
        `My${BRANDS[1]}`,
        JOINED,
        `${BRANDS[0]}_ops`,
        `work_${BRANDS[2]}`,
        `${BRANDS[1]}_artifacts`,
        `${BRANDS[2]}_tool`,
      ]) {
        expect(result.output).toContain(token)
      }
      for (const path of [`src/work_${BRANDS[0]}.ts`, `src/work_${BRANDS[2]}.ts`]) {
        expect(result.output).toContain(`${path}: path`)
        expect(result.output).toContain(path.slice("src/".length))
      }
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
