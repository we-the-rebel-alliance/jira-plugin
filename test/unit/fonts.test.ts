// The docs site serves its typefaces from the repository, as principles decision 0040 describes: OpenMono 1.001 for
// every code surface and Inter 4.1 for normal text, each pinned by SHA-256 beside its licence, with the theme's own
// font loader off and no request to another host.
import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import { parse as parseYaml } from "yaml"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../../", import.meta.url))
const read = (path: string) => readFileSync(join(root, path), "utf8")
const hash = (path: string) => createHash("sha256").update(readFileSync(join(root, path))).digest("hex")

interface Pin {
  readonly path: string
  readonly weight: string
  readonly style: string
  readonly sha256: string
}

const FONTS = [
  { directory: "docs/fonts/openmono", faces: 4 },
  { directory: "docs/fonts/inter", faces: 2 },
] as const

/** The faces an attribution pins: its path, weight, style and SHA-256. */
function pins(directory: string): Pin[] {
  const found: Pin[] = []
  for (const match of read(`${directory}/ATTRIBUTION.md`).matchAll(
    /^\| `([^`]+\.woff2)` \| ([^|]+) \| ([^|]+) \| `([0-9a-f]{64})` \|$/gmu,
  )) {
    const [, file, weight, style, sha256] = match
    if (file === undefined || weight === undefined || style === undefined || sha256 === undefined) continue
    found.push({ path: `${directory}/${file}`, weight: weight.trim(), style: style.trim(), sha256 })
  }
  return found
}

/** Every file under a folder with one of the extensions. */
function textFiles(directory: string, extensions: readonly string[]): string[] {
  const found: string[] = []
  for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`
    if (entry.isDirectory()) found.push(...textFiles(path, extensions))
    else if (extensions.some((extension) => entry.name.endsWith(extension))) found.push(path)
  }
  return found
}

describe("the fonts", () => {
  test("ships every face its attribution pins, with the bytes it pins", () => {
    for (const font of FONTS) {
      const pinned = pins(font.directory)
      expect(pinned, `${font.directory} pins no faces`).toHaveLength(font.faces)
      const faces = readdirSync(join(root, font.directory)).filter((name) => name.endsWith(".woff2"))
      expect(faces.sort(), `${font.directory} ships a face its attribution does not pin`).toEqual(
        pinned.map((face) => basename(face.path)).sort(),
      )
      for (const face of pinned) {
        expect(existsSync(join(root, face.path)), `${face.path} is missing`).toBe(true)
        expect(hash(face.path), `${face.path} does not match its pin`).toBe(face.sha256)
      }
      expect(existsSync(join(root, font.directory, "OFL.txt")), `${font.directory} ships no OFL.txt`).toBe(true)
    }
  })

  test("names the release and the archive each directory came from", () => {
    const openmono = read("docs/fonts/openmono/ATTRIBUTION.md")
    expect(openmono).toContain("OpenMono-1.001.zip")
    expect(openmono).toContain("9432b508cb1e7a839262616e6967c58cdafcf18d1ef6dba46d11ac3695637477")
    const inter = read("docs/fonts/inter/ATTRIBUTION.md")
    expect(inter).toContain("Inter-4.1.zip")
    expect(inter).toContain("9883fdd4a49d4fb66bd8177ba6625ef9a64aa45899767dde3d36aa425756b11e")
  })

  test("sets code in OpenMono and text in Inter, served from docs/fonts", () => {
    const config = parseYaml(read("mkdocs.yml"), { logLevel: "silent" }) as { theme?: { font?: unknown } }
    expect(config.theme?.font, "mkdocs.yml leaves the theme's font loader on").toBe(false)
    const css = read("docs/stylesheets/extra.css")
    expect(css).toContain('--md-code-font: "OpenMono"')
    expect(css).toContain('--md-text-font: "Inter"')
    for (const face of [...pins("docs/fonts/openmono"), ...pins("docs/fonts/inter")]) {
      expect(css, `${face.path} is not declared`).toContain(`url("../${face.path.slice("docs/".length)}")`)
    }
    expect(css).toMatch(/\.md-typeset code,[\s\S]*?font-feature-settings: "kern", "calt";/u)
  })

  test("asks no font host", () => {
    const paths = ["mkdocs.yml", "package.json", ...textFiles("docs", [".md", ".css", ".html", ".yml", ".yaml", ".js"])]
    const found = paths.filter((path) => /fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net|fonts\.bunny\.net|font[s]ource/u.test(read(path)))
    expect(found).toEqual([])
  })

  test("names no font package", () => {
    expect(read("package.json")).not.toMatch(/@fontsource|typeface-|fontsource-/u)
  })
})
