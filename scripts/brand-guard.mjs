#!/usr/bin/env node
// The brand guard: no product brand appears in the plugin's source, docs, skills, tests, scripts or changelog, in a
// file's name or in its text.
//
//   node scripts/brand-guard.mjs [--root <directory>] [--self-test]
//
// The words are built from parts so this guard does not carry the names it refuses. The generated `dist/` bundle and
// the lockfile are skipped: `dist/` carries the contract's own default sign-in brand, which the plugin never calls,
// and the lockfile records the packages a build resolved. `--self-test` checks this tree, then proves the guard
// refuses a planted name in a page, a source file, a script, a path and an extensionless file.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, extname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const WORDS = [["jel", "ly"].join(""), ["to", "qan"].join(""), ["ru", "ne"].join("")]
// The first two names match anywhere in a name, with their prefixes and suffixes, because a name can put a letter or
// an underscore before them. The third must start a token, so an ordinary word that contains its letters is not
// refused; an underscore, a hyphen or a dot before it is a token start.
const PATTERNS = [
  new RegExp(`[A-Za-z0-9_.-]*(?:${WORDS[0]}|${WORDS[1]})[A-Za-z0-9_.-]*`, "gi"),
  new RegExp(`(?<![A-Za-z0-9])[A-Za-z0-9_.-]*?(?<![A-Za-z0-9])${WORDS[2]}s?[A-Za-z0-9_.-]*(?![A-Za-z0-9])`, "gi"),
]
const SKIP_DIRECTORIES = new Set([".git", "node_modules", "dist", "release", "site", ".venv", "__pycache__"])
const SKIP_FILES = new Set(["package-lock.json", "bun.lock", "bun.lockb", "yarn.lock", "pnpm-lock.yaml"])
const BINARY = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".ico", ".webp", ".avif", ".pdf", ".zip", ".gz", ".tgz", ".tar",
  ".woff", ".woff2", ".ttf", ".otf", ".eot", ".mp4", ".mov", ".mp3", ".wav", ".ogg", ".wasm", ".node",
  ".so", ".dylib", ".dll", ".exe", ".jar", ".class", ".pyc", ".db", ".sqlite",
])

const args = process.argv.slice(2)
const selfTest = args.includes("--self-test")
const rootAt = args.indexOf("--root")
const root = rootAt >= 0 && args[rootAt + 1] !== undefined ? resolve(args[rootAt + 1]) : join(dirname(fileURLToPath(import.meta.url)), "..")

/** Whether a file's content is text the guard reads: anything not a known binary file and not a lockfile. */
function isTextFile(path) {
  const name = basename(path)
  if (SKIP_FILES.has(name)) return false
  if (BINARY.has(extname(name).toLowerCase())) return false
  return !readFileSync(path).includes(0)
}

/** Every file the guard reads, relative to the root. */
function files(directory, rootDirectory) {
  const found = []
  for (const entry of readdirSync(join(rootDirectory, directory), { withFileTypes: true })) {
    if (SKIP_DIRECTORIES.has(entry.name)) continue
    const path = directory === "" ? entry.name : `${directory}/${entry.name}`
    if (entry.isDirectory()) {
      found.push(...files(path, rootDirectory))
      continue
    }
    if (!SKIP_FILES.has(entry.name)) found.push(path)
  }
  return found
}

/** Every match of a pattern in one text, with its 1-based line number. */
function matches(text) {
  const found = []
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    for (const pattern of PATTERNS) {
      for (const match of line.matchAll(new RegExp(pattern.source, "gi"))) found.push({ line: index + 1, word: match[0] })
    }
  }
  return found
}

/** The brand words in one path. */
function pathWords(path) {
  const found = []
  for (const pattern of PATTERNS) {
    for (const match of path.matchAll(new RegExp(pattern.source, "gi"))) found.push(match[0])
  }
  return found
}

/** The brand words in one tree, in a path or in a text file. */
function scan(rootDirectory) {
  const hits = []
  for (const path of files("", rootDirectory)) {
    for (const word of pathWords(path)) hits.push(`${path}: path: ${word}`)
    const full = join(rootDirectory, path)
    if (!isTextFile(full)) continue
    for (const match of matches(readFileSync(full, "utf8"))) hits.push(`${path}:${match.line}: ${match.word}`)
  }
  return hits
}

/** Report the hits, and return the exit code. */
function report(hits, rootDirectory) {
  if (hits.length === 0) {
    console.log(`brand guard: no brand word in ${rootDirectory}`)
    return 0
  }
  console.error(`brand guard: ${hits.length} brand word${hits.length === 1 ? "" : "s"} found`)
  for (const hit of hits) console.error(`  ${hit}`)
  return 1
}

const realHits = scan(root)
if (realHits.length > 0) process.exit(report(realHits, root))

if (selfTest) {
  const ordinary = ["pru", "ne"].join("")
  const clean = mkdtempSync(join(tmpdir(), "brand-guard-clean-"))
  try {
    writeFileSync(join(clean, "clean.md"), `A page talks about a ${ordinary} and ${ordinary}s.\n`)
    if (scan(clean).length > 0) {
      console.error("brand guard: self-test: a clean tree was refused")
      process.exit(1)
    }
  } finally {
    rmSync(clean, { recursive: true, force: true })
  }

  const joined = ["hey", WORDS[0]].join("")
  const cases = [
    { path: "page.md", text: `A page names ${WORDS[0]} and ${WORDS[1]}.\n`, expect: [WORDS[0], WORDS[1]] },
    { path: "source.ts", text: `const name = "work_${WORDS[0]}"\n`, expect: [`work_${WORDS[0]}`] },
    { path: "prefixed.md", text: `A page names My${WORDS[1]}.\n`, expect: [`My${WORDS[1]}`] },
    { path: "plural.md", text: `A page names ${WORDS[2]}s.\n`, expect: [`${WORDS[2]}s`] },
    { path: "script.sh", text: `echo work_${WORDS[2]}\n`, expect: [`work_${WORDS[2]}`] },
    { path: `src/work_${WORDS[0]}.ts`, text: "A file whose name carries a brand.\n", expect: ["path", `work_${WORDS[0]}.ts`] },
    { path: `src/work_${WORDS[2]}.ts`, text: "A file whose name carries a brand.\n", expect: ["path", `work_${WORDS[2]}.ts`] },
    { path: "NOTICE", text: `An extensionless file names ${WORDS[1]}_artifacts.\n`, expect: [`${WORDS[1]}_artifacts`] },
    { path: "unknown.rs", text: `const name = "${WORDS[2]}_tool"\n`, expect: [`${WORDS[2]}_tool`] },
    { path: "joined.md", text: `A page names ${joined}.\n`, expect: [joined] },
  ]
  for (const entry of cases) {
    const directory = mkdtempSync(join(tmpdir(), "brand-guard-case-"))
    try {
      mkdirSync(dirname(join(directory, entry.path)), { recursive: true })
      writeFileSync(join(directory, entry.path), entry.text)
      const hits = scan(directory)
      if (hits.length === 0) {
        console.error(`brand guard: self-test: ${entry.path} was not refused`)
        process.exit(1)
      }
      for (const word of entry.expect) {
        if (!hits.some((hit) => hit.includes(word))) {
          console.error(`brand guard: self-test: ${entry.path} did not report ${word}`)
          process.exit(1)
        }
      }
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  }
  console.log("brand guard: self-test ok")
  process.exit(0)
}

process.exit(report(realHits, root))
