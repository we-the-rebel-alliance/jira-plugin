import type { Plugin } from "@opencode/plugin"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, test, vi } from "vitest"
import type { StatusAnswer } from "@we-the-rebel-alliance/plugin-contract/accounts"
import { createHandlers } from "../../src/handlers/index.ts"
import { OwnerCache } from "../../src/owners.ts"
import { watchAccountStatus } from "../../src/watch.ts"
import { handlerDeps, methodCall } from "../support/deps.ts"
import { FakeJira } from "../support/fake-jira.ts"

function withTempDir<T>(run: (dir: string) => Promise<T> | T): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "jira-owners-"))
  return Promise.resolve(run(dir)).finally(() => {
    rmSync(dir, { recursive: true, force: true })
  })
}

function withOwners(dir: string, statuses: Readonly<Record<string, "connected" | "needs_auth" | "pending" | "disabled" | "failed">> = {}) {
  const fake = new FakeJira()
  const { deps } = handlerDeps(fake, undefined, statuses)
  const owners = new OwnerCache({ dir })
  const nextDeps = { ...deps, owners }
  return { deps: nextDeps, handlers: createHandlers(nextDeps), owners, fake }
}

describe("persistent OwnerCache", () => {
  test("survives restart and returns owners in status before any probe or events_list without calling the provider", async () => {
    await withTempDir(async (dir) => {
      const first = withOwners(dir)
      await first.handlers.probe.run({ source: "jira" }, methodCall("work"))
      await first.handlers.events_list.run({ source: "jira" }, methodCall("personal"))

      const second = withOwners(dir)
      second.fake.calls.length = 0
      const answer = (await second.handlers.status.run({}, methodCall("work"))) as StatusAnswer
      expect(answer.state).toBe("ready")
      expect(answer.accounts).toEqual([
        { alias: "work", state: "ready", owner: { id: "atlassian:acc-work-ana", label: "Ana Silva" } },
        { alias: "personal", state: "ready", owner: { id: "atlassian:acc-personal-ana", label: "Ana Silva" } },
      ])
      expect(second.fake.calls).toEqual([])
      expect(statSync(join(dir, "work.json")).mode & 0o777).toBe(0o600)
      expect(statSync(join(dir, "personal.json")).mode & 0o777).toBe(0o600)
      expect(readdirSync(dir).sort()).toEqual(["personal.json", "work.json"])
    })
  })

  test("honours XDG_STATE_HOME when no directory option is passed", async () => {
    await withTempDir(async (stateHome) => {
      const previous = process.env.XDG_STATE_HOME
      process.env.XDG_STATE_HOME = stateHome
      try {
        const first = new OwnerCache()
        first.set("work", { id: "atlassian:acc-work-ana", label: "Ana Silva" })

        const second = new OwnerCache()
        expect(second.get("work")).toEqual({ id: "atlassian:acc-work-ana", label: "Ana Silva" })
        const ownersDir = join(stateHome, "jira", "owners")
        expect(statSync(ownersDir).mode & 0o777).toBe(0o700)
        expect(statSync(join(ownersDir, "work.json")).mode & 0o777).toBe(0o600)
      } finally {
        if (previous === undefined) delete process.env.XDG_STATE_HOME
        else process.env.XDG_STATE_HOME = previous
      }
    })
  })

  test("omits owner and clears persisted state on needs_auth, while keeping it across transient boot errors", async () => {
    await withTempDir(async (dir) => {
      const initial = withOwners(dir)
      await initial.handlers.probe.run({ source: "jira" }, methodCall("work"))
      await initial.handlers.probe.run({ source: "jira" }, methodCall("personal"))

      // Pending, failed and disabled omit owner from status without wiping disk.
      for (const status of ["pending", "failed", "disabled"] as const) {
        const transient = withOwners(dir, { work: status, personal: "connected" })
        const answer = (await transient.handlers.status.run({}, methodCall("work"))) as StatusAnswer
        expect(answer.accounts.find((entry) => entry.alias === "work")?.owner).toBeUndefined()
        expect(answer.accounts.find((entry) => entry.alias === "personal")?.owner).toEqual({
          id: "atlassian:acc-personal-ana",
          label: "Ana Silva",
        })
        expect(existsSync(join(dir, "work.json"))).toBe(true)
      }

      // Absent MCP server entry during boot omits owner without wiping disk.
      const absent = withOwners(dir)
      const absentHandlers = createHandlers({
        ...absent.deps,
        mcp: { list: async () => ({ data: [{ name: "jira-personal", status: { status: "connected" } }] }) } as never,
      })
      const absentAnswer = (await absentHandlers.status.run({}, methodCall("work"))) as StatusAnswer
      expect(absentAnswer.accounts.find((entry) => entry.alias === "work")).toMatchObject({ state: "needs_sign_in" })
      expect(absentAnswer.accounts.find((entry) => entry.alias === "work")?.owner).toBeUndefined()
      expect(existsSync(join(dir, "work.json"))).toBe(true)

      // Explicit needs_auth omits owner and deletes the persisted file for work only.
      const signedOut = withOwners(dir, { work: "needs_auth", personal: "connected" })
      const signedOutAnswer = (await signedOut.handlers.status.run({}, methodCall("work"))) as StatusAnswer
      expect(signedOutAnswer.accounts.find((entry) => entry.alias === "work")).toEqual({ alias: "work", state: "needs_sign_in" })
      expect(signedOutAnswer.accounts.find((entry) => entry.alias === "personal")?.owner).toEqual({
        id: "atlassian:acc-personal-ana",
        label: "Ana Silva",
      })
      expect(existsSync(join(dir, "work.json"))).toBe(false)
      expect(existsSync(join(dir, "personal.json"))).toBe(true)

      // A restarted instance sees work cleared and personal intact.
      const restarted = withOwners(dir)
      const restartedAnswer = (await restarted.handlers.status.run({}, methodCall("work"))) as StatusAnswer
      expect(restartedAnswer.accounts.find((entry) => entry.alias === "work")?.owner).toBeUndefined()
      expect(restartedAnswer.accounts.find((entry) => entry.alias === "personal")?.owner).toEqual({
        id: "atlassian:acc-personal-ana",
        label: "Ana Silva",
      })
    })
  })

  test("watchAccountStatus clears persisted owner only on needs_sign_in and forget clears only the removed alias", async () => {
    await withTempDir(async (dir) => {
      const owners = new OwnerCache({ dir })
      owners.set("work", { id: "atlassian:acc-work-ana", label: "Ana Silva" })
      owners.set("personal", { id: "atlassian:acc-personal-ana", label: "Ana Silva" })

      let current: { status: "connected" | "pending" | "failed" | "needs_auth"; error?: string } = { status: "failed", error: "temporary outage" }
      let releaseNext!: () => void
      const next = new Promise<void>((resolve) => {
        releaseNext = resolve
      })
      const subscribe = ({ signal }: { signal: AbortSignal }) =>
        (async function* () {
          yield { type: "mcp.status.changed", data: { server: "jira-work" } }
          await next
          current = { status: "needs_auth" }
          yield { type: "mcp.status.changed", data: { server: "jira-work" } }
          await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }))
        })()
      const ctx = {
        event: { subscribe },
        mcp: {
          list: async () => ({
            data: [
              { name: "jira-work", status: current },
              { name: "jira-personal", status: { status: "connected" } },
            ],
          }),
        },
      } as unknown as Pick<Plugin.Context, "event" | "mcp">
      const emitted: { account: string; state: string }[] = []
      const watcher = watchAccountStatus(ctx, async (_event, data) => void emitted.push(data), {
        getNames: () => new Map([["work", "jira-work"], ["personal", "jira-personal"]]),
        owners,
      })

      await vi.waitFor(() => expect(emitted).toHaveLength(1))
      expect(emitted[0]).toEqual({ account: "work", state: "error" })
      expect(new OwnerCache({ dir }).get("work")).toEqual({ id: "atlassian:acc-work-ana", label: "Ana Silva" })

      releaseNext()
      await vi.waitFor(() => expect(emitted).toHaveLength(2))
      expect(emitted[1]).toEqual({ account: "work", state: "needs_sign_in" })
      expect(new OwnerCache({ dir }).get("work")).toBeUndefined()
      expect(new OwnerCache({ dir }).get("personal")).toEqual({ id: "atlassian:acc-personal-ana", label: "Ana Silva" })

      // Simulates accounts_remove calling watcher.forget(alias).
      watcher.forget("personal")
      await watcher.stop()
      expect(new OwnerCache({ dir }).get("personal")).toBeUndefined()
      expect(readdirSync(dir)).toEqual([])
    })
  })

  test("rejects invalid aliases for disk access, ignores corrupt files and symlinks, and strips extra fields", async () => {
    await withTempDir(async (root) => {
      const dir = join(root, "owners")
      const outsideTarget = join(root, "outside.json")
      writeFileSync(outsideTarget, JSON.stringify({ id: "atlassian:leak", label: "Leak" }), { mode: 0o600 })

      const cache = new OwnerCache({ dir })
      cache.set("../escape", { id: "atlassian:bad", label: "Bad" })
      cache.set("foo/bar", { id: "atlassian:bad", label: "Bad" })
      cache.set("BAD", { id: "atlassian:bad", label: "Bad" })
      expect(existsSync(join(root, "escape.json"))).toBe(false)
      expect(new OwnerCache({ dir }).get("../escape")).toBeUndefined()

      // Extra fields are never written to disk.
      cache.set("work", { id: "atlassian:acc-work-1", label: "Work User", extra: "should-not-persist" } as never)
      expect(JSON.parse(readFileSync(join(dir, "work.json"), "utf8"))).toEqual({ id: "atlassian:acc-work-1", label: "Work User" })
      expect(new OwnerCache({ dir }).get("work")).toEqual({ id: "atlassian:acc-work-1", label: "Work User" })

      // Corrupt JSON is ignored cleanly without throwing.
      writeFileSync(join(dir, "broken.json"), "{not-json", { mode: 0o600 })
      expect(new OwnerCache({ dir }).get("broken")).toBeUndefined()

      // Symlinks are never followed on read.
      symlinkSync(outsideTarget, join(dir, "linked.json"))
      expect(new OwnerCache({ dir }).get("linked")).toBeUndefined()
    })
  })
})
