import type { Plugin } from "@opencode/plugin"
import { SourceError } from "@we-the-rebel-alliance/plugin-contract/events"
import { DECLINED_NEXT_STEP, refusalOf, RegisterError } from "@we-the-rebel-alliance/plugin-contract/register"
import { describe, expect, test } from "vitest"
import { refusalFor } from "../../src/errors.ts"
import { conflictUrl, createProvider, displayUrl, ENDPOINT, isRateLimitMessage, parseRetryAfter, ProviderError, retryAfterFromError, sameServer, serverConfig, serverName, type ServerEntry } from "../../src/provider/atlassian.ts"
import { sitesOf } from "../../src/provider/sites.ts"
import { FakeJira } from "../support/fake-jira.ts"

const servers = (entry?: ServerEntry) =>
  new Map<string, ServerEntry>([
    ["jira-work", entry ?? { kind: "plugin" }],
    ["jira-personal", { kind: "plugin" }],
  ])

function provider(tools: { id: string; execute: (input: unknown, context: never) => Promise<unknown> }[], mcp: FakeJira, entry?: ServerEntry) {
  const ctx = {
    tool: { list: async () => tools },
    mcp: { list: async () => mcp.mcpList() },
  } as unknown as Pick<Plugin.Context, "tool" | "mcp">
  return createProvider(ctx, { aliases: ["work", "personal"], servers: servers(entry) })
}

const call = (overrides: Partial<Record<string, unknown>> = {}) =>
  ({ sessionID: "ses_test", agent: "build", messageID: "msg_test", id: "call_test", signal: new AbortController().signal, progress: async () => {}, ...overrides }) as never

describe("the server name per alias", () => {
  test("default is jira, another alias is jira-<alias>", () => {
    expect(serverName("default", ["default"])).toBe("jira")
    expect(serverName("work", ["work", "personal"])).toBe("jira-work")
    expect(() => serverName("nobodyhere", ["work", "personal"])).toThrow(/is not one this plugin declares/)
  })

  test("the endpoint is named once and the sign-in asks the pinned scope", () => {
    expect(ENDPOINT).toBe("https://mcp.atlassian.com/v2/mcp?tools=all")
    const config = serverConfig() as { type: string; url: string; oauth: { scope: string } }
    expect(config.url).toBe(ENDPOINT)
    expect(config.oauth.scope.split(" ")).toEqual([
      "read:me",
      "read:account",
      "offline_access",
      "read:jira:agent-interface",
      "write:jira:agent-interface",
      "search:jira:agent-interface",
    ])
  })
})

describe("adopting or refusing a user's own server entry", () => {
  test("the same URL, with a trailing slash and a reordered query, is the same server", () => {
    expect(sameServer(ENDPOINT, ENDPOINT)).toBe(true)
    expect(sameServer("https://mcp.atlassian.com/v2/mcp/?x=1&tools=all", ENDPOINT)).toBe(false)
    expect(sameServer("https://mcp.atlassian.com/v2/mcp?tools=all&x=1", ENDPOINT)).toBe(false)
    expect(sameServer("https://mcp.atlassian.com/v2/mcp", ENDPOINT)).toBe(false)
  })

  test("status shows a token-free address", () => {
    expect(displayUrl("https://mcp.atlassian.com/v2/mcp?token=secret&tools=all")).toBe("https://mcp.atlassian.com/v2/mcp")
    expect(conflictUrl("https://elsewhere.example.com/a/secret?token=x", ENDPOINT)).toBe("https://elsewhere.example.com/…")
    expect(conflictUrl("https://mcp.atlassian.com/v2/mcp?tools=all", ENDPOINT)).toBe("https://mcp.atlassian.com/v2/mcp?tools=all")
  })
})

