import { describe, expect, test } from "vitest"
import { SourceError, type EventsListResult } from "@we-the-rebel-alliance/plugin-contract/events"
import { refusalOf, RegisterError } from "@we-the-rebel-alliance/plugin-contract/register"
import { manifest } from "../../src/manifest.ts"
import { FakeJira, NOW, type FakeSite } from "../support/fake-jira.ts"
import { createHandlers } from "../../src/handlers/index.ts"
import { ProviderError } from "../../src/provider/atlassian.ts"
import { handlerDeps, methodCall, TEST_OPTIONS } from "../support/deps.ts"

const events = (answer: unknown) =>
  answer as EventsListResult & {
    events: { external_id: string; title: string; labels: string[]; url: string | null; actors?: { role: string; id: string; name?: string }[] }[]
  }

async function call(handler: ReturnType<typeof handlerDeps>["handlers"], input: Record<string, unknown>, account = "work") {
  return events(await handler.events_list.run(input, methodCall(account)))
}

const refusal = async (promise: Promise<unknown>) => {
  const error = await promise.catch((cause: unknown) => cause)
  expect(error).toBeInstanceOf(RegisterError)
  return error as RegisterError
}

describe("the Jira activity page", () => {
  test("a profile's site narrows the read to that site, oldest first", async () => {
    const { handlers, fake } = handlerDeps()
    const page = await call(handlers, { source: "jira" })
    expect(page.source).toBe("jira")
    expect(page.account).toBe("work")
    expect(page.owner).toEqual({ id: "atlassian:acc-work-ana", label: "Ana Silva" })
    expect(page.trust).toBe("untrusted")
    expect(page.events.map((event) => event.external_id)).toEqual(["11111111-1111-4111-8111-111111111101/1042@2026-11-25T09:00:00.000Z", "11111111-1111-4111-8111-111111111101/1043@2026-11-25T10:30:00.000Z"])
    expect(page.events.map((event) => event.title)).toEqual(["OPS-42: Queue migration notes", "OPS-43: Rehearsal passed"])
    expect(JSON.stringify(page.events)).not.toContain("Internal notes stay out of events and tables.")
    expect(page.events[0]?.url).toBe("https://acme-work.atlassian.net/browse/OPS-42")
    expect(page.events[0]?.labels).toEqual(["type:task", "status:in-progress"])
    expect(page.more).toBe(false)
    expect(page.asOf).toBe("2026-11-25T12:00:00.000Z")
    // The second work site was never searched: the profile names 11111111-1111-4111-8111-111111111101.
    expect(fake.calls.filter((entry) => entry.tool === "searchJiraIssuesUsingJql").map((entry) => entry.input.cloudId)).toEqual(["11111111-1111-4111-8111-111111111101"])
  })

  test("without a site, every Jira site the sign-in reaches is read", async () => {
    const { handlers } = handlerDeps(new FakeJira(), { access: "all", accounts: { work: {}, personal: {} } })
    const page = await call(handlers, { source: "jira" })
    expect(page.events.map((event) => event.external_id)).toEqual([
      "11111111-1111-4111-8111-111111111101/1042@2026-11-25T09:00:00.000Z",
      "11111111-1111-4111-8111-111111111102/1044@2026-11-25T10:00:00.000Z",
      "11111111-1111-4111-8111-111111111101/1043@2026-11-25T10:30:00.000Z",
    ])
  })

  test("a site that lists another Atlassian product is skipped, never searched", async () => {
    const fake = new FakeJira()
    const work = (fake as unknown as { accounts: Record<string, { sites: FakeSite[] }> }).accounts["work"]
    if (work === undefined) throw new Error("the fake has no work account")
    work.sites = [
      ...work.sites,
      { cloudId: "cloud-confluence", url: "https://acme-confluence.atlassian.net", products: ["confluence"], issues: [] },
    ]
    const { handlers } = handlerDeps(fake, { access: "all", accounts: { work: {}, personal: {} } })
    const page = await call(handlers, { source: "jira" })
    expect(page.events.map((event) => event.title)).toEqual(["OPS-42: Queue migration notes", "OPS-44: Handover", "OPS-43: Rehearsal passed"])
    expect(fake.calls.filter((entry) => entry.tool === "searchJiraIssuesUsingJql").map((entry) => entry.input.cloudId)).toEqual(["11111111-1111-4111-8111-111111111101", "11111111-1111-4111-8111-111111111102"])
  })

  test("a configured site that is not a Jira resource the sign-in reaches is OPTIONS_INVALID", async () => {
    const fake = new FakeJira()
    const work = (fake as unknown as { accounts: Record<string, { sites: FakeSite[] }> }).accounts["work"]
    if (work === undefined) throw new Error("the fake has no work account")
    work.sites = [{ cloudId: "11111111-1111-4111-8111-111111111101", url: "https://acme-work.atlassian.net", products: ["confluence"], issues: [] }]
    const { handlers } = handlerDeps(fake)
    const error = await refusal(call(handlers, { source: "jira" }))
    expect(error.refusal.code).toBe("OPTIONS_INVALID")
    expect(fake.calls.filter((entry) => entry.tool === "searchJiraIssuesUsingJql")).toEqual([])
  })

  test("one site's failure becomes a kept failed entry, keeps more false when readable sites are exhausted, and retries on the next poll", async () => {
    const fake = new FakeJira()
    const { deps } = handlerDeps(fake, { access: "all", accounts: { work: {}, personal: {} } })
    const base = deps.provider
    let failSite2 = true
    const handlers = createHandlers({
      ...deps,
      provider: {
        ...base,
        call: async (alias, tool, input, context) => {
          if (failSite2 && tool === "searchJiraIssuesUsingJql" && input.cloudId === "11111111-1111-4111-8111-111111111102") {
            throw new ProviderError("UNAVAILABLE", "the site did not answer", "Try again later.")
          }
          return base.call(alias, tool, input, context)
        },
      },
    })
    const first = await call(handlers, { source: "jira" })
    expect(first.events.map((event) => event.title)).toEqual(["OPS-42: Queue migration notes", "OPS-43: Rehearsal passed"])
    expect(first.failed).toEqual([{ external_id: "11111111-1111-4111-8111-111111111102", code: "UNAVAILABLE", kept: true }])
    expect(first.more).toBe(false)

    // Once the failed site recovers, passing the returned cursor retries it without repeating site 1.
    failSite2 = false
    const second = await call(handlers, { source: "jira", cursor: first.cursor })
    expect(second.failed).toBeUndefined()
    expect(second.events.map((event) => event.title)).toEqual(["OPS-44: Handover"])
    expect(second.more).toBe(false)
  })

  test("failed sites do not set more when all sites fail, while real pagination keeps more true", async () => {
    const fake = new FakeJira()
    const { deps } = handlerDeps(fake, { access: "all", accounts: { work: {}, personal: {} } })
    const base = deps.provider
    let failAll = true
    let failSite2 = false
    const handlers = createHandlers({
      ...deps,
      provider: {
        ...base,
        call: async (alias, tool, input, context) => {
          if (tool === "searchJiraIssuesUsingJql" && (failAll || (failSite2 && input.cloudId === "11111111-1111-4111-8111-111111111102"))) {
            throw new ProviderError("UNAVAILABLE", "the site did not answer", "Try again later.")
          }
          return base.call(alias, tool, input, context)
        },
      },
    })
    const allFailed = await call(handlers, { source: "jira" })
    expect(allFailed.events).toEqual([])
    expect(allFailed.failed).toEqual([
      { external_id: "11111111-1111-4111-8111-111111111101", code: "UNAVAILABLE", kept: true },
      { external_id: "11111111-1111-4111-8111-111111111102", code: "UNAVAILABLE", kept: true },
    ])
    expect(allFailed.more).toBe(false)

    // Real unread pagination on site 1 keeps more: true even while site 2 fails with kept: true.
    failAll = false
    failSite2 = true
    const paged = await call(handlers, { source: "jira", limit: 1, cursor: allFailed.cursor })
    expect(paged.events.map((event) => event.title)).toEqual(["OPS-42: Queue migration notes"])
    expect(paged.failed).toEqual([{ external_id: "11111111-1111-4111-8111-111111111102", code: "UNAVAILABLE", kept: true }])
    expect(paged.more).toBe(true)

    const tail = await call(handlers, { source: "jira", limit: 1, cursor: paged.cursor })
    expect(tail.events.map((event) => event.title)).toEqual(["OPS-43: Rehearsal passed"])
    expect(tail.failed).toEqual([{ external_id: "11111111-1111-4111-8111-111111111102", code: "UNAVAILABLE", kept: true }])
    expect(tail.more).toBe(false)

    failSite2 = false
    const retried = await call(handlers, { source: "jira", cursor: tail.cursor })
    expect(retried.failed).toBeUndefined()
    expect(retried.events.map((event) => event.title)).toEqual(["OPS-44: Handover"])
    expect(retried.more).toBe(false)
  })

  test("the personal account reads its own site and owner", async () => {
    const { handlers } = handlerDeps()
    const page = await call(handlers, { source: "jira" }, "personal")
    expect(page.account).toBe("personal")
    expect(page.owner).toEqual({ id: "atlassian:acc-personal-ana", label: "Ana Silva" })
    expect(page.events.map((event) => event.title)).toEqual(["HOME-7: Weekend"])
  })

  test("preserves the provider account id exactly in the owner and actor ids", async () => {
    const id = "5B10:AbC.def-1+Z@Example"
    const other = "Other:Rep.2"
    const fake = new FakeJira()
    fake.set("work", {
      person: { accountId: id, displayName: "Ana Silva" },
      sites: [
        {
          cloudId: "11111111-1111-4111-8111-111111111101",
          url: "https://acme-work.atlassian.net",
          issues: [
            {
              id: "1",
              key: "OPS-1",
              summary: "Punctuation",
              updated: "2026-11-25T10:00:00.000+0000",
              status: "To Do",
              category: "To Do",
              type: "Task",
              priority: "Low",
              assignee: { accountId: other, displayName: "Other Person" },
              reporter: { accountId: id, displayName: "Ana Silva" },
            },
          ],
        },
      ],
    })
    const { handlers } = handlerDeps(fake)
    const page = await call(handlers, { source: "jira" })
    expect(page.owner).toEqual({ id: `atlassian:${id}`, label: "Ana Silva" })
    const actors = page.events[0]?.actors ?? []
    expect(actors).toEqual([
      { role: "assignee", id: `atlassian:${other}` },
      { role: "reporter", id: `atlassian:${id}` },
    ])
  })

  test("refuses a provider account id with whitespace rather than trimming it", async () => {
    const fake = new FakeJira()
    fake.set("work", {
      person: { accountId: " acc-work-ana ", displayName: "Ana Silva" },
      sites: [{ cloudId: "11111111-1111-4111-8111-111111111101", url: "https://acme-work.atlassian.net", issues: [] }],
    })
    const { handlers } = handlerDeps(fake)
    const error = await refusal(call(handlers, { source: "jira" }))
    expect(error.refusal.code).toBe("UNAVAILABLE")
    expect(error.refusal.message).toContain("atlassianUserInfo")
  })

  test("a cursor lists what came after it, and nothing twice", async () => {
    const { handlers } = handlerDeps()
    const first = await call(handlers, { source: "jira" })
    const second = await call(handlers, { source: "jira", cursor: first.cursor })
    expect(second.events).toEqual([])
    expect(second.more).toBe(false)
  })

  test("limit one pages one event at a time", async () => {
    const { handlers } = handlerDeps()
    const first = await call(handlers, { source: "jira", limit: 1 })
    expect(first.events.map((event) => event.title)).toEqual(["OPS-42: Queue migration notes"])
    expect(first.more).toBe(true)
    const second = await call(handlers, { source: "jira", limit: 1, cursor: first.cursor })
    expect(second.events.map((event) => event.title)).toEqual(["OPS-43: Rehearsal passed"])
    expect(second.more).toBe(false)
  })

  test("a since after every update answers an empty page", async () => {
    const { handlers } = handlerDeps()
    const page = await call(handlers, { source: "jira", since: "2026-11-25T11:30:00.000Z" })
    expect(page.events).toEqual([])
    expect(page.more).toBe(false)
    expect(page.cursor.length).toBeGreaterThan(0)
  })

  test("an idle poll advances the cursor watermark to settled end so later polls do not widen the JQL window", async () => {
    const decodeCursor = (cursor: string) => JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { f: number; p: Record<string, [number, string]> }
    const fake = new FakeJira()
    let currentNow = NOW
    const { deps } = handlerDeps(fake)
    const handlers = createHandlers({ ...deps, now: () => currentNow })

    const first = await call(handlers, { source: "jira", since: "2026-11-25T11:30:00.000Z" })
    expect(first.events).toEqual([])
    expect(first.more).toBe(false)
    const settledEnd = NOW - 5 * 60_000
    expect(decodeCursor(first.cursor).p["11111111-1111-4111-8111-111111111101"]).toEqual([settledEnd, ""])

    // Two hours later with no new updates, the search opens from settledEnd (plus 2m margin), not from since.
    currentNow = NOW + 2 * 3_600_000
    fake.calls.length = 0
    const second = await call(handlers, { source: "jira", cursor: first.cursor })
    expect(second.events).toEqual([])
    expect(second.more).toBe(false)
    const search = fake.calls.find((entry) => entry.tool === "searchJiraIssuesUsingJql")
    expect(String(search?.input.jql)).toContain('updated >= "-127m"')
    expect(decodeCursor(second.cursor).p["11111111-1111-4111-8111-111111111101"]).toEqual([currentNow - 5 * 60_000, ""])
  })

  test("an idle poll with since inside the settle lag never moves the cursor backwards", async () => {
    const decodeCursor = (cursor: string) => JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { f: number; p: Record<string, [number, string]> }
    const { handlers } = handlerDeps()
    const recentSince = "2026-11-25T11:58:00.000Z"
    const page = await call(handlers, { source: "jira", since: recentSince })
    expect(page.events).toEqual([])
    expect(page.more).toBe(false)
    expect(decodeCursor(page.cursor).p["11111111-1111-4111-8111-111111111101"]).toEqual([Date.parse(recentSince), ""])
  })

  test("an event on the exact settled end millisecond keeps its id in the cursor and is not duplicated", async () => {
    const decodeCursor = (cursor: string) => JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { f: number; p: Record<string, [number, string]> }
    const settledEnd = NOW - 5 * 60_000
    const fake = new FakeJira()
    fake.set("work", {
      person: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      sites: [
        {
          cloudId: "11111111-1111-4111-8111-111111111101",
          url: "https://acme-work.atlassian.net",
          issues: [
            {
              id: "1050",
              key: "OPS-50",
              summary: "On settle boundary",
              updated: new Date(settledEnd).toISOString().replace("Z", "+0000"),
              status: "To Do",
              category: "To Do",
              type: "Task",
              priority: "Low",
              assignee: { accountId: "acc-work-ana", displayName: "Ana Silva" },
              reporter: { accountId: "acc-work-ana", displayName: "Ana Silva" },
            },
          ],
        },
      ],
    })
    const { handlers } = handlerDeps(fake)
    const first = await call(handlers, { source: "jira" })
    expect(first.events.map((event) => event.title)).toEqual(["OPS-50: On settle boundary"])
    expect(first.more).toBe(false)
    expect(decodeCursor(first.cursor).p["11111111-1111-4111-8111-111111111101"]).toEqual([settledEnd, "1050"])

    const second = await call(handlers, { source: "jira", cursor: first.cursor })
    expect(second.events).toEqual([])
    expect(second.more).toBe(false)
  })

  test("an exhausted site does not advance past an event held back by another site's page boundary", async () => {
    const decodeCursor = (cursor: string) => JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { f: number; p: Record<string, [number, string]> }
    const fake = new FakeJira()
    const base = {
      status: "To Do",
      category: "To Do",
      type: "Task",
      priority: "Low",
      assignee: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      reporter: { accountId: "acc-work-ana", displayName: "Ana Silva" },
    }
    const site1Issues = Array.from({ length: 120 }, (_, index) => ({
      ...base,
      id: String(1000 + index),
      key: `A-${index}`,
      summary: `Site 1 item ${index}`,
      updated: new Date(NOW - 3_600_000 - (120 - index) * 10_000).toISOString().replace("Z", "+0000"),
    }))
    const site2Issues = [
      {
        ...base,
        id: "5001",
        key: "B-1",
        summary: "Site 2 later item",
        updated: new Date(NOW - 1_800_000).toISOString().replace("Z", "+0000"),
      },
    ]
    fake.set("work", {
      person: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      sites: [
        { cloudId: "11111111-1111-4111-8111-111111111101", url: "https://acme-work.atlassian.net", issues: site1Issues },
        { cloudId: "11111111-1111-4111-8111-111111111102", url: "https://ops-work.atlassian.net", issues: site2Issues },
      ],
    })
    const { handlers } = handlerDeps(fake, { access: "all", accounts: { work: {} } })
    const first = await call(handlers, { source: "jira", limit: 10 })
    expect(first.more).toBe(true)
    expect(first.events.every((event) => event.title.startsWith("A-"))).toBe(true)
    expect(decodeCursor(first.cursor).p["11111111-1111-4111-8111-111111111102"]?.[0]).toBeLessThan(NOW - 1_800_000)

    const seen = new Set(first.events.map((event) => event.external_id))
    let cursor = first.cursor
    let more = first.more
    while (more) {
      const next = await call(handlers, { source: "jira", limit: 50, cursor })
      for (const event of next.events) {
        expect(seen.has(event.external_id)).toBe(false)
        seen.add(event.external_id)
      }
      cursor = next.cursor
      more = next.more
    }
    expect(seen.size).toBe(121)
    expect([...seen].some((id) => id.startsWith("11111111-1111-4111-8111-111111111102/5001@"))).toBe(true)
  })

  test("a site rate-limit surfaces retryAfterSec in failed[] while other sites still list", async () => {
    const { deps } = handlerDeps(new FakeJira(), { access: "all", accounts: { work: {}, personal: {} } })
    const base = deps.provider
    const handlers = createHandlers({
      ...deps,
      provider: {
        ...base,
        call: async (alias, tool, input, context) => {
          if (tool === "searchJiraIssuesUsingJql" && input.cloudId === "11111111-1111-4111-8111-111111111102") {
            throw new ProviderError("RATE_LIMITED", "Atlassian's searchJiraIssuesUsingJql is rate-limited", "Wait 45s.", 45)
          }
          return base.call(alias, tool, input, context)
        },
      },
    })
    const page = await call(handlers, { source: "jira" })
    expect(page.events.map((event) => event.title)).toEqual(["OPS-42: Queue migration notes", "OPS-43: Rehearsal passed"])
    expect(page.failed).toEqual([{ external_id: "11111111-1111-4111-8111-111111111102", code: "RATE_LIMITED", retryAfterSec: 45, kept: true }])
    expect(page.more).toBe(false)

    const unknownHandlers = createHandlers({
      ...deps,
      provider: {
        ...base,
        call: async (alias, tool, input, context) => {
          if (tool === "searchJiraIssuesUsingJql" && input.cloudId === "11111111-1111-4111-8111-111111111102") {
            throw new SourceError({ code: "VENDOR_BOOM", what: "boom", next: "Wait.", retryAfterSec: 15 })
          }
          return base.call(alias, tool, input, context)
        },
      },
    })
    const normalizedPage = await call(unknownHandlers, { source: "jira" })
    expect(normalizedPage.failed).toEqual([{ external_id: "11111111-1111-4111-8111-111111111102", code: "UNAVAILABLE", retryAfterSec: 15, kept: true }])
    expect(normalizedPage.more).toBe(false)
  })

  test("an account-level rate limit with retryAfterSec surfaces a RegisterError carrying retryAfterSec", async () => {
    const { deps } = handlerDeps()
    const base = deps.provider
    const handlers = createHandlers({
      ...deps,
      provider: {
        ...base,
        call: async (alias, tool, input, context) => {
          if (tool === "atlassianUserInfo") {
            throw new ProviderError("RATE_LIMITED", "Atlassian's atlassianUserInfo is rate-limited", "Wait 30s.", 30)
          }
          return base.call(alias, tool, input, context)
        },
      },
    })
    const error = await call(handlers, { source: "jira" }).catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(RegisterError)
    expect((error as RegisterError).refusal.code).toBe("RATE_LIMITED")
    expect((error as RegisterError).refusal.retryAfterSec).toBe(30)
    expect(refusalOf(error)?.retryAfterSec).toBe(30)
  })

  test("an explicit 90-day since paginates across multiple pages and restarts without duplicates or gaps", async () => {
    const ninetyDaysMs = 90 * 24 * 3_600_000
    const sinceIso = new Date(NOW - ninetyDaysMs).toISOString()
    const total = 250
    const base = {
      status: "In Progress",
      category: "In Progress",
      type: "Task",
      priority: "Medium",
      assignee: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      reporter: { accountId: "acc-work-kai", displayName: "Kai Mensah" },
    }
    const issues = [
      // Outside the 90-day window: must never appear.
      {
        ...base,
        id: "900",
        key: "OPS-OLD",
        summary: "Too old",
        updated: new Date(NOW - 95 * 24 * 3_600_000).toISOString().replace("Z", "+0000"),
      },
      ...Array.from({ length: total }, (_, index) => {
        // Put pairs on the same millisecond every 10th issue to stress boundary paging.
        const step = Math.floor(index / 2) * 2
        const offset = ninetyDaysMs - (step + 1) * 30 * 60_000
        return {
          ...base,
          id: String(2000 + index),
          key: `OPS-${String(index).padStart(3, "0")}`,
          summary: `Backfill item ${index}`,
          updated: new Date(NOW - offset).toISOString().replace("Z", "+0000"),
        }
      }),
    ]
    const fake = new FakeJira()
    fake.set("work", {
      person: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      sites: [{ cloudId: "11111111-1111-4111-8111-111111111101", url: "https://acme-work.atlassian.net", issues }],
    })

    const collected: string[] = []
    let cursor: string | undefined
    let more = true
    let pages = 0
    while (more) {
      // Fresh handler table per page simulates a full restart carrying only the cursor.
      const { handlers } = handlerDeps(fake)
      const page = await call(handlers, cursor === undefined ? { source: "jira", since: sinceIso, limit: 60 } : { source: "jira", cursor, limit: 60 })
      if (pages === 0) {
        const firstSearch = fake.calls.find((entry) => entry.tool === "searchJiraIssuesUsingJql")
        expect(String(firstSearch?.input.jql)).toContain('updated >= "-129602m"')
      }
      collected.push(...page.events.map((event) => event.external_id))
      cursor = page.cursor
      more = page.more
      pages++
      expect(pages).toBeLessThan(15)
    }

    expect(pages).toBeGreaterThan(2)
    expect(collected).toHaveLength(total)
    expect(new Set(collected).size).toBe(total)
    expect(collected.some((id) => id.startsWith("11111111-1111-4111-8111-111111111101/900@"))).toBe(false)

    // Subsequent idle poll uses the settled watermark, not the 90-day since window.
    fake.calls.length = 0
    const { handlers } = handlerDeps(fake)
    const idle = await call(handlers, { source: "jira", cursor })
    expect(idle.events).toEqual([])
    expect(idle.more).toBe(false)
    const idleSearch = fake.calls.find((entry) => entry.tool === "searchJiraIssuesUsingJql")
    expect(String(idleSearch?.input.jql)).toContain('updated >= "-7m"')
  })

  test("a cursor issued for work is CURSOR_INVALID under personal", async () => {
    const { handlers } = handlerDeps()
    const work = await call(handlers, { source: "jira" }, "work")
    const error = await refusal(call(handlers, { source: "jira", cursor: work.cursor }, "personal"))
    expect(error.refusal.code).toBe("CURSOR_INVALID")
    expect(error.message).toContain("Next step: ")
  })

  test("a stale cursor after a re-sign-in as another Atlassian account is CURSOR_INVALID", async () => {
    const fake = new FakeJira()
    const { handlers } = handlerDeps(fake)
    const first = await call(handlers, { source: "jira" }, "work")
    expect(first.events.length).toBeGreaterThan(0)
    fake.set("work", {
      person: { accountId: "acc-work-other", displayName: "Other Person" },
      sites: [{ cloudId: "11111111-1111-4111-8111-111111111101", url: "https://acme-work.atlassian.net", issues: [] }],
    })
    fake.calls.length = 0
    const error = await refusal(call(handlers, { source: "jira", cursor: first.cursor }, "work"))
    expect(error.refusal.code).toBe("CURSOR_INVALID")
    expect(error.refusal.message).toContain("Atlassian sign-in")
    expect(fake.calls.map((entry) => entry.tool)).toEqual(["atlassianUserInfo"])
  })

  test("a cursor issued under one site profile is CURSOR_INVALID under another", async () => {
    const fake = new FakeJira()
    const first = await call(handlerDeps(fake).handlers, { source: "jira" }, "work")
    fake.calls.length = 0
    const { handlers } = handlerDeps(fake, { access: "all", accounts: { work: { site: "11111111-1111-4111-8111-111111111102" }, personal: {} } })
    const error = await refusal(call(handlers, { source: "jira", cursor: first.cursor }, "work"))
    expect(error.refusal.code).toBe("CURSOR_INVALID")
    expect(error.refusal.message).toContain("site scope")
    expect(fake.calls.map((entry) => entry.tool)).toEqual(["atlassianUserInfo"])
  })

  test("an unknown source is SOURCE_UNKNOWN", async () => {
    const { handlers } = handlerDeps()
    const error = await refusal(call(handlers, { source: "other" }))
    expect(error.refusal.code).toBe("SOURCE_UNKNOWN")
  })

  test("a configured site the sign-in does not reach is OPTIONS_INVALID", async () => {
    const missing = "99999999-9999-4999-8999-999999999999"
    const { handlers } = handlerDeps(new FakeJira(), { access: "all", accounts: { work: { site: missing }, personal: {} } })
    const error = await refusal(call(handlers, { source: "jira" }))
    expect(error.refusal.code).toBe("OPTIONS_INVALID")
    expect(error.message).toContain(missing)
  })

  test("an event holding a credential is refused for good, and the cursor moves past it", async () => {
    // Assembled at run time so the repository never commits a token-shaped literal; `screenEvents` sees a real shape.
    const token = ["ghp", "0123456789abcdefghijklmnopqrstuvwxyz"].join("_")
    const fake = new FakeJira()
    const site: FakeSite = {
      cloudId: "11111111-1111-4111-8111-111111111101",
      url: "https://acme-work.atlassian.net",
      issues: [
        {
          id: "1042",
          key: "OPS-42",
          summary: "Queue migration notes",
          updated: "2026-11-25T09:00:00.000+0000",
          status: token,
          category: "In Progress",
          type: "Task",
          priority: "High",
          assignee: { accountId: "acc-work-ana", displayName: "Ana Silva" },
          reporter: { accountId: "acc-work-kai", displayName: "Kai Mensah" },
        },
      ],
    }
    fake.set("work", { person: { accountId: "acc-work-ana", displayName: "Ana Silva" }, sites: [site] })
    const { handlers } = handlerDeps(fake)
    const page = await call(handlers, { source: "jira" })
    expect(page.events).toEqual([])
    expect(page.refused?.map((entry) => entry.reason)).toEqual(["secret"])
    expect(page.refused?.[0]?.external_id).toBe("11111111-1111-4111-8111-111111111101/1042@2026-11-25T09:00:00.000Z")
  })

  test("two work items updated in the same second are both listed once, in id order", async () => {
    const fake = new FakeJira()
    const base = {
      summary: "Same second",
      updated: "2026-11-25T11:00:00.000+0000",
      status: "To Do",
      category: "To Do",
      type: "Task",
      priority: "Low",
      assignee: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      reporter: { accountId: "acc-work-ana", displayName: "Ana Silva" },
    }
    fake.set("work", {
      person: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      sites: [{ cloudId: "11111111-1111-4111-8111-111111111101", url: "https://acme-work.atlassian.net", issues: [{ ...base, id: "2000", key: "OPS-50" }, { ...base, id: "1999", key: "OPS-49" }] }],
    })
    const { handlers } = handlerDeps(fake)
    const page = await call(handlers, { source: "jira" })
    expect(page.events.map((event) => event.title)).toEqual(["OPS-49: Same second", "OPS-50: Same second"])
  })

  test("two items updated in the same second split across a one-item page boundary with no skip or duplicate", async () => {
    const fake = new FakeJira()
    const base = {
      summary: "Same second",
      updated: "2026-11-25T11:00:00.000+0000",
      status: "To Do",
      category: "To Do",
      type: "Task",
      priority: "Low",
      assignee: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      reporter: { accountId: "acc-work-ana", displayName: "Ana Silva" },
    }
    fake.set("work", {
      person: { accountId: "acc-work-ana", displayName: "Ana Silva" },
      sites: [{ cloudId: "11111111-1111-4111-8111-111111111101", url: "https://acme-work.atlassian.net", issues: [{ ...base, id: "2000", key: "OPS-50" }, { ...base, id: "1999", key: "OPS-49" }] }],
    })
    const { handlers } = handlerDeps(fake)
    // The first page starts from a since window; every next page carries only the cursor, never a lost filter.
    const first = await call(handlers, { source: "jira", since: "2026-11-25T10:00:00.000Z", limit: 1 })
    expect(first.events.map((event) => event.title)).toEqual(["OPS-49: Same second"])
    expect(first.more).toBe(true)
    const second = await call(handlers, { source: "jira", limit: 1, cursor: first.cursor })
    expect(second.events.map((event) => event.title)).toEqual(["OPS-50: Same second"])
    expect(second.events[0]?.external_id).not.toBe(first.events[0]?.external_id)
    const third = await call(handlers, { source: "jira", limit: 1, cursor: second.cursor })
    expect(third.events).toEqual([])
    expect(third.more).toBe(false)
    const ids = [...first.events, ...second.events, ...third.events].map((event) => event.external_id)
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
  })

  test("the request is built from the fixed clock, not the wall clock", async () => {
    const { handlers, fake } = handlerDeps()
    await call(handlers, { source: "jira" })
    const search = fake.calls.find((entry) => entry.tool === "searchJiraIssuesUsingJql")
    expect(String(search?.input.jql)).toContain(`updated >= "-${Math.max(1, Math.ceil((NOW - (NOW - 24 * 3_600_000)) / 60_000)) + 2}m"`)
    expect(search?.input.fields).toEqual(["summary", "updated", "assignee", "reporter", "status", "issuetype", "priority"])
  })
})

