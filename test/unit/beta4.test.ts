import type { Plugin } from "@opencode/plugin"
import {
  ACCOUNTS_ADD_SCHEMA,
  ACCOUNTS_REMOVE_SCHEMA,
  createQuietSurface,
  DYNAMIC_ACCOUNTS_STORAGE_KEY,
  hasConnectedAccount,
  OAUTH_CLIENT_OPTIONS_SCHEMA,
  type AccountStorage,
} from "@we-the-rebel-alliance/plugin-contract/accounts"
import { RegisterError } from "@we-the-rebel-alliance/plugin-contract/register"
import { describe, expect, test, vi } from "vitest"
import {
  createDynamicAccountsController,
  createJiraDynamicAccounts,
  registerJiraAccounts,
  resolveOAuthOptions,
  siteOfProfile,
  type JiraAccountsContext,
} from "../../src/accounts.ts"
import { createHandlers } from "../../src/handlers/index.ts"
import { manifest } from "../../src/manifest.ts"
import { OwnerCache } from "../../src/owners.ts"
import { ENDPOINT, OAUTH_SCOPE, serverConfig, type ServerEntry } from "../../src/provider/atlassian.ts"
import { CLOUD_ID_UUID } from "../../src/provider/sites.ts"
import { watchAccountStatus } from "../../src/watch.ts"
import { handlerDeps, methodCall, TEST_OPTIONS } from "../support/deps.ts"
import { FakeJira } from "../support/fake-jira.ts"

function memoryStorage(): AccountStorage & { readonly data: Map<string, unknown> } {
  const data = new Map<string, unknown>()
  return {
    data,
    get: async (key) => data.get(key),
    set: async (key, value) => {
      data.set(key, value)
    },
  }
}

function fakeAccountsCtx(storage = memoryStorage()) {
  const registered = new Map<string, unknown>()
  const sets: { name: string; config: unknown }[] = []
  const removals: string[] = []
  let reloads = 0
  let transforms = 0
  const ctx: JiraAccountsContext & { readonly mcp: JiraAccountsContext["mcp"] & Pick<Plugin.Context["mcp"], "list"> } = {
    storage,
    integration: {
      transform: async () => ({ dispose: async () => undefined }),
    },
    mcp: {
      list: async () => ({ data: [] }) as unknown as Awaited<ReturnType<Plugin.Context["mcp"]["list"]>>,
      transform: async (callback: (editor: unknown) => void) => {
        transforms += 1
        callback({
          get: (name: string) => registered.get(name),
          set: (name: string, config: unknown) => {
            registered.set(name, config)
            sets.push({ name, config })
          },
          remove: (name: string) => {
            registered.delete(name)
            removals.push(name)
          },
        })
        return { dispose: async () => undefined }
      },
      reload: async () => {
        reloads += 1
      },
    },
  }
  return {
    ctx,
    storage,
    registered,
    sets,
    removals,
    get reloads() {
      return reloads
    },
    get transforms() {
      return transforms
    },
  }
}