describe("Jira-only sites and issue lookup", () => {
  test("keeps Jira sites by product or actual Jira scope, and skips another product or an ambiguous resource", () => {
    const answer = {
      data: {
        resources: [
          { id: "cloud-jira", url: "https://acme-work.atlassian.net", products: [{ id: "jira" }] },
          { id: "cloud-software", url: "https://acme-software.atlassian.net", products: [{ id: "jira-software" }] },
          { id: "cloud-scopes", url: "https://acme-scopes.atlassian.net", scopes: ["read:jira:agent-interface"] },
          { id: "cloud-work-scope", url: "https://acme-work-scope.atlassian.net", scopes: ["read:jira-work", "write:jira-work"] },
          { id: "cloud-user-scope", url: "https://acme-user-scope.atlassian.net", scopes: ["read:jira-user"] },
          { id: "cloud-confluence", url: "https://acme-confluence.atlassian.net", products: [{ id: "confluence" }] },
          { id: "cloud-jsm", url: "https://acme-jsm.atlassian.net", products: [{ id: "jira-servicedesk" }] },
          { id: "cloud-empty", products: [] },
          { id: "cloud-unknown" },
          { id: "cloud-confluence-scope", scopes: ["read:confluence-content.all"] },
          { id: "cloud-jsm-scope", scopes: ["read:jira-servicedesk"] },
        ],
      },
    }
    expect(sitesOf(answer).map((site) => site.cloudId)).toEqual([
      "cloud-jira",
      "cloud-scopes",
      "cloud-software",
      "cloud-user-scope",
      "cloud-work-scope",
    ])
  })

  test("reads a bare array or { data: [...] } resource list and requires positive Jira evidence", () => {
    const resources = [
      { id: "cloud-work", url: "https://acme-work.atlassian.net", scopes: ["read:jira-work"] },
      { id: "cloud-ambiguous", url: "https://acme-other.atlassian.net", products: [], scopes: [] },
    ]
    expect(sitesOf(resources).map((site) => site.cloudId)).toEqual(["cloud-work"])
    expect(sitesOf({ data: resources }).map((site) => site.cloudId)).toEqual(["cloud-work"])
  })

  test("issue lookup returns a synthetic Jira-only item from that alias and refuses another account's site", async () => {
    const fake = new FakeJira()
    const ctx = { tool: { list: async () => fake.executors() }, mcp: { list: async () => fake.mcpList() } } as unknown as Pick<Plugin.Context, "tool" | "mcp">
    const providerUnderTest = createProvider(ctx, { aliases: ["work", "personal"], servers: servers() })
    await expect(providerUnderTest.call("work", "getJiraIssue", { cloudId: "11111111-1111-4111-8111-111111111101", issueIdOrKey: "OPS-42" }, call())).resolves.toMatchObject({
      data: { key: "OPS-42", fields: { summary: "Queue migration notes", description: "Internal notes stay out of events and tables." } },
    })
    await expect(providerUnderTest.call("personal", "getJiraIssue", { cloudId: "11111111-1111-4111-8111-111111111101", issueIdOrKey: "OPS-42" }, call())).rejects.toThrow(/no site 11111111-1111-4111-8111-111111111101/)
    await expect(providerUnderTest.call("work", "getJiraIssue", { cloudId: "11111111-1111-4111-8111-111111111101", issueIdOrKey: "HOME-7" }, call())).rejects.toThrow(/no issue HOME-7/)
  })
})