describe("the profile the fixture records", () => {
  test("is the one the conformance test uses", () => {
    expect(TEST_OPTIONS).toEqual({ access: "all", accounts: { work: { site: "11111111-1111-4111-8111-111111111101" }, personal: {} } })
  })
})

describe("event mappings", () => {
  test("events_list emits issue events with issueKey, projectKey and site ids", async () => {
    const { handlers } = handlerDeps()
    const page = (await handlers.events_list.run({ source: "jira" }, methodCall("work"))) as {
      events: { kind: string; ids?: Record<string, unknown> }[]
    }
    expect(page.events.length).toBeGreaterThan(0)
    for (const event of page.events) {
      expect(event.kind).toBe("issue")
      expect(event.ids).toEqual({ issueKey: expect.stringMatching(/^[A-Z][A-Z0-9_]*-\d+$/), projectKey: expect.any(String), site: expect.any(String) })
    }
    const first = page.events[0]
    expect(first?.ids).toEqual({ issueKey: "OPS-42", projectKey: "OPS", site: "11111111-1111-4111-8111-111111111101" })
  })

  test("every appliesTo.events mapping names emitted kinds and ids the action input declares", async () => {
    const { handlers } = handlerDeps()
    const page = (await handlers.events_list.run({ source: "jira" }, methodCall("work"))) as {
      events: { kind: string; ids?: Record<string, unknown> }[]
    }
    let mapped = 0
    for (const action of manifest.actions) {
      const declared = new Set(Object.keys(action.input?.properties ?? {}))
      for (const binding of action.appliesTo?.events ?? []) {
        mapped += 1
        const kinds: string[] = []
        if (typeof binding.kind === "string") kinds.push(binding.kind)
        else if (Array.isArray(binding.kind)) kinds.push(...binding.kind)
        if (Array.isArray(binding.kinds)) kinds.push(...binding.kinds)
        expect(kinds).toContain("issue")
        for (const [field, source] of Object.entries(binding.input)) {
          expect(declared.has(field), `${action.id} maps declared field ${field}`).toBe(true)
          if (source.startsWith("ids.")) {
            const key = source.slice("ids.".length)
            for (const event of page.events.filter((item) => kinds.includes(item.kind))) {
              expect(event.ids && Object.hasOwn(event.ids, key), `${action.id}: event carries ids.${key}`).toBe(true)
            }
          }
        }
        if (binding.promptField !== undefined) expect(Object.hasOwn(binding.input, binding.promptField)).toBe(false)
      }
    }
    expect(mapped).toBe(8)
    expect(manifest.actions.filter((action) => action.appliesTo !== undefined).map((action) => action.id)).toEqual([
      "jira.comment",
      "jira.issue-update",
      "jira.issue-transition",
      "jira.worklog-add",
      "jira.issue-watch",
      "jira.issue-delete",
      "jira.comment-update",
      "jira.issue-assign",
    ])
    expect(manifest.actions.filter((action) => action.appliesTo === undefined).map((action) => action.id)).toEqual([
      "jira.issue-create",
      "jira.issue-link",
      "jira.sprint-update",
      "jira.version-create",
      "jira.revoke",
    ])
    const comment = manifest.actions.find((action) => action.id === "jira.comment")
    expect(comment?.appliesTo?.events).toEqual([
      { kind: "issue", input: { issue: "ids.issueKey", site: "ids.site" }, promptField: "body" },
    ])
    const commentUpdate = manifest.actions.find((action) => action.id === "jira.comment-update")
    expect(commentUpdate?.appliesTo?.events).toEqual([
      { kind: "issue", input: { issue: "ids.issueKey", site: "ids.site" }, promptField: "body" },
    ])
    const transition = manifest.actions.find((action) => action.id === "jira.issue-transition")
    expect(transition?.appliesTo?.events).toEqual([
      { kind: "issue", input: { issue: "ids.issueKey", site: "ids.site" }, promptField: "status" },
    ])
    const watch = manifest.actions.find((action) => action.id === "jira.issue-watch")
    expect(watch?.appliesTo?.events).toEqual([{ kind: "issue", input: { issue: "ids.issueKey", site: "ids.site" } }])
    const remove = manifest.actions.find((action) => action.id === "jira.issue-delete")
    expect(remove?.appliesTo?.events).toEqual([{ kind: "issue", input: { issue: "ids.issueKey", site: "ids.site" } }])
  })

  test("unhosted status, events and probe claim no verified issuer, person, project or grant", async () => {
    const { handlers } = handlerDeps()
    const forbidden = new Set(["issuer", "issuer_verified", "principal", "person", "project", "project_id", "grant", "grants", "verified"])
    const page = await handlers.events_list.run({ source: "jira" }, methodCall("work"))
    const status = await handlers.status.run({}, methodCall("work"))
    const probe = await handlers.probe.run({ source: "jira" }, methodCall("work"))
    const walk = (held: unknown, path: string): void => {
      if (Array.isArray(held)) {
        for (const [index, item] of held.entries()) walk(item, `${path}[${index}]`)
        return
      }
      if (typeof held !== "object" || held === null) return
      for (const [key, value] of Object.entries(held as Record<string, unknown>)) {
        expect(forbidden.has(key), `${path}.${key} claims verified authority`).toBe(false)
        walk(value, `${path}.${key}`)
      }
    }
    walk({ page, status, probe }, "")
  })
})