describe("options.oauth validation and MCP server config", () => {
  test("manifest options.properties.oauth carries OAUTH_CLIENT_OPTIONS_SCHEMA", () => {
    const props = (manifest.options as { properties?: Record<string, unknown> }).properties ?? {}
    expect(props["oauth"]).toMatchObject(OAUTH_CLIENT_OPTIONS_SCHEMA)
  })

  test("omits client_id, client_secret and callback_port, keeps pinned scopes, and ignores options.oauth.clientId for DCR", () => {
    expect(resolveOAuthOptions({})).toBeUndefined()
    expect(serverConfig()).toEqual({ type: "remote", url: ENDPOINT, oauth: { scope: OAUTH_SCOPE } })

    const dynamic = resolveOAuthOptions({ oauth: { redirectUri: "https://app.example/connected" } })
    expect(dynamic).toEqual({ redirect_uri: "https://app.example/connected" })
    expect("client_secret" in (dynamic ?? {})).toBe(false)
    expect("client_id" in (dynamic ?? {})).toBe(false)

    const withClientId = resolveOAuthOptions({
      oauth: {
        clientId: "https://app.example/oauth/client.json",
        redirectUri: "https://app.example/connected",
      },
    })
    expect(withClientId).toEqual({
      redirect_uri: "https://app.example/connected",
    })
    const cfg = serverConfig(withClientId)
    expect(cfg).toEqual({
      type: "remote",
      url: ENDPOINT,
      oauth: {
        scope: OAUTH_SCOPE,
        redirect_uri: "https://app.example/connected",
      },
    })
    expect("client_id" in cfg.oauth).toBe(false)
    expect("client_secret" in cfg.oauth).toBe(false)
    expect("callback_port" in cfg.oauth).toBe(false)
  })

  test("rejects secret fields, fixed ports and non-HTTPS redirectUri", () => {
    const camelSecret = ["client", "Secret"].join("")
    const snakeSecret = ["client", "secret"].join("_")
    expect(() => resolveOAuthOptions({ oauth: { redirectUri: "https://app.example.test/connected", [camelSecret]: "rejected" } })).toThrow(/OPTIONS_INVALID/)
    expect(() => resolveOAuthOptions({ oauth: { redirectUri: "https://app.example.test/connected", [snakeSecret]: "" } })).toThrow(/OPTIONS_INVALID/)
    expect(() => resolveOAuthOptions({ oauth: { redirectUri: "https://app.example.test/connected", callbackPort: 8787 } })).toThrow(/OPTIONS_INVALID/)
    expect(() => resolveOAuthOptions({ oauth: { redirectUri: "https://app.example.test:8443/connected" } })).toThrow(/OPTIONS_INVALID/)
    expect(() => resolveOAuthOptions({ oauth: { redirectUri: "http://app.example.test/connected" } })).toThrow(/OPTIONS_INVALID/)
  })

  test("registerJiraAccounts forwards redirect_uri only and omits client_id even when both are provided", async () => {
    const { ctx, sets } = fakeAccountsCtx()
    await registerJiraAccounts(ctx as unknown as Pick<Plugin.Context, "integration" | "mcp">, {
      manifest,
      options: {
        access: "all",
        accounts: { work: {} },
        oauth: {
          redirectUri: "https://app.example/connected",
          clientId: "https://app.example/oauth/client.json",
        },
      },
      servers: new Map<string, ServerEntry>([["jira-work", { kind: "plugin" }]]),
    })
    expect(sets).toEqual([
      {
        name: "jira-work",
        config: {
          type: "remote",
          url: ENDPOINT,
          oauth: {
            scope: OAUTH_SCOPE,
            redirect_uri: "https://app.example/connected",
          },
        },
      },
    ])
  })
})

describe("quiet skills gating", () => {
  test("stays unregistered until connected, unregisters on disconnect, and disposes cleanly", async () => {
    let registers = 0
    let disposes = 0
    const surface = await createQuietSurface({
      connected: hasConnectedAccount([{ state: "needs_sign_in" }]),
      register: async () => {
        registers += 1
        return () => {
          disposes += 1
        }
      },
    })
    expect(surface.active).toBe(false)
    expect(registers).toBe(0)

    await surface.setConnected(hasConnectedAccount([{ state: "ready" }]))
    expect(surface.active).toBe(true)
    expect(registers).toBe(1)
    expect(disposes).toBe(0)

    await surface.setConnected(hasConnectedAccount([{ state: "needs_sign_in" }]))
    expect(surface.active).toBe(false)
    expect(registers).toBe(1)
    expect(disposes).toBe(1)

    await surface.setConnected(hasConnectedAccount([{ state: "ready" }]))
    expect(surface.active).toBe(true)
    expect(registers).toBe(2)

    await surface.dispose()
    expect(surface.active).toBe(false)
    expect(disposes).toBe(2)
  })
})