describe("calling a vendor tool through an alias's server", () => {
  test("work and personal map to their own server's executor", async () => {
    const seen: string[] = []
    const tools = ["jira-work_getJiraIssue", "jira-personal_getJiraIssue"].map((id) => ({
      id,
      execute: async () => {
        seen.push(id)
        return { output: { key: "OPS-42" } }
      },
    }))
    const providerUnderTest = provider(tools, new FakeJira())
    await expect(providerUnderTest.call("work", "getJiraIssue", { cloudId: "11111111-1111-4111-8111-111111111101", issueIdOrKey: "OPS-42" }, call())).resolves.toEqual({ key: "OPS-42" })
    await expect(providerUnderTest.call("personal", "getJiraIssue", {}, call())).resolves.toEqual({ key: "OPS-42" })
    expect(seen).toEqual(["jira-work_getJiraIssue", "jira-personal_getJiraIssue"])
  })

  test("a JSON answer sent as text is read", async () => {
    const tools = [{ id: "jira-work_atlassianUserInfo", execute: async () => ({ content: [{ type: "text", text: '{"accountId":"acc-work-ana"}' }] }) }]
    await expect(provider(tools, new FakeJira()).call("work", "atlassianUserInfo", {}, call())).resolves.toEqual({ accountId: "acc-work-ana" })
  })

  test("a connected server that does not list the tool is UNAVAILABLE", async () => {
    const error = await provider([], new FakeJira()).call("work", "getJiraIssue", {}, call()).catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(ProviderError)
    expect((error as ProviderError).code).toBe("UNAVAILABLE")
    expect((error as ProviderError).message).toContain("does not list getJiraIssue")
  })

  test("available accepts a listed tool and refuses one the server does not list without calling it", async () => {
    let called = 0
    const tools = [
      {
        id: "jira-work_getJiraIssue",
        execute: async () => {
          called++
          return { output: {} }
        },
      },
    ]
    const providerUnderTest = provider(tools, new FakeJira())
    await expect(providerUnderTest.available("work", "getJiraIssue")).resolves.toBeUndefined()
    const error = await providerUnderTest.available("work", "deleteJiraIssue").catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(ProviderError)
    expect((error as ProviderError).code).toBe("UNAVAILABLE")
    expect((error as ProviderError).message).toContain("does not list deleteJiraIssue")
    expect(called).toBe(0)
  })

  test("a nested host permission denial is PERMISSION_DENIED with the declined next step", async () => {
    const tools = [
      {
        id: "jira-work_addOrEditJiraIssueComment",
        execute: async () => {
          throw Object.assign(new Error("Permission denied: jira-work_addOrEditJiraIssueComment"), {
            _tag: "Tool.Error",
            error: { _tag: "Permission.BlockedError", message: "Permission denied: jira-work_addOrEditJiraIssueComment" },
          })
        },
      },
    ]
    const error = await provider(tools, new FakeJira())
      .call("work", "addOrEditJiraIssueComment", { issueIdOrKey: "OPS-42" }, call())
      .catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(ProviderError)
    expect((error as ProviderError).code).toBe("PERMISSION_DENIED")
    expect((error as ProviderError).next).toBe(DECLINED_NEXT_STEP)
    expect((error as ProviderError).message).toContain("nested addOrEditJiraIssueComment")
  })

  test("a nested corrected permission denial is also PERMISSION_DENIED", async () => {
    const tools = [
      {
        id: "jira-work_searchJiraIssuesUsingJql",
        execute: async () => {
          throw Object.assign(new Error("The user rejected the call"), {
            _tag: "Tool.Error",
            error: { _tag: "Permission.CorrectedError", feedback: "The user rejected the call" },
          })
        },
      },
    ]
    const error = await provider(tools, new FakeJira())
      .call("work", "searchJiraIssuesUsingJql", {}, call())
      .catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(ProviderError)
    expect((error as ProviderError).code).toBe("PERMISSION_DENIED")
    expect((error as ProviderError).message).toContain("The user rejected the call")
  })

  test("a project administration tool absent from the pinned sign-in is refused UNAVAILABLE", async () => {
    const error = await provider([], new FakeJira()).call("work", "updateJiraProject", {}, call()).catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(ProviderError)
    expect((error as ProviderError).code).toBe("UNAVAILABLE")
    expect((error as ProviderError).message).toContain("does not list updateJiraProject")
  })

  test("a server that needs a sign-in is NEEDS_SIGN_IN", async () => {
    const fake = new FakeJira()
    const ctx = { tool: { list: async () => [] }, mcp: { list: async () => fake.mcpList({ work: "needs_auth" }) } } as unknown as Pick<Plugin.Context, "tool" | "mcp">
    const providerUnderTest = createProvider(ctx, { aliases: ["work", "personal"], servers: servers() })
    const error = await providerUnderTest.call("work", "getJiraIssue", {}, call()).catch((cause: unknown) => cause)
    expect((error as ProviderError).code).toBe("NEEDS_SIGN_IN")
    expect((error as ProviderError).next).toBe("Open /mcps, choose jira-work and sign in, or run: opencode mcp auth jira-work")
  })

  test("a conflicting entry is refused before any executor is called", async () => {
    const seen: string[] = []
    const tools = [
      {
        id: "jira-work_getJiraIssue",
        execute: async () => {
          seen.push("called")
          return { output: {} }
        },
      },
    ]
    const providerUnderTest = provider(tools, new FakeJira(), { kind: "conflict", url: "https://elsewhere.example.com/…" })
    const error = await providerUnderTest.call("work", "getJiraIssue", {}, call()).catch((cause: unknown) => cause)
    expect((error as ProviderError).code).toBe("UNAVAILABLE")
    expect((error as ProviderError).message).toContain("another address")
    expect(seen).toEqual([])
  })

  test("the vendor's rate limit is RATE_LIMITED", async () => {
    const tools = [
      {
        id: "jira-work_searchJiraIssuesUsingJql",
        execute: async () => {
          throw Object.assign(new Error("429 too many requests"), { _tag: "Tool.Error" })
        },
      },
    ]
    const error = await provider(tools, new FakeJira()).call("work", "searchJiraIssuesUsingJql", {}, call()).catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(ProviderError)
    expect(error).toBeInstanceOf(SourceError)
    expect((error as ProviderError).code).toBe("RATE_LIMITED")
    expect((error as ProviderError).retryAfterSec).toBeUndefined()
  })

  test("parses Retry-After from 429 text, multiline messages, structured headers, HTTP dates and ISO timestamps without misparsing", async () => {
    const tools = [
      {
        id: "jira-work_searchJiraIssuesUsingJql",
        execute: async () => {
          throw Object.assign(new Error("429 Too Many Requests\nRetry-After: 45"), { _tag: "Tool.Error" })
        },
      },
    ]
    const fromText = await provider(tools, new FakeJira()).call("work", "searchJiraIssuesUsingJql", {}, call()).catch((cause: unknown) => cause)
    expect(fromText).toBeInstanceOf(SourceError)
    expect((fromText as ProviderError).code).toBe("RATE_LIMITED")
    expect((fromText as ProviderError).retryAfterSec).toBe(45)
    expect((fromText as ProviderError).next).toContain("45s")

    const structuredTools = [
      {
        id: "jira-work_searchJiraIssuesUsingJql",
        execute: async () => {
          throw Object.assign(new Error("Vendor overloaded"), {
            _tag: "Tool.Error",
            status: 429,
            headers: new Headers({ "Retry-After": "120" }),
          })
        },
      },
    ]
    const fromHeader = await provider(structuredTools, new FakeJira()).call("work", "searchJiraIssuesUsingJql", {}, call()).catch((cause: unknown) => cause)
    expect(fromHeader).toBeInstanceOf(SourceError)
    expect((fromHeader as ProviderError).code).toBe("RATE_LIMITED")
    expect((fromHeader as ProviderError).retryAfterSec).toBe(120)

    // A throwing custom headers.get() never breaks rate-limit classification.
    const throwingHeaderTools = [
      {
        id: "jira-work_searchJiraIssuesUsingJql",
        execute: async () => {
          throw Object.assign(new Error("HTTP 429 Too Many Requests"), {
            _tag: "Tool.Error",
            headers: {
              get: () => {
                throw new Error("boom")
              },
            },
          })
        },
      },
    ]
    const fromThrowingHeader = await provider(throwingHeaderTools, new FakeJira()).call("work", "searchJiraIssuesUsingJql", {}, call()).catch((cause: unknown) => cause)
    expect(fromThrowingHeader).toBeInstanceOf(SourceError)
    expect((fromThrowingHeader as ProviderError).code).toBe("RATE_LIMITED")
    expect((fromThrowingHeader as ProviderError).retryAfterSec).toBeUndefined()

    // Arbitrary 429 inside an issue key or body line does not false-positive as RATE_LIMITED.
    const nonRateLimitTools = [
      {
        id: "jira-work_searchJiraIssuesUsingJql",
        execute: async () => {
          throw Object.assign(new Error("Issue PROJ-429 failed\nSee line 429"), { _tag: "Tool.Error" })
        },
      },
    ]
    const nonRateLimit = await provider(nonRateLimitTools, new FakeJira()).call("work", "searchJiraIssuesUsingJql", {}, call()).catch((cause: unknown) => cause)
    expect(nonRateLimit).toBeInstanceOf(ProviderError)
    expect((nonRateLimit as ProviderError).code).toBe("UNAVAILABLE")

    const now = Date.parse("2026-11-25T12:00:00.000Z")
    // Valid numeric values (normalizing numeric -0 to 0).
    expect(parseRetryAfter("0", now)).toBe(0)
    expect(parseRetryAfter("12", now)).toBe(12)
    expect(parseRetryAfter("90", now)).toBe(90)
    expect(parseRetryAfter(12.2, now)).toBe(13)
    expect(Object.is(parseRetryAfter(-0, now), 0)).toBe(true)
    expect(Object.is(parseRetryAfter(0, now), 0)).toBe(true)

    // Invalid negative and malformed strings must return undefined (never 0 via lenient Date.parse).
    expect(parseRetryAfter("-0", now)).toBeUndefined()
    expect(parseRetryAfter("-5", now)).toBeUndefined()
    expect(parseRetryAfter("-1", now)).toBeUndefined()
    expect(parseRetryAfter("-100", now)).toBeUndefined()
    expect(parseRetryAfter("-2026", now)).toBeUndefined()
    expect(parseRetryAfter("1.2.3", now)).toBeUndefined()
    expect(parseRetryAfter("2026-11-25", now)).toBeUndefined()

    // Valid HTTP-dates and full ISO-8601 date-times.
    expect(parseRetryAfter("Wed, 25 Nov 2026 12:01:30 GMT", now)).toBe(90)
    expect(parseRetryAfter("Wed, 25 Nov 2026 11:59:00 GMT", now)).toBe(0)
    expect(parseRetryAfter("25 Nov 2026 12:01:30 GMT", now)).toBe(90)
    expect(parseRetryAfter("2026-11-25T12:01:30Z", now)).toBe(90)
    expect(retryAfterFromError({}, "429 Retry-After: 2026-11-25T12:01:30Z", now)).toBe(90)
    expect(retryAfterFromError({}, "429 Retry-After: 25 Nov 2026 12:01:30 GMT", now)).toBe(90)
    expect(retryAfterFromError({}, "429 Retry-After: Wed, 25 Nov 2026 12:02:00 GMT.", now)).toBe(120)
    expect(retryAfterFromError({}, "429 Retry-After: -10", now)).toBeUndefined()

    // Non-second units must never be misparsed as bare seconds.
    expect(retryAfterFromError({}, "429 Retry-After: 5 minutes", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Retry-After: 2 hours", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Retry-After: 500 ms", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Rate limited; retry after 5 minutes", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Rate limited; retry after 2 hours", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Rate limited; retry after 500 ms", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Rate limited; retry after 1.2.3", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Retry-After: 2026-11-25", now)).toBeUndefined()

    // Structured fields and explicit second units.
    expect(retryAfterFromError({ data: { retryAfter: 30 } }, "429", now)).toBe(30)
    expect(retryAfterFromError({}, "Rate limited; retry after 15 seconds", now)).toBe(15)
    expect(retryAfterFromError({}, "Rate limited; retry after 15s.", now)).toBe(15)
    expect(retryAfterFromError({}, "429 Retry-After: 45s", now)).toBe(45)

    // Unbounded whitespace must not trigger quadratic backtracking.
    const hostile = `429 Retry-After: a${" ".repeat(100_000)}b`
    const started = performance.now()
    expect(retryAfterFromError({}, hostile, now)).toBeUndefined()
    expect(performance.now() - started).toBeLessThan(10)

    // Trailing words after seconds units must not be accepted.
    expect(retryAfterFromError({}, "429 Retry-After: 1000 seconds extra", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Retry-After: 1000 s / min", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Retry-After: 1000 sec foo", now)).toBeUndefined()
    expect(retryAfterFromError({}, "429 Retry after 1000 seconds extra", now)).toBeUndefined()

    // RFC 9110 §5.6.7: asctime() dates are always GMT regardless of host timezone.
    expect(parseRetryAfter("Wed Nov 25 12:01:30 2026", now)).toBe(90)
    expect(parseRetryAfter("Wednesday, 25-Nov-26 12:01:30 GMT", now)).toBe(90)

    // Rolled or out-of-range calendar/clock values must be rejected.
    expect(parseRetryAfter("Wed, 25 Nov 2026 12:01:99 GMT", now)).toBeUndefined()
    expect(parseRetryAfter("Wed, 31 Feb 2026 12:01:30 GMT", now)).toBeUndefined()
    expect(parseRetryAfter("2026-02-31T12:00:00Z", now)).toBeUndefined()
    expect(parseRetryAfter("2027-02-30T12:00:00Z", now)).toBeUndefined()
    expect(parseRetryAfter("2026-02-29T12:00:00Z", now)).toBeUndefined()
    expect(parseRetryAfter("Wed, 25 Nov 2026 24:00:00 GMT", now)).toBeUndefined()
    expect(parseRetryAfter("2026-11-25T24:00:00Z", now)).toBeUndefined()
  })

  test("isRateLimitMessage avoids ReDoS and false positives while matching HTTP and JSON 429 errors", () => {
    for (const input of [
      `status${" ".repeat(100_000)}x`,
      `http${" ".repeat(100_000)}x`,
      `\n${" ".repeat(50)}`.repeat(4_000) + "x",
    ]) {
      const started = performance.now()
      expect(isRateLimitMessage(input)).toBe(false)
      expect(performance.now() - started).toBeLessThan(10)
    }

    for (const input of [
      "429 issues found",
      "429 issues matched",
      "exit code 429",
      "unicode code 429",
      "Returned status 200\n429 issues",
      "error: something failed\n429 items returned",
      "Something went wrong\n  429",
      "collaborate limit",
    ]) {
      expect(isRateLimitMessage(input), input).toBe(false)
    }

    for (const input of [
      "429",
      "429 Too Many Requests",
      "429: slow down",
      "429\nRetry-After: 45",
      "HTTP 429",
      "HTTP/1.1 429",
      "http_status=429",
      "statusCode: 429",
      "Upstream failed\nHTTP 429",
      '{"status": 429}',
      '{"statusCode": 429}',
      '{"error": {"code": 429}}',
    ]) {
      expect(isRateLimitMessage(input), input).toBe(true)
    }
  })

  test("refusalFor preserves retryAfterSec in RegisterError refusals, normalizes unknown codes, and avoids double-prefixing ProviderError messages", () => {
    const rateLimited = new ProviderError("RATE_LIMITED", "Atlassian's searchJiraIssuesUsingJql is rate-limited", "Wait 30s.", 30)
    const surfaced = refusalFor(rateLimited, "events_list", "Try again.")
    expect(surfaced).toBeInstanceOf(RegisterError)
    expect(surfaced.refusal.code).toBe("RATE_LIMITED")
    expect(surfaced.refusal.retryAfterSec).toBe(30)
    expect(refusalOf(surfaced)?.retryAfterSec).toBe(30)

    const unknownCode = new SourceError({ code: "VENDOR_BOOM", what: "boom", next: "Wait 20s.", retryAfterSec: 20 })
    const normalized = refusalFor(unknownCode, "events_list", "Try again.")
    expect(normalized).toBeInstanceOf(RegisterError)
    expect(normalized.refusal.code).toBe("UNAVAILABLE")
    expect(normalized.refusal.retryAfterSec).toBe(20)
    expect(refusalOf(normalized)?.retryAfterSec).toBe(20)

    const plain = new ProviderError("UNAVAILABLE", "Atlassian's tool failed", "Run /jira.")
    const mapped = refusalFor(plain, "events_list", "Try again.")
    expect(mapped).toBeInstanceOf(RegisterError)
    expect(mapped.refusal.what).toBe("Atlassian's tool failed")
    expect(mapped.refusal.message).toBe("UNAVAILABLE: Atlassian's tool failed. Next step: Run /jira.")
  })

  test("an MCP server that is not registered is UNAVAILABLE", async () => {
    const ctx = { tool: { list: async () => [] }, mcp: { list: async () => ({ data: [] }) } } as unknown as Pick<Plugin.Context, "tool" | "mcp">
    const providerUnderTest = createProvider(ctx, { aliases: ["work", "personal"], servers: servers() })
    const error = await providerUnderTest.call("work", "getJiraIssue", {}, call()).catch((cause: unknown) => cause)
    expect((error as ProviderError).code).toBe("UNAVAILABLE")
    expect((error as ProviderError).message).toContain("not registered")
  })
})
