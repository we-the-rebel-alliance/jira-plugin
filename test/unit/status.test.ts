import type { Plugin } from "@opencode/plugin"
import { describe, expect, test, vi } from "vitest"
import { mkdtempSync, readdirSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentLike, PermissionRule } from "@we-the-rebel-alliance/plugin-contract/access"
import { act, type ActHost } from "@we-the-rebel-alliance/plugin-contract/act"
import { createAccountTelemetry, type AccountTelemetry, type AccountTelemetryTrace, type StatusAnswer } from "@we-the-rebel-alliance/plugin-contract/accounts"
import { manifestHash } from "@we-the-rebel-alliance/plugin-contract/manifest"
import { createHostExecution, openExecutionJournal } from "@we-the-rebel-alliance/plugin-contract/execution"
import { createHostRegistration, register, RegisterError, type RegisterContext } from "@we-the-rebel-alliance/plugin-contract/register"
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
      version: "0.0.0-beta.8",
      host: {
        version: "2.6.7",
        range: "2.6.7",
        tested: [],
        note: "OpenCode 2.6.7 is the supported target for jira, and has not been recorded as tested yet.",
      },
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
    expect(answer.nextStep).toContain("Open /mcps, choose jira-personal and sign in")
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
      ["Jira 0.0.0-beta.8 on OpenCode 2.6.7 (2.6.7).", "State: needs_sign_in.", "- work: ready", "- personal: needs_sign_in", "Agents without the access rules: none.", "Next step: Open /mcps, choose jira-personal and sign in, or run: opencode mcp auth jira-personal"].join("\n"),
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

  test("accounts_list keeps aliases isolated and revoke refuses without changing either owner", async () => {
    const fake = new FakeJira()
    const { deps } = handlerDeps(fake, undefined, { personal: "needs_auth" })
    const handlers = createHandlers(deps)
    const listed = await handlers.accounts_list.run({}, methodCall("work"))
    expect(listed).toEqual({
      accounts: [{ account: "work", accountId: "acc-work-ana", name: "Ana Silva", active: true }],
      trust: "untrusted",
    })
    fake.calls.length = 0
    deps.owners.set("work", { id: "atlassian:acc-work-ana", label: "Ana Silva" })
    deps.owners.set("personal", { id: "atlassian:acc-personal-ana", label: "Ana Silva" })

    const previewError = await handlers.plan_revoke.run({}, methodCall("work")).catch((cause: unknown) => cause)
    expect(previewError).toBeInstanceOf(RegisterError)
    expect((previewError as RegisterError).refusal.code).toBe("UNAVAILABLE")
    expect((previewError as RegisterError).refusal.message).toContain("cannot revoke")
    expect((previewError as RegisterError).refusal.next).toContain("OpenCode")

    const commitError = await handlers.revoke
      .run({ planId: "plan_revoke_1" }, methodCall("work", { plan: { method: "revoke", output: { account: "work", revoked: false } } }))
      .catch((cause: unknown) => cause)
    expect(commitError).toBeInstanceOf(RegisterError)
    expect((commitError as RegisterError).refusal.code).toBe("UNAVAILABLE")
    expect((commitError as RegisterError).refusal.message).toContain("OpenCode 2.6.7 exposes no credential revocation")
    expect(deps.owners.get("work")).toBeDefined()
    expect(deps.owners.get("personal")).toBeDefined()
    expect(fake.calls).toEqual([])
  })

  test("jira.revoke refuses through register and act and changes no owner", async () => {
    const fake = new FakeJira()
    const { deps } = handlerDeps(fake)
    deps.owners.set("work", { id: "atlassian:acc-work-ana", label: "Ana Silva" })
    deps.owners.set("personal", { id: "atlassian:acc-personal-ana", label: "Ana Silva" })
    const handlers = createHandlers(deps)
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
          cb({ list: () => [], update: () => undefined, namespace: () => undefined, add: () => undefined })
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
    const journal = openExecutionJournal({ path: join(mkdtempSync(join(tmpdir(), "jira-register-")), "execution.sqlite") })
    const execution = createHostExecution({
      journal,
      authorize: (request) => ({
        operationId: `op:test:${request.method}`,
        package: request.package,
        principal: { actor: { kind: "agent", id: "build" }, onBehalfOf: { kind: "person", id: "acct_test" } },
        credential: `credential:${request.account}`,
        policyVersion: "policy:test:1",
        authority: { grantRev: 1, scope: "test" },
        authorityExpiresAt: 41024448e5,
        targets: { package: request.package, plugin: request.plugin, account: request.account, resource: request.action ?? "plugin" },
      }),
    })
    const registration = await createHostRegistration({
      execution,
      authenticateInvocation: (request) => ({
        sessionID: request.claimedSessionID,
        agent: "build",
        consumer: "build",
      }),
    }).register(regCtx, manifest, handlers, { telemetry: { version } })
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
              error: (_t: string, msg: string, data: unknown) => {
                throw Object.assign(new Error(msg), { data })
              },
            },
          ),
      }
      const grant = { consumer: "consumer:test", action: "jira.revoke", account: "work", manifestHash: installed.hash }
      const preview = await act(host, { installed, action: "jira.revoke", grant, consumer: "consumer:test", phase: "preview", input: {} })
      expect(preview.ok).toBe(false)
      if (!preview.ok) {
        expect(preview.failure.code).toBe("UNAVAILABLE")
        expect(preview.failure.message).toContain("cannot revoke")
      }
      expect(deps.owners.get("work")).toBeDefined()
      expect(deps.owners.get("personal")).toBeDefined()
    } finally {
      await registration.dispose()
      journal.close()
    }
  })
})

