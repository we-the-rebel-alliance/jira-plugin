import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "vitest"
import { fileURLToPath } from "node:url"
import { OpenCode } from "@opencode/sdk"
import type { Plugin } from "@opencode/plugin"
import { load, resolve } from "@opencode/plugin/host"
import { waitForActivation } from "@we-the-rebel-alliance/plugin-contract/kit"
import { parse as parseYaml } from "yaml"

const root = fileURLToPath(new URL("../..", import.meta.url))

/** The real host's domains this test reads, as `@opencode/plugin` exposes them to a plugin. */
interface Host {
  readonly sessions: {
    create(input: Record<string, unknown>): Promise<{ readonly id: string }>
    prompt(input: Record<string, unknown>): Promise<unknown>
  }
  readonly plugin: {
    list(input: Record<string, unknown>): Promise<{ readonly data: readonly { readonly id?: string }[] }>
  }
  readonly skill: {
    list(input: Record<string, unknown>): Promise<{
      readonly data: readonly { readonly id: string; readonly name: string; readonly description?: string; readonly path: string; readonly content: string }[]
    }>
  }
  close(): Promise<void>
}

function withMcpState(context: Plugin.Context, status: "connected" | "needs_auth"): Plugin.Context {
  return new Proxy(context, {
    get(target, property) {
      if (property === "mcp") {
        return new Proxy(target.mcp, {
          get(mcp, field) {
            if (field === "list") return async () => ({ data: [{ name: "jira", status: { status } }] })
            const value = Reflect.get(mcp, field)
            return typeof value === "function" ? value.bind(mcp) : value
          },
        })
      }
      if (property === "rpc") return Reflect.get(target, property)
      const value = Reflect.get(target, property)
      return typeof value === "function" ? value.bind(target) : value
    },
  })
}

async function runHostWithState(definition: Plugin.Plugin, status: "connected" | "needs_auth", ids: readonly string[]) {
  const project = mkdtempSync(join(tmpdir(), "plugin-skill-project-"))
  const stateHome = mkdtempSync(join(tmpdir(), "plugin-skill-state-"))
  const previousStateHome = process.env.XDG_STATE_HOME
  process.env.XDG_STATE_HOME = stateHome
  const plugin: Plugin.Plugin = {
    id: definition.id,
    setup: (context) => definition.setup(withMcpState(context, status)),
  }
  try {
    const host = (await OpenCode.create({
      plugins: [plugin],
      config: { directory: project },
      app: { name: "opencode", version: "2.6.7" },
      log: { level: "error", emit: () => undefined },
    })) as unknown as Host

    try {
      const session = await host.sessions.create({ location: { directory: project }, agent: "build", permissions: [] })
      await host.sessions.prompt({ sessionID: session.id, text: "activate the skill registration", delivery: "queue" }).catch(() => undefined)
      await waitForActivation({
        isActive: async () => {
          const list = await host.plugin.list({ location: { directory: project } }).catch(() => undefined)
          return list?.data.some((entry) => entry.id === definition.id) ?? false
        },
        timeoutMs: 20_000,
      })
      const answer = await host.skill.list({ location: { directory: project } })
      if (status === "needs_auth") {
        for (const id of ids) {
          assert.equal(answer.data.find((candidate) => candidate.id === id), undefined, `the host registered ${id} while disconnected`)
        }
        return
      }
      for (const id of ids) {
        const skill = answer.data.find((candidate) => candidate.id === id)
        assert.ok(skill !== undefined, `the host did not register the ${id} skill`)
        assert.equal(skill.name, id)
        assert.equal(skill.path, join(root, "skills", id, "SKILL.md"))
        assert.ok(skill.content.trim().length > 0, `the ${id} skill has no body`)
        const text = readFileSync(skill.path, "utf8")
        const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
        assert.ok(frontmatter !== null, `the ${id} skill has no frontmatter`)
        const parsed = parseYaml(frontmatter[1] ?? "") as { readonly description?: unknown }
        assert.equal(typeof parsed.description, "string", `the ${id} skill has no YAML description`)
        const expected = parsed.description as string
        assert.notEqual(expected.trim(), "", `the ${id} skill has an empty description`)
        for (const marker of [">", "|", ">-", "|-", ">+", "|+"]) assert.notEqual(expected.trim(), marker, `the ${id} skill registers the block marker ${marker}, not its text`)
        assert.equal(skill.description, expected, `the ${id} skill description is not the YAML text`)
      }
    } finally {
      await host.close()
    }
  } finally {
    if (previousStateHome === undefined) delete process.env.XDG_STATE_HOME
    else process.env.XDG_STATE_HOME = previousStateHome
    rmSync(stateHome, { recursive: true, force: true })
    rmSync(project, { recursive: true, force: true })
  }
}

test("the real OpenCode 2.6.7 host keeps skills quiet when disconnected and registers them once connected", { timeout: 120_000 }, async () => {
  const entry = resolve({ directory: root }).server
  assert.ok(entry !== undefined, "the package has no server entry")
  const module = (await load(entry)) as { readonly default?: Plugin.Plugin }
  const definition = module.default
  assert.ok(definition !== undefined, "the server entry exports no Plugin.define value")

  const ids = readdirSync(join(root, "skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  assert.ok(ids.length > 0, "the package ships no skill")

  await runHostWithState(definition, "needs_auth", ids)
  await runHostWithState(definition, "connected", ids)
})