describe("dynamic multi-account lifecycle on primary jira RPC handlers", () => {
  test("accounts_add and accounts_remove are declared admin methods with accounts: none and strict schemas", () => {
    expect(manifest.methods.accounts_add).toEqual({
      class: "admin",
      accounts: "none",
      operations: ["accounts.add"],
      effect: "ask",
    })
    expect(manifest.methods.accounts_remove).toEqual({
      class: "admin",
      accounts: "none",
      operations: ["accounts.remove"],
      effect: "ask",
    })
    expect(ACCOUNTS_ADD_SCHEMA["additionalProperties"]).toBe(false)
    expect(ACCOUNTS_REMOVE_SCHEMA["additionalProperties"]).toBe(false)
  })

  test("adds and removes dynamic accounts without restart, preserves sibling static accounts, and clears OwnerCache on remove", async () => {
    const { ctx, removals, storage } = fakeAccountsCtx()
    const servers = new Map<string, ServerEntry>([["jira-work", { kind: "plugin" }]])
    const owners = new OwnerCache({ persist: false })
    const removedAliases: string[] = []
    const dynamic = createJiraDynamicAccounts(ctx, {
      manifest,
      options: {
        access: "all",
        accounts: { work: { site: "11111111-1111-4111-8111-111111111101" } },
        oauth: { redirectUri: "https://app.example/connected" },
      },
      servers,
    })
    await dynamic.sync()
    expect(dynamic.aliases()).toEqual(["work"])
    expect(siteOfProfile(dynamic.profiles(), "work")).toBe("11111111-1111-4111-8111-111111111101")

    const { deps } = handlerDeps(new FakeJira())
    const handlers = createHandlers({
      ...deps,
      get profiles() {
        return dynamic.profiles()
      },
      get aliases() {
        return dynamic.aliases()
      },
      get names() {
        return dynamic.names()
      },
      owners,
      servers,
      dynamicAccounts: {
        add: (input) => dynamic.manager.add(input),
        remove: async (input) => {
          const result = await dynamic.manager.remove(input)
          if (result.ok) {
            owners.delete(result.value.alias)
            removedAliases.push(result.value.alias)
          }
          return result
        },
      },
    })

    const added = (await handlers.accounts_add.run(
      { profile: {}, label: "Second Jira", ownerId: "atlassian:acc-dyn-2" },
      methodCall("work"),
    )) as { alias: string; name: string; addedAt: string; label?: string; ownerId?: string; problems: string[] }
    expect(added.alias).toMatch(/^a[0-9a-f]{12}$/)
    expect(added.name).toBe(`jira-${added.alias}`)
    expect(dynamic.aliases()).toEqual(["work", added.alias])
    expect(dynamic.names().get(added.alias)).toBe(`jira-${added.alias}`)
    expect(siteOfProfile(dynamic.profiles(), added.alias)).toBeUndefined()
    expect(Array.isArray(storage.data.get(DYNAMIC_ACCOUNTS_STORAGE_KEY))).toBe(true)

    owners.set("work", { id: "atlassian:acc-work-1", label: "Work Owner" })
    owners.set(added.alias, { id: "atlassian:acc-dyn-2", label: "Second Owner" })

    const staticRefusal = await handlers.accounts_remove.run({ alias: "work" }, methodCall("work")).catch((cause: unknown) => cause)
    expect(staticRefusal).toBeInstanceOf(RegisterError)
    expect((staticRefusal as RegisterError).refusal.code).toBe("INPUT_INVALID")

    const unknownRefusal = await handlers.accounts_remove.run({ alias: "missing" }, methodCall("work")).catch((cause: unknown) => cause)
    expect(unknownRefusal).toBeInstanceOf(RegisterError)
    expect((unknownRefusal as RegisterError).refusal.code).toBe("ACCOUNT_UNKNOWN")

    const removed = (await handlers.accounts_remove.run({ alias: added.alias }, methodCall("work"))) as {
      alias: string
      name: string
      removed: true
      problems: string[]
    }
    expect(removed).toEqual({
      alias: added.alias,
      name: `jira-${added.alias}`,
      removed: true,
      problems: [],
    })
    expect(removedAliases).toEqual([added.alias])
    expect(removals).toEqual([`jira-${added.alias}`])
    expect(dynamic.aliases()).toEqual(["work"])
    expect(owners.get("work")).toEqual({ id: "atlassian:acc-work-1", label: "Work Owner" })
    expect(owners.get(added.alias)).toBeUndefined()
  })

  test("duplicate accounts_add for static or dynamic aliases keeps server kind plugin and registers no extra mcp.transform", async () => {
    const fake = fakeAccountsCtx()
    const servers = new Map<string, ServerEntry>([["jira-work", { kind: "plugin" }]])
    const dynamic = createJiraDynamicAccounts(fake.ctx, {
      manifest,
      options: {
        access: "all",
        accounts: { work: { site: "11111111-1111-4111-8111-111111111101" } },
        oauth: { redirectUri: "https://app.example/connected" },
      },
      servers,
    })
    await dynamic.sync()
    const controller = createDynamicAccountsController(fake.ctx as unknown as Pick<Plugin.Context, "mcp">, {
      plugin: manifest.plugin.name,
      dynamic,
      servers,
    })

    const { deps } = handlerDeps(new FakeJira())
    const handlers = createHandlers({
      ...deps,
      get profiles() {
        return dynamic.profiles()
      },
      get aliases() {
        return dynamic.aliases()
      },
      get names() {
        return dynamic.names()
      },
      servers,
      dynamicAccounts: controller,
    })

    // Duplicate static alias: raw controller returns ACCOUNT_DUPLICATE, handler refuses INPUT_INVALID,
    // servers stays { kind: "plugin" }, and no mcp.transform callback is registered.
    const transformsBeforeStatic = fake.transforms
    const dupStaticRaw = await controller.add({ alias: "work" })
    expect(dupStaticRaw.ok).toBe(false)
    if (!dupStaticRaw.ok) expect(dupStaticRaw.code).toBe("ACCOUNT_DUPLICATE")
    const dupStatic = await handlers.accounts_add.run({ alias: "work" }, methodCall("work")).catch((cause: unknown) => cause)
    expect(dupStatic).toBeInstanceOf(RegisterError)
    expect((dupStatic as RegisterError).refusal.code).toBe("INPUT_INVALID")
    expect(servers.get("jira-work")).toEqual({ kind: "plugin" })
    expect(fake.transforms).toBe(transformsBeforeStatic)

    // Add a new explicit dynamic alias and verify duplicate detection preserves it as plugin-owned.
    const added = await controller.add({ alias: "dynone", profile: {} })
    expect(added.ok).toBe(true)
    expect(servers.get("jira-dynone")).toEqual({ kind: "plugin" })

    const transformsBeforeDynamic = fake.transforms
    const dupDynRaw = await controller.add({ alias: "dynone" })
    expect(dupDynRaw.ok).toBe(false)
    if (!dupDynRaw.ok) expect(dupDynRaw.code).toBe("ACCOUNT_DUPLICATE")
    const dupDyn = await handlers.accounts_add.run({ alias: "dynone" }, methodCall("work")).catch((cause: unknown) => cause)
    expect(dupDyn).toBeInstanceOf(RegisterError)
    expect((dupDyn as RegisterError).refusal.code).toBe("INPUT_INVALID")
    expect(servers.get("jira-dynone")).toEqual({ kind: "plugin" })
    expect(fake.transforms).toBe(transformsBeforeDynamic)

    // Calling accounts_add with the reserved default alias also registers no mcp.transform callback.
    const defaultResult = await controller.add({ alias: "default" })
    expect(defaultResult.ok).toBe(false)
    expect(fake.transforms).toBe(transformsBeforeDynamic)
  })

  test("manifest static profile keeps UUID-only site while dynamicProfile is empty and closed", () => {
    const accountsOption = ((manifest.options as { properties?: Record<string, unknown> }).properties?.["accounts"] ?? {}) as {
      additionalProperties?: { properties?: Record<string, unknown>; additionalProperties?: boolean }
    }
    const siteSchema = accountsOption.additionalProperties?.properties?.["site"]
    expect(siteSchema).toMatchObject({
      type: "string",
      minLength: 36,
      maxLength: 36,
      pattern: CLOUD_ID_UUID.source,
    })
    expect(accountsOption.additionalProperties?.additionalProperties).toBe(false)
    expect(manifest.accounts?.profile).toEqual({ $ref: "#/options/properties/accounts/additionalProperties" })
    expect(manifest.accounts?.dynamicProfile).toEqual({
      type: "object",
      properties: {},
      additionalProperties: false,
    })
  })

  test("accounts_add refuses site and any other profile field, and accepts omitted or empty profiles", async () => {
    const fake = fakeAccountsCtx()
    const servers = new Map<string, ServerEntry>([["jira-work", { kind: "plugin" }]])
    const dynamic = createJiraDynamicAccounts(fake.ctx, {
      manifest,
      options: {
        access: "all",
        accounts: { work: { site: "11111111-1111-4111-8111-111111111101" } },
      },
      servers,
    })
    await dynamic.sync()
    const controller = createDynamicAccountsController(fake.ctx as unknown as Pick<Plugin.Context, "mcp">, {
      plugin: manifest.plugin.name,
      dynamic,
      servers,
    })
    const { deps } = handlerDeps(new FakeJira())
    const handlers = createHandlers({
      ...deps,
      get profiles() {
        return dynamic.profiles()
      },
      get aliases() {
        return dynamic.aliases()
      },
      get names() {
        return dynamic.names()
      },
      servers,
      dynamicAccounts: controller,
    })

    const disallowedProfiles: readonly Readonly<Record<string, unknown>>[] = [
      { site: "2f1c9a3e-4b2d-4c1a-9f7e-8d6b5a4c3e21" },
      { site: "2F1C9A3E-4B2D-4C1A-9F7E-8D6B5A4C3E21" },
      { site: "http://127.0.0.1:41234/jira-site" },
      { site: "https://example.atlassian.net" },
      { site: "foo/bar" },
      { site: "localhost:8080" },
      { site: "cloud-work-1" },
      { site: "" },
      { site: 123 },
      { site: null },
      { site: undefined },
      { access: "all" },
      { endpoint: "http://127.0.0.1:41234" },
    ]

    const transformsBefore = fake.transforms
    for (const profile of disallowedProfiles) {
      const fromController = await controller.add({ alias: "badprof", profile })
      expect(fromController.ok, `controller accepted ${JSON.stringify(profile)}`).toBe(false)
      if (!fromController.ok) expect(fromController.code).toBe("ACCOUNT_INVALID")

      const fromManager = await dynamic.manager.add({ alias: "badprof", profile })
      expect(fromManager.ok, `manager accepted ${JSON.stringify(profile)}`).toBe(false)
      if (!fromManager.ok) expect(fromManager.code).toBe("ACCOUNT_INVALID")

      const fromHandler = await handlers.accounts_add
        .run({ alias: "badprof", profile }, methodCall("work"))
        .catch((cause: unknown) => cause)
      expect(fromHandler, `handler accepted ${JSON.stringify(profile)}`).toBeInstanceOf(RegisterError)
      expect((fromHandler as RegisterError).refusal.code).toBe("INPUT_INVALID")
    }
    expect(fake.transforms).toBe(transformsBefore)
    expect(fake.storage.data.get(DYNAMIC_ACCOUNTS_STORAGE_KEY)).toBeUndefined()

    // Handler enforces the rule directly even if a stubbed controller is injected.
    const spyAdd = vi.fn(async () => {
      throw new Error("controller must not be called")
    })
    const directHandlers = createHandlers({
      ...deps,
      dynamicAccounts: {
        add: spyAdd,
        remove: async () => ({ ok: false as const, code: "UNSUPPORTED" as const, what: "unused", next: "unused" }),
      },
    })
    const directRefusal = await directHandlers.accounts_add
      .run({ alias: "badsite", profile: { site: "2f1c9a3e-4b2d-4c1a-9f7e-8d6b5a4c3e21" } }, methodCall("work"))
      .catch((cause: unknown) => cause)
    expect(directRefusal).toBeInstanceOf(RegisterError)
    expect((directRefusal as RegisterError).refusal.code).toBe("INPUT_INVALID")
    expect(spyAdd).not.toHaveBeenCalled()

    // Empty and omitted profiles are accepted.
    const emptyProfile = (await handlers.accounts_add.run({ alias: "emptyprof", profile: {} }, methodCall("work"))) as { alias: string }
    expect(emptyProfile.alias).toBe("emptyprof")

    const omittedProfile = (await handlers.accounts_add.run({ alias: "omitted" }, methodCall("work"))) as { alias: string }
    expect(omittedProfile.alias).toBe("omitted")
  })

  test("stored dynamic account with a site field is reported, not loaded and not deleted", async () => {
    const stored = [
      {
        alias: "storedurl",
        profile: { site: "http://127.0.0.1:41234/jira-site" },
        addedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        alias: "storeduuid",
        profile: { site: "2f1c9a3e-4b2d-4c1a-9f7e-8d6b5a4c3e21" },
        addedAt: "2026-12-01T00:00:00.000Z",
      },
    ]
    const storage = memoryStorage()
    storage.data.set(DYNAMIC_ACCOUNTS_STORAGE_KEY, structuredClone(stored))

    const fake = fakeAccountsCtx(storage)
    const servers = new Map<string, ServerEntry>([["jira-work", { kind: "plugin" }]])
    const dynamic = createJiraDynamicAccounts(fake.ctx, {
      manifest,
      options: {
        access: "all",
        accounts: { work: { site: "11111111-1111-4111-8111-111111111101" } },
      },
      servers,
    })

    const listed = await dynamic.manager.list()
    expect(listed).toEqual([{ alias: "work", name: "jira-work", source: "static" }])

    const synced = await dynamic.sync()
    expect(synced.problems.length).toBeGreaterThanOrEqual(2)
    expect(synced.problems.join("; ")).toContain("profile.site")
    expect(dynamic.aliases()).toEqual(["work"])
    // Initial sync registers the static account while leaving the invalid dynamic entries unregistered and intact.
    expect(fake.sets.map((entry) => entry.name)).toEqual(["jira-work"])
    expect(storage.data.get(DYNAMIC_ACCOUNTS_STORAGE_KEY)).toEqual(stored)

    const { deps } = handlerDeps(new FakeJira())
    const handlers = createHandlers({
      ...deps,
      get profiles() {
        return dynamic.profiles()
      },
      get aliases() {
        return dynamic.aliases()
      },
      get names() {
        return dynamic.names()
      },
      servers,
      problems: () => synced.problems,
      dynamicAccounts: createDynamicAccountsController(fake.ctx as unknown as Pick<Plugin.Context, "mcp">, {
        plugin: manifest.plugin.name,
        dynamic,
        servers,
      }),
    })

    const status = (await handlers.status.run({}, methodCall("work"))) as { state: string; nextStep: string | null }
    expect(status.state).toBe("error")
    expect(status.nextStep).toContain("profile.site")

    const addWhileBad = await handlers.accounts_add
      .run({ alias: "newgood", profile: {} }, methodCall("work"))
      .catch((cause: unknown) => cause)
    expect(addWhileBad).toBeInstanceOf(RegisterError)
    expect((addWhileBad as RegisterError).refusal.code).toBe("INPUT_INVALID")
    expect(storage.data.get(DYNAMIC_ACCOUNTS_STORAGE_KEY)).toEqual(stored)
  })
})