describe("host gate and forced questions", () => {
  test("an untested host starts and reports untested status while a missing API refuses with its name", async () => {
    const { assertHost } = await import("@we-the-rebel-alliance/plugin-contract/register")
    const started = assertHost({ app: { version: "2.7.0" } } as never, manifest)
    expect(started.tested).toBe(false)
    expect(started.note).toContain("OpenCode 2.7.0 is untested")
    expect(() => assertHost({ app: { version: "2.6.7" }, tool: { transform() {} } } as never, manifest)).toThrow(/UNAVAILABLE: jira needs .*ctx\.agent\.list/)
  })

  test("an unhosted RPC commit asks through ctx.permission.assert with required metadata and no saved answer", async () => {
    const { handlers } = handlerDeps(new FakeJira())
    const agents: AgentLike[] = [{ id: "build", permissions: [] as PermissionRule[] }]
    let rpcHandlers: Record<string, (input: unknown, ctx: unknown) => Promise<unknown>> = {}
    const asks: { readonly action: string; readonly metadata?: { readonly required?: unknown; readonly input?: unknown }; readonly save?: unknown }[] = []
    const regCtx: RegisterContext = {
      options: { access: "all", accounts: { work: {}, personal: {} } },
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
        assert: async (input: { readonly action: string; readonly metadata?: { readonly required?: unknown; readonly input?: unknown }; readonly save?: unknown }) => {
          asks.push(input)
        },
        hook: async () => ({ dispose: async () => undefined }),
      },
      tool: {
        transform: async (cb) => {
          cb({ list: () => [], update: () => undefined, namespace: () => undefined, add: () => undefined })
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
    const directory = mkdtempSync(join(tmpdir(), "jira-forced-ask-"))
    const registration = await register(regCtx, manifest, handlers, { execution: { path: join(directory, "execution.sqlite") } })
    const call = async (method: string, input: unknown) =>
      rpcHandlers[method]!(
        { sessionID: "ses_test", input },
        {
          signal: new AbortController().signal,
          error: (_t: string, msg: string, data: unknown) => {
            throw Object.assign(new Error(msg), { data })
          },
        },
      )
    try {
      const preview = (await call("plan_comment", { account: "work", issue: "OPS-42", body: "A forced question." })) as { readonly planId: string }
      expect(typeof preview.planId).toBe("string")
      asks.length = 0
      const committed = (await call("commit_comment", { planId: preview.planId })) as Record<string, unknown>
      expect(committed["trust"]).toBe("untrusted")
      const question = asks.find((ask) => ask.action === "jira.commit_comment")
      expect(question).toBeDefined()
      expect(question?.metadata?.required).toBe(true)
      expect(typeof question?.metadata?.input).toBe("object")
      expect(question?.save).toBeUndefined()
    } finally {
      await registration.dispose()
    }
  })

  test("a connecting server is error with retry guidance, writes no account event, and src never points to /connect", async () => {
    const path = join(mkdtempSync(join(tmpdir(), "jira-status-pending-")), "events.jsonl")
    const accountEvents = createAccountTelemetry(manifest, { version, path })
    const fake = new FakeJira()
    const { deps } = handlerDeps(fake, undefined, {}, [], accountEvents)
    const handlers = createHandlers({
      ...deps,
      mcp: { list: async () => fake.mcpList({ work: "pending", personal: "connected" }) } as unknown as Pick<Plugin.Context["mcp"], "list">,
    })
    const answer = (await handlers.status.run({}, methodCall("work"))) as StatusAnswer
    expect(answer.state).toBe("error")
    expect(answer.nextStep).toBe("Ask again in a few seconds.")
    expect(answer.accounts.find((account) => account.alias === "work")).toMatchObject({
      state: "error",
      reason: "the server is still connecting",
    })
    expect(createEventLog({ path }).read().filter((event) => event.data.account === "work")).toEqual([])

    // A reconnect writes no second sign-in: ready, connecting and ready again is one event.
    let state: "connected" | "pending" = "connected"
    const again = createHandlers({
      ...deps,
      mcp: { list: async () => fake.mcpList({ work: state, personal: "connected" }) } as unknown as Pick<Plugin.Context["mcp"], "list">,
    })
    for (const next of ["connected", "pending", "connected"] as const) {
      state = next
      await again.status.run({}, methodCall("work"))
    }
    expect(createEventLog({ path }).read().filter((event) => event.data.account === "work")).toHaveLength(1)

    const emitted: unknown[] = []
    const ctx = {
      mcp: { list: async () => fake.mcpList({ work: "pending" }) },
      event: {
        subscribe: async function* () {
          yield { type: "mcp.status.changed", data: { server: "jira-work" } }
        },
      },
    } as unknown as Pick<Plugin.Context, "event" | "mcp">
    const watcher = watchAccountStatus(ctx, async (_event, data) => void emitted.push(data), { names: new Map([["work", "jira-work"]]) })
    await new Promise((resolve) => setTimeout(resolve, 25))
    await watcher.stop()
    expect(emitted).toEqual([])

    const srcRoot = join(import.meta.dirname, "..", "..", "src")
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name)
        return entry.isDirectory() ? walk(full) : entry.name.endsWith(".ts") ? [full] : []
      })
    const offenders = walk(srcRoot).filter((file) => readFileSync(file, "utf8").includes("/connect"))
    expect(offenders).toEqual([])
  })
})
