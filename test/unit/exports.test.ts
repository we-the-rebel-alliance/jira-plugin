// The greenfield rule (AGENTS.md rule 8): no dead code and no duplication. This test reads every exported declaration
// in `src/`, `test/` and `scripts/` and requires each one to be named somewhere else in the tree, so an export no other
// file uses is caught before it ships. It also requires each exported name to be declared once: a second copy is the
// same code twice, and the bundle carries both.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../../", import.meta.url))

const read = (path: string) => readFileSync(join(root, path), "utf8")

/** Every `.ts` or `.mjs` file under a folder, at any depth. */
function sources(folder: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const path = `${folder}/${entry.name}`
    if (entry.isDirectory()) found.push(...sources(path))
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".mjs")) found.push(path)
  }
  return found
}

/** One exported declaration: the name and the file that declares it. */
interface Declaration {
  readonly name: string
  readonly file: string
}

const DECLARATION = /^export\s+(?:async\s+)?(?:const|function|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gmu

/** Every exported declaration in `src/`, `test/` and `scripts/`. `export default`, `export type { … } from` and a
 * re-export name nothing here. */
function declarations(): Declaration[] {
  const found: Declaration[] = []
  for (const file of [...sources("src"), ...sources("test"), ...sources("scripts")]) {
    for (const match of read(file).matchAll(DECLARATION)) {
      const name = match[1]
      if (name !== undefined) found.push({ name, file })
    }
  }
  return found
}

/** The files a declaration can be used from: the plugin's own sources and everything that holds them to account. */
const readers = [...sources("src"), ...sources("test"), ...sources("scripts")]

const word = (name: string) => new RegExp(`\\b${name.replace(/[$]/gu, "\\$")}\\b`, "u")

describe("the exports", () => {
  test("every export is named by a file other than the one that declares it", () => {
    const dead: string[] = []
    for (const { name, file } of declarations()) {
      const used = readers.filter((reader) => reader !== file).some((reader) => word(name).test(read(reader)))
      if (!used) dead.push(`${file}: ${name}`)
    }
    expect(dead, "a file exports a name no other file uses").toEqual([])
  })

  test("no name is exported from two files", () => {
    const declared = new Map<string, string[]>()
    for (const { name, file } of declarations()) declared.set(name, [...(declared.get(name) ?? []), file])
    const twice = [...declared].filter(([, files]) => files.length > 1).map(([name, files]) => `${name}: ${files.join(", ")}`)
    expect(twice, "one name is declared twice, so the bundle carries both copies").toEqual([])
  })
})
