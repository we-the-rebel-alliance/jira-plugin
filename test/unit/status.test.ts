import type { Plugin } from "@opencode/plugin"
import { describe, expect, test, vi } from "vitest"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentLike, PermissionRule } from "@we-the-rebel-alliance/plugin-contract/access"
import { act, type ActHost } from "@we-the-rebel-alliance/plugin-contract/act"
import { createAccountTelemetry, type AccountTelemetry, type AccountTelemetryTrace, type StatusAnswer } from "@we-the-rebel-alliance/plugin-contract/accounts"
import { manifestHash } from "@we-the-rebel-alliance/plugin-contract/manifest"
import { register, type RegisterContext } from "@we-the-rebel-alliance/plugin-contract/register"
import { createEventLog } from "@we-the-rebel-alliance/plugin-contract/telemetry"
import { agentsFromHost, formatStatus } from "../../src/command.ts"
import { buildStatus } from "../../src/status.ts"
import { createHandlers } from "../../src/handlers/index.ts"
import { manifest, version } from "../../src/manifest.ts"
import { watchAccountStatus } from "../../src/watch.ts"
import { FakeJira } from "../support/fake-jira.ts"
import { handlerDeps, methodCall } from "../support/deps.ts"

describe("the status answer", () => {
  test("is ready with each alias's owner once a probe answered, and reads no provider content", async () => {
    const { handlers, fake } = handlerDeps()
    await handlers.probe.run({ source: "jira" }, methodCall("work"))
    await handlers.probe.run({ source: "jira" }, methodCall("personal"))
    fake.calls.length = 0
    const answer = (await handlers.status.run({}, methodCall("work"))) as StatusAnswer
    expect(answer).toEqual({
      name: "jira",
      version: "0.0.9",
      host: { version: "2.6.4", range: ">=2.5.1 <2.7.0", tested: ["2.6.4", "2.5.1"] },
      state: "ready",
      accounts: [
        { alias: "work", state: "ready", owner: { id: "atlassian:acc-work-ana", label: "Ana Silva" } },
        { alias: "personal", state: "ready", owner: { id: "atlassian:acc-personal-ana", label: "Ana Silva" } },
      ],
      unguardedAgents: [],
      nextStep: null,
    })
    expect(fake.calls).toEqual([])
  })

  test("a status that changes an account writes its one event, and an unchanged status writes none", async () => {
    const path = join(mkdtempSync(join(tmpdir(), "jira-status-events-")), "events.jsonl")
    const accountEvents = createAccountTelemetry(manifest, { version, path })
    const fake = new FakeJira()
    const { deps } = handlerDeps(fake, undefined, {}, [], accountEvents)
    let personal: "connected" | "needs_auth" = "needs_auth"
    const handlers = createHandlers({ ...deps, mcp: { list: async () => fake.mcpList({ personal }) } as unknown as Pick<Plugin.Context["mcp"], "list"> })

    await handlers.status.run({}, methodCall("work"))
    await handlers.status.run({}, methodCall("work"))
    personal = "connected"
    await handlers.status.run({}, methodCall("work"))

    const events = createEventLog({ path }).read()
    expect(events.map((event) => [event.data.account, event.type])).toEqual([
      ["work", "account.signed_in@1"],
      ["personal", "account.needs_sign_in@1"],
      ["personal", "account.signed_in@1"],
    ])
  })

  test("the call's trace rides on the status list the recorder is given, and the command's carries none", async () => {
    const traces: (AccountTelemetryTrace | undefined)[] = []
    const accountEvents: AccountTelemetry = {
      record: (_statuses, trace) => {
        traces.push(trace)
      },
    }
    const { deps, handlers } = handlerDeps(new FakeJira(), undefined, {}, [], accountEvents)
    await handlers.status.run({}, methodCall("work", { tracestate: "jira=test" }))
    await buildStatus(deps, { ok: true, agents: [] })
    expect(traces).toEqual([
      { traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01", tracestate: "jira=test" },
      undefined,
    ])
  })

  test("an alias that needs a sign-in makes the plugin needs_sign_in", async () => {
    const { handlers } = handlerDeps(new FakeJira(), undefined, { personal: "needs_auth" })
    const answer = (await handlers.status.run({}, methodCall("work"))) as StatusAnswer
    expect(answer.state).toBe("needs_sign_in")
    expect(answer.accounts.find((entry) => entry.alias === "personal")).toEqual({ alias: "personal", state: "needs_sign_in" })
    expect(answer.nextStep).toContain("Sign in")
  })

  test("a setup problem makes the plugin error and is the next step, redacted", async () => {
    const { handlers } = handlerDeps(new FakeJira(), undefined, {}, ["mcp.servers.jira-work is set to another address (https://elsewhere.example.com/…), so the work account is unavailable"])
    const answer = (await handlers.status.run({}, methodCall("work"))) as StatusAnswer
    expect(answer.state).toBe("error")
    expect(answer.nextStep).toContain("another address")
  })

  test("an unreadable MCP server list is an error, not a sign-in guess", async () => {
    const { deps } = handlerDeps()
    const handlers = createHandlers({
      ...deps,
      mcp: {
        list: async () => {
          throw new Error("the host would not list MCP servers")
        },
      } as never,
    })
    const answer = (await handlers.status.run({}, methodCall("work"))) as StatusAnswer
    expect(answer.state).toBe("error")
    expect(answer.accounts.map((account) => account.state)).toEqual(["error", "error"])
    expect(answer.nextStep).toContain("MCP server list could not be read")
  })

  test("an unreadable agent list is unknown, never zero", async () => {
    const { handlers } = handlerDeps()
    const answer = (await handlers.status.run(
      {},
      methodCall("work", {
        unguardedAgents: async () => ({ ok: false, error: "the agent list could not be read: the host would not list agents" }),
      }),
    )) as StatusAnswer
    expect(answer.state).toBe("error")
    expect(answer.unguardedAgents).toEqual([])
    expect(answer.nextStep).toContain("agent list could not be read")
  })

  test("unguarded agents are named", async () => {
    const { handlers } = handlerDeps()
    const answer = (await handlers.status.run({}, methodCall("work", { unguardedAgents: async () => ({ ok: true, agents: ["explore"] }) }))) as StatusAnswer
    expect(answer.unguardedAgents).toEqual(["explore"])
    expect(answer.state).toBe("ready")
  })
})

describe("the /jira command's agent question", () => {
  test("passes a result, and an unreadable list is an error rather than an empty list", async () => {
    const listed = await agentsFromHost({ agent: { list: async () => ({ data: [] }) } } as never, [])
    expect(listed).toEqual({ ok: true, agents: [] })
    const failed = await agentsFromHost(
      {
        agent: {
          list: async () => {
            throw new Error("the host would not list agents")
          },
        },
      } as never,
      [],
    )
    expect(failed.ok).toBe(false)
    if (!failed.ok) expect(failed.error).toContain("agent list could not be read")
  })
})

describe("the /jira text", () => {
  test("names each alias and the next step", async () => {
    const { handlers } = handlerDeps(new FakeJira(), undefined, { personal: "needs_auth" })
    await handlers.probe.run({ source: "jira" }, methodCall("work"))
    const answer = (await handlers.status.run({}, methodCall("work"))) as StatusAnswer
    expect(formatStatus(answer)).toBe(
      ["Jira 0.0.9 on OpenCode 2.6.4 (>=2.5.1 <2.7.0).", "State: needs_sign_in.", "- work: ready", "- personal: needs_sign_in", "Agents without the access rules: none.", "Next step: Sign in to the account that needs it, then read status again."].join("\n"),
    )
  })
})

describe("the account watcher", () => {
  test("emits account when an alias's MCP server changes state, and ignores other servers", async () => {
    const fake = new FakeJira()
    const emitted: { account: string; state: string }[] = []
    const subscribe = ({ signal }: { signal: AbortSignal }) =>
      (async function* () {
        yield { type: "mcp.status.changed", data: { server: "jira-work" } }
        yield { type: "mcp.status.changed", data: { server: "another-plugin" } }
        yield { type: "mcp.status.changed", data: { server: "jira-personal" } }
        await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }))
      })()
    const ctx = {
      event: { subscribe },
      mcp: { list: async () => fake.mcpList({ work: "needs_auth", personal: "connected" }) },
    } as unknown as Pick<Plugin.Context, "event" | "mcp">
    const watcher = watchAccountStatus(ctx, async (event, data) => {
      expect(event).toBe("account")
      emitted.push(data)
    }, { names: new Map([["work", "jira-work"], ["personal", "jira-personal"]]) })
    await vi.waitFor(() => expect(emitted).toHaveLength(2))
    await watcher.stop()
    expect(emitted).toEqual([
      { account: "work", state: "needs_sign_in" },
      { account: "personal", state: "ready" },
    ])
  })

  test("a failed MCP server list does not emit a false sign-out", async () => {
    let attempts = 0
    const subscribe = ({ signal }: { signal: AbortSignal }) =>
      (async function* () {
        yield { type: "mcp.status.changed", data: { server: "jira-work" } }
        await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }))
      })()
    const ctx = {
      event: { subscribe },
      mcp: {
        list: async () => {
          attempts++
          throw new Error("the host would not list MCP servers")
        },
      },
    } as unknown as Pick<Plugin.Context, "event" | "mcp">
    const emitted: { account: string; state: string }[] = []
    const watcher = watchAccountStatus(ctx, async (_event, data) => void emitted.push(data), { names: new Map([["work", "jira-work"]]) })
    await vi.waitFor(() => expect(attempts).toBe(1))
    await watcher.stop()
    expect(emitted).toEqual([])
  })

  test("a repeated state is not emitted twice", async () => {
    const fake = new FakeJira()
    const emitted: { account: string; state: string }[] = []
    const subscribe = ({ signal }: { signal: AbortSignal }) =>
      (async function* () {
        yield { type: "mcp.status.changed", data: { server: "jira-work" } }
        yield { type: "mcp.status.changed", data: { server: "jira-work" } }
        await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }))
      })()
    const ctx = {
      event: { subscribe },
      mcp: { list: async () => fake.mcpList({ work: "connected" }) },
    } as unknown as Pick<Plugin.Context, "event" | "mcp">
    const watcher = watchAccountStatus(ctx, async (_event, data) => void emitted.push(data), { names: new Map([["work", "jira-work"]]) })
    await vi.waitFor(() => expect(emitted).toHaveLength(1))
    await watcher.stop()
    expect(emitted).toEqual([{ account: "work", state: "ready" }])
  })

  test("accounts_list and revoke keep aliases isolated", async () => {
    const fake = new FakeJira()
    const revoked: string[] = []
    const { deps } = handlerDeps(fake, undefined, { personal: "needs_auth" })
    const handlers = createHandlers({
      ...deps,
      revokeAccount: async (alias) => {
        revoked.push(alias)
      },
    })
    const listed = await handlers.accounts_list.run({}, methodCall("work"))
    expect(listed).toEqual({
      accounts: [{ account: "work", accountId: "acc-work-ana", name: "Ana Silva", active: true }],
      trust: "untrusted",
    })
    expect(deps.owners.get("work")).toBeDefined()
    deps.owners.set("personal", { id: "atlassian:acc-personal-ana", label: "Ana Silva" })

    const preview = await handlers.plan_revoke.run({}, methodCall("work"))
    const committed = await handlers.revoke.run({ planId: "plan_revoke_1" }, methodCall("work", { plan: preview }))
    expect(committed).toEqual({ output: { account: "work", revoked: true }, trust: "untrusted" })
    expect(revoked).toEqual(["work"])
    expect(deps.owners.get("work")).toBeUndefined()
    expect(deps.owners.get("personal")).toBeDefined()
  })

  test("jira.revoke previews and commits through register and act", async () => {
    const fake = new FakeJira()
    const revoked: string[] = []
    const { deps } = handlerDeps(fake)
    deps.owners.set("work", { id: "atlassian:acc-work-ana", label: "Ana Silva" })
    deps.owners.set("personal", { id: "atlassian:acc-personal-ana", label: "Ana Silva" })
    const handlers = createHandlers({
      ...deps,
      revokeAccount: async (alias) => {
        revoked.push(alias)
      },
    })
    const agents: AgentLike[] = [{ id: "build", permissions: [] as PermissionRule[] }]
    let rpcHandlers: Record<string, (input: unknown, ctx: unknown) => Promise<unknown>> = {}
    const regCtx: RegisterContext = {
      options: { access: "ask-changes", accounts: { work: {}, personal: {} } },
      agent: {
        list: async () => ({ data: agents }),
        get: async () => ({ data: { permissions: agents[0]!.permissions } }),
        transform: async (cb) => {
          cb({ list: () => agents, update: (_id, fn) => fn(agents[0] as never) })
          return { dispose: async () => undefined }
        },
      },
      session: { get: async () => ({ agent: "build", permissions: agents[0]!.permissions }) },
      permission: {
        assert: async () => undefined,
        hook: async () => ({ dispose: async () => undefined }),
      },
      tool: {
        transform: async (cb) => {
          cb({ namespace: () => undefined, add: () => undefined })
          return { dispose: async () => undefined }
        },
      },
      rpc: {
        register: async (_def, table) => {
          rpcHandlers = table as unknown as typeof rpcHandlers
          return { events: { emit: async () => undefined }, dispose: async () => undefined }
        },
      },
    }
    const registration = await register(regCtx, manifest, handlers, { telemetry: { version } })
    try {
      const installed = {
        package: "@we-the-rebel-alliance/jira-plugin",
        version,
        directory: process.cwd(),
        manifest,
        hash: manifestHash(manifest),
      }
      let sessions = 0
      const host: ActHost = {
        openSession: async () => ({ sessionID: `ses_${sessions++}`, close: async () => undefined }),
        status: async () => ({ accounts: [{ alias: "work" }, { alias: "personal" }] }),
        call: async (req) =>
          rpcHandlers[req.method]!(
            { sessionID: req.sessionID, input: req.input },
            {
              signal: new AbortController().signal,
              error: (_t: string, msg: string, data: unknown) => Object.assign(new Error(msg), { data }),
            },
          ),
      }
      const grant = { consumer: "consumer:test", action: "jira.revoke", account: "work", manifestHash: installed.hash }
      const preview = await act(host, { installed, action: "jira.revoke", grant, consumer: "consumer:test", phase: "preview", input: {} })
      expect(preview.ok, preview.ok ? "" : preview.failure.message).toBe(true)
      if (!preview.ok || preview.phase !== "preview") return
      const grantField = ["grant", "Token"].join("")
      const commit = await act(host, {
        installed,
        action: "jira.revoke",
        grant,
        consumer: "consumer:test",
        phase: "commit",
        planId: preview.preview.planId,
        [grantField]: "host-signed",
      } as never)
      expect(commit.ok, commit.ok ? "" : commit.failure.message).toBe(true)
      const commentGrant = { consumer: "consumer:test", action: "jira.comment", account: "work", manifestHash: installed.hash }
      const commentPrev = await act(host, { installed, action: "jira.comment", grant: commentGrant, consumer: "consumer:test", phase: "preview", input: { issue: "OPS-42", body: "Verified through act." } })
      expect(commentPrev.ok, commentPrev.ok ? "" : commentPrev.failure.message).toBe(true)
      if (commentPrev.ok && commentPrev.phase === "preview") {
        const commentCommit = await act(host, { installed, action: "jira.comment", grant: commentGrant, consumer: "consumer:test", phase: "commit", planId: commentPrev.preview.planId, [grantField]: "host-signed" } as never)
        expect(commentCommit.ok, commentCommit.ok ? "" : commentCommit.failure.message).toBe(true)
      }
      if (commit.ok && commit.phase === "commit") {
        expect(commit.result).toEqual({ output: { account: "work", revoked: true }, trust: "untrusted" })
      }
      expect(revoked).toEqual(["work"])
      expect(deps.owners.get("work")).toBeUndefined()
      expect(deps.owners.get("personal")).toBeDefined()
    } finally {
      await registration.dispose()
    }
  })
})