describe("OwnerCache clearing and owner-swap cursor protection", () => {
  test("watchAccountStatus clears OwnerCache when an alias leaves ready and triggers onChange", async () => {
    const owners = new OwnerCache({ persist: false })
    owners.set("work", { id: "atlassian:acc-work-ana", label: "Ana Silva" })
    const states: string[] = []
    let currentStatus: "connected" | "needs_auth" = "connected"
    let releaseSecond!: () => void
    const second = new Promise<void>((resolve) => {
      releaseSecond = resolve
    })
    const subscribe = ({ signal }: { signal: AbortSignal }) =>
      (async function* () {
        yield { type: "mcp.status.changed", data: { server: "jira-work" } }
        await second
        currentStatus = "needs_auth"
        yield { type: "mcp.status.changed", data: { server: "jira-work" } }
        await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }))
      })()
    const ctx = {
      event: { subscribe },
      mcp: {
        list: async () => ({
          data: [{ name: "jira-work", status: { status: currentStatus } }],
        }),
      },
    } as unknown as Pick<Plugin.Context, "event" | "mcp">
    const emitted: { account: string; state: string }[] = []
    const watcher = watchAccountStatus(ctx, async (_event, data) => void emitted.push(data), {
      getNames: () => new Map([["work", "jira-work"]]),
      owners,
      onChange: (_alias, state) => {
        states.push(state)
      },
    })
    await vi.waitFor(() => expect(emitted).toHaveLength(1))
    expect(owners.get("work")).toEqual({ id: "atlassian:acc-work-ana", label: "Ana Silva" })
    releaseSecond()
    await vi.waitFor(() => expect(emitted).toHaveLength(2))
    await watcher.stop()
    expect(emitted).toEqual([
      { account: "work", state: "ready" },
      { account: "work", state: "needs_sign_in" },
    ])
    expect(states).toEqual(["ready", "needs_sign_in"])
    expect(owners.get("work")).toBeUndefined()
  })

  test("refuses both cross-account cursors and cursors after an owner swap under the same alias", async () => {
    const fake = new FakeJira()
    const { deps } = handlerDeps(fake, TEST_OPTIONS)
    const handlers = createHandlers(deps)
    const page = (await handlers.events_list.run({ source: "jira" }, methodCall("work"))) as { cursor: string }

    const crossAccount = await handlers.events_list.run({ source: "jira", cursor: page.cursor }, methodCall("personal")).catch((cause: unknown) => cause)
    expect(crossAccount).toBeInstanceOf(RegisterError)
    expect((crossAccount as RegisterError).refusal.code).toBe("CURSOR_INVALID")

    const swappedHandlers = createHandlers({
      ...deps,
      provider: {
        ...deps.provider,
        call: async (alias, tool, input, context) => {
          if (tool === "atlassianUserInfo") {
            return { account_id: "acc-third-party", name: "Third Account" }
          }
          return deps.provider.call(alias, tool, input, context)
        },
      },
    })
    const swapped = await swappedHandlers.events_list.run({ source: "jira", cursor: page.cursor }, methodCall("work")).catch((cause: unknown) => cause)
    expect(swapped).toBeInstanceOf(RegisterError)
    expect((swapped as RegisterError).refusal.code).toBe("CURSOR_INVALID")
  })
})
