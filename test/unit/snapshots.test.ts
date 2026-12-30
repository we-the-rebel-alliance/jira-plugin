// The two table snapshots: the contract's `table` output in a snapshot envelope, built within its own byte ceiling, and
// read through the alias's own site. A large answer is a shorter table with `truncated: true`, never a refused read.
import { RegisterError } from "@we-the-rebel-alliance/plugin-contract/register"
import { describe, expect, test } from "vitest"
import { tableLimitFor, tableOf } from "../../src/table.ts"
import { FakeJira, NOW, type FakeSite } from "../support/fake-jira.ts"
import { handlerDeps, methodCall, TEST_OPTIONS } from "../support/deps.ts"

interface Snapshot {
  readonly account: string
  readonly data: {
    readonly columns: readonly { key: string; label: string }[]
    readonly rows: readonly Record<string, unknown>[]
    readonly truncated: boolean
    readonly items: readonly Record<string, unknown>[]
    readonly editable: boolean
  }
  readonly asOf: string
  readonly trust: string
}

const refusal = async (promise: Promise<unknown>) => {
  const error = await promise.catch((cause: unknown) => cause)
  expect(error).toBeInstanceOf(RegisterError)
  return error as RegisterError
}

describe("the issues snapshot", () => {
  test("answers the contract's table for the person's work items, newest update first", async () => {
    const { handlers, fake } = handlerDeps()
    const answer = (await handlers.issues_read.run({ source: "issues" }, methodCall("work"))) as Snapshot
    expect(answer.account).toBe("work")
    expect(answer.asOf).toBe(new Date(NOW).toISOString())
    expect(answer.trust).toBe("untrusted")
    expect(answer.data.columns.map((column) => column.key)).toEqual(["key", "summary", "status", "type", "priority", "assignee", "reporter", "updated", "url"])
    expect(answer.data.rows.map((row) => row["key"])).toEqual(["OPS-43", "OPS-42"])
    expect(answer.data.rows[0]).toMatchObject({
      key: "OPS-43",
      summary: "Rehearsal passed",
      status: "Done",
      type: "Story",
      priority: "Medium",
      assignee: "acc-work-kai",
      reporter: "acc-work-ana",
      url: "https://acme-work.atlassian.net/browse/OPS-43",
    })
    expect(answer.data.truncated).toBe(false)
    // One search on the profile's site, and nothing else.
    expect(fake.calls.filter((entry) => entry.tool === "searchJiraIssuesUsingJql").map((entry) => entry.input.cloudId)).toEqual(["11111111-1111-4111-8111-111111111101"])
  })

  test("an account with no site is refused with the option that names one", async () => {
    const { handlers } = handlerDeps(new FakeJira(), { access: "all", accounts: { work: {}, personal: {} } })
    for (const [method, source] of [
      ["issues_read", "issues"],
      ["sprints_read", "sprints"],
      ["boards_read", "boards"],
      ["versions_read", "versions"],
      ["filters_read", "filters"],
    ] as const) {
      const error = await refusal(handlers[method].run({ source }, methodCall("work")))
      expect(error.refusal.code, method).toBe("OPTIONS_INVALID")
      expect(error.refusal.next, method).toContain("options.accounts.work.site")
    }
  })

  test("another source's name is SOURCE_UNKNOWN", async () => {
    const { handlers } = handlerDeps()
    const error = await refusal(handlers.issues_read.run({ source: "sprints" }, methodCall("work")))
    expect(error.refusal.code).toBe("SOURCE_UNKNOWN")
  })
})

describe("the sprints snapshot", () => {
  test("answers every board's sprints, and records the site check and the two reads its source declares", async () => {
    const { handlers, fake } = handlerDeps()
    const answer = (await handlers.sprints_read.run({ source: "sprints" }, methodCall("work"))) as Snapshot
    expect(answer.data.columns.map((column) => column.key)).toEqual(["board", "board_id", "sprint", "sprint_id", "state", "start", "end", "completed"])
    expect(answer.data.rows).toEqual([
      { board: "Ops board", board_id: "7", sprint: "Sprint 42", sprint_id: "101", state: "active", start: "2026-11-18T00:00:00.000Z", end: "2026-12-02T00:00:00.000Z", completed: null },
      { board: "Ops board", board_id: "7", sprint: "Sprint 41", sprint_id: "100", state: "closed", start: "2026-11-04T00:00:00.000Z", end: "2026-11-18T00:00:00.000Z", completed: "2026-11-17T00:00:00.000Z" },
    ])
    expect(fake.calls.map((entry) => entry.tool)).toEqual(["getAccessibleAtlassianResources", "listJiraBoards", "listJiraBoardSprints"])
    const sprintsCall = fake.calls.find((entry) => entry.tool === "listJiraBoardSprints")
    expect(sprintsCall?.input).toEqual({ cloudId: "11111111-1111-4111-8111-111111111101", boardId: 7, state: "all", maxResults: 50 })
  })

  test("scopes boards and sprints to the account's own site, even when two accounts share a board id", async () => {
    const fake = new FakeJira()
    fake.set("personal", {
      person: { accountId: "acc-personal-ana", displayName: "Ana Silva" },
      sites: [{ cloudId: "22222222-2222-4222-8222-222222222201", url: "https://ana-home.atlassian.net", issues: [] }],
      boards: [
        {
          id: 7,
          name: "Home board",
          sprints: [{ id: "700", name: "Home sprint", state: "active", startDate: "2026-11-18T00:00:00.000Z", endDate: "2026-12-02T00:00:00.000Z", completeDate: "" }],
        },
      ],
    })
    const { handlers } = handlerDeps(fake, { access: "all", accounts: { work: { site: "11111111-1111-4111-8111-111111111101" }, personal: { site: "22222222-2222-4222-8222-222222222201" } } })
    const work = (await handlers.sprints_read.run({ source: "sprints" }, methodCall("work"))) as Snapshot
    const personal = (await handlers.sprints_read.run({ source: "sprints" }, methodCall("personal"))) as Snapshot
    expect(work.data.rows.map((row) => row["board"])).toEqual(["Ops board", "Ops board"])
    expect(personal.data.rows.map((row) => row)).toEqual([
      { board: "Home board", board_id: "7", sprint: "Home sprint", sprint_id: "700", state: "active", start: "2026-11-18T00:00:00.000Z", end: "2026-12-02T00:00:00.000Z", completed: null },
    ])
    const calls = fake.calls.filter((entry) => entry.tool === "listJiraBoards")
    expect(calls.map((entry) => entry.input.cloudId)).toEqual(["11111111-1111-4111-8111-111111111101", "22222222-2222-4222-8222-222222222201"])
  })

  test("reads past ten boards as a truncated sample without following pages, keeping every sprint state", async () => {
    const fake = new FakeJira()
    const account = (fake as unknown as { accounts: Record<string, { person: unknown; sites: FakeSite[]; boards?: unknown[] }> }).accounts["work"]
    if (account === undefined) throw new Error("the fake has no work account")
    account.boards = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      name: `Board ${index + 1}`,
      sprints: [{ id: String(index + 1), name: `Sprint ${index + 1}`, state: index === 0 ? "future" : "active", startDate: "", endDate: "", completeDate: "" }],
    }))
    const { handlers, fake: same } = handlerDeps(fake)
    const answer = (await handlers.sprints_read.run({ source: "sprints" }, methodCall("work"))) as Snapshot
    expect(answer.data.truncated).toBe(true)
    expect(answer.data.rows.map((row) => row["board_id"])).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"])
    expect(same.calls.filter((entry) => entry.tool === "listJiraBoardSprints")).toHaveLength(10)
  })
})

describe("the boards, versions and filters snapshots", () => {
  test("boards_read answers the visible boards as a table and checks the site", async () => {
    const { handlers, fake } = handlerDeps()
    const answer = (await handlers.boards_read.run({ source: "boards" }, methodCall("work"))) as Snapshot
    expect(answer.account).toBe("work")
    expect(answer.asOf).toBe(new Date(NOW).toISOString())
    expect(answer.trust).toBe("untrusted")
    if (!("columns" in answer.data)) throw new Error("boards_read did not answer a table")
    expect(answer.data.columns.map((column) => column.key)).toEqual(["id", "name", "type", "project"])
    expect(answer.data.rows).toEqual([{ id: "7", name: "Ops board", type: "scrum", project: null }])
    expect(fake.calls.map((entry) => entry.tool)).toEqual(["getAccessibleAtlassianResources", "listJiraBoards"])
    const error = await refusal(handlers.boards_read.run({ source: "versions" }, methodCall("work")))
    expect(error.refusal.code).toBe("SOURCE_UNKNOWN")
  })

  test("versions_read answers project versions as a table across the site's projects", async () => {
    const { handlers, fake } = handlerDeps()
    const answer = (await handlers.versions_read.run({ source: "versions" }, methodCall("work"))) as Snapshot
    if (!("columns" in answer.data)) throw new Error("versions_read did not answer a table")
    expect(answer.data.columns.map((column) => column.key)).toEqual(["project", "id", "name", "released", "archived", "release_date"])
    expect(answer.data.rows).toEqual([
      { project: "OPS", id: "OPS-v1", name: "1.0.0", released: "true", archived: "false", release_date: "2026-11-01" },
      { project: "OPS", id: "OPS-v2", name: "1.1.0", released: "false", archived: "false", release_date: "2026-12-01" },
    ])
    expect(fake.calls.map((entry) => entry.tool)).toEqual(["getAccessibleAtlassianResources", "listJiraProjects", "getJiraProjectVersions"])
    expect(fake.calls.find((entry) => entry.tool === "getJiraProjectVersions")?.input).toEqual({
      cloudId: "11111111-1111-4111-8111-111111111101",
      projectIdOrKey: "OPS",
      maxResults: 50,
    })
  })

  test("filters_read answers the contract's list output and refuses another source name", async () => {
    const { handlers, fake } = handlerDeps()
    const answer = (await handlers.filters_read.run({ source: "filters" }, methodCall("work"))) as Snapshot
    expect(answer.account).toBe("work")
    expect(answer.asOf).toBe(new Date(NOW).toISOString())
    expect(answer.trust).toBe("untrusted")
    expect(answer.data).toEqual({
      items: [{ id: "10001", text: "My open issues", note: "assignee = currentUser() AND statusCategory != Done" }],
      editable: false,
    })
    expect(fake.calls.map((entry) => entry.tool)).toEqual(["getAccessibleAtlassianResources", "listJiraFilters"])
    const error = await refusal(handlers.filters_read.run({ source: "boards" }, methodCall("work")))
    expect(error.refusal.code).toBe("SOURCE_UNKNOWN")
  })

  test("a malformed answer from a new snapshot tool is UNAVAILABLE", async () => {
    const { deps } = handlerDeps()
    const base = deps.provider
    const handlersWith = (await import("../../src/handlers/index.ts")).createHandlers({
      ...deps,
      provider: { ...base, call: async (alias, tool, input, context) => (tool === "listJiraFilters" ? { data: { nope: true } } : base.call(alias, tool, input, context)) },
    })
    const error = await handlersWith.filters_read.run({ source: "filters" }, methodCall("work")).catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(RegisterError)
    expect((error as RegisterError).refusal.code).toBe("UNAVAILABLE")
  })
})

describe("the site boundary for snapshots", () => {
  test("a configured site that is another Atlassian product is refused before any Jira read", async () => {
    const fake = new FakeJira()
    const ana = { accountId: "acc-work-ana", displayName: "Ana Silva" }
    fake.set("work", {
      person: ana,
      sites: [{ cloudId: "11111111-1111-4111-8111-111111111101", url: "https://acme-work.atlassian.net", products: ["confluence"], issues: [] }],
    })
    const { handlers } = handlerDeps(fake)
    for (const [method, source] of [
      ["issues_read", "issues"],
      ["sprints_read", "sprints"],
      ["boards_read", "boards"],
      ["versions_read", "versions"],
      ["filters_read", "filters"],
    ] as const) {
      const error = await refusal(handlers[method].run({ source }, methodCall("work")))
      expect(error.refusal.code, method).toBe("OPTIONS_INVALID")
      expect(error.refusal.message, method).toContain("not a Jira site")
    }
    expect(fake.calls.map((entry) => entry.tool)).toEqual(Array.from({ length: 5 }, () => "getAccessibleAtlassianResources"))
  })
})

describe("the issues snapshot's link and screening", () => {
  test("uses the site's real address for the link, and drops a row that carries a secret", async () => {
    const fake = new FakeJira()
    const ana = { accountId: "acc-work-ana", displayName: "Ana Silva" }
    const kai = { accountId: "acc-work-kai", displayName: "Kai Mensah" }
    const base = { updated: "2026-11-25T10:00:00.000+0000", status: "To Do", category: "To Do", type: "Task", priority: "Low", assignee: ana, reporter: kai }
    const site: FakeSite = {
      cloudId: "11111111-1111-4111-8111-111111111101",
      url: "https://real-work.atlassian.net",
      issues: [
        { ...base, id: "1", key: "OPS-1", summary: "Clean" },
        { ...base, id: "2", key: "OPS-2", summary: "A leak: password: hunter2hunter2" },
      ],
    }
    fake.set("work", { person: ana, sites: [site] })
    const { handlers } = handlerDeps(fake)
    const answer = (await handlers.issues_read.run({ source: "issues" }, methodCall("work"))) as Snapshot
    expect(answer.data.rows.map((row) => row["key"])).toEqual(["OPS-1"])
    expect(answer.data.rows[0]?.["url"]).toBe("https://real-work.atlassian.net/browse/OPS-1")
  })
})

describe("the sprints snapshot's board handling", () => {
  const ana = { accountId: "acc-work-ana", displayName: "Ana Silva" }

  test("skips a Kanban board and keeps the Scrum boards' sprints", async () => {
    // The fixture's work account sees one Scrum board with two sprints; a Kanban board is added beside it.
    const fake = new FakeJira()
    const account = (fake as unknown as { accounts: Record<string, { person: typeof ana; sites: FakeSite[]; boards?: unknown[] }> }).accounts["work"]
    if (account === undefined) throw new Error("the fake has no work account")
    account.boards = [
      ...(account.boards ?? []),
      { id: 9, name: "Ops Kanban", type: "kanban", sprints: [] },
    ]
    const { handlers } = handlerDeps(fake)
    const answer = (await handlers.sprints_read.run({ source: "sprints" }, methodCall("work"))) as Snapshot
    expect(answer.data.rows.map((row) => row["board"])).toEqual(["Ops board", "Ops board"])
  })

  test("a malformed boards answer is UNAVAILABLE, rather than an empty table", async () => {
    const { deps } = handlerDeps()
    const base = deps.provider
    const handlersWith = (await import("../../src/handlers/index.ts")).createHandlers({
      ...deps,
      provider: { ...base, call: async (alias, tool, input, context) => (tool === "listJiraBoards" ? { data: { nope: true } } : base.call(alias, tool, input, context)) },
    })
    const error = await handlersWith.sprints_read.run({ source: "sprints" }, methodCall("work")).catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(RegisterError)
    expect((error as RegisterError).refusal.code).toBe("UNAVAILABLE")
  })

  test("upstream 503 failure from listJiraBoardSprints is NOT swallowed as an empty table", async () => {
    const { deps } = handlerDeps()
    const base = deps.provider
    const { ProviderError } = await import("../../src/provider/atlassian.ts")
    const handlersWith = (await import("../../src/handlers/index.ts")).createHandlers({
      ...deps,
      provider: {
        ...base,
        call: async (alias, tool, input, context) => {
          if (tool === "listJiraBoardSprints") {
            throw new ProviderError("UNAVAILABLE", "Atlassian's listJiraBoardSprints failed: 503 Service Unavailable", "Try again.")
          }
          return base.call(alias, tool, input, context)
        },
      },
    })
    const error = await handlersWith.sprints_read.run({ source: "sprints" }, methodCall("work")).catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(RegisterError)
    expect((error as RegisterError).refusal.code).toBe("UNAVAILABLE")
  })

  test("listJiraBoardSprints checks error.what (not next) when skipping unsupported Kanban boards", async () => {
    const { deps } = handlerDeps()
    const base = deps.provider
    const { ProviderError } = await import("../../src/provider/atlassian.ts")

    const nextMentionsKanban = (await import("../../src/handlers/index.ts")).createHandlers({
      ...deps,
      provider: {
        ...base,
        call: async (alias, tool, input, context) => {
          if (tool === "listJiraBoardSprints") {
            throw new ProviderError("UNAVAILABLE", "Atlassian's listJiraBoardSprints failed: 503 Service Unavailable", "Try again unless the board is kanban.")
          }
          return base.call(alias, tool, input, context)
        },
      },
    })
    const error = await nextMentionsKanban.sprints_read.run({ source: "sprints" }, methodCall("work")).catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(RegisterError)
    expect((error as RegisterError).refusal.code).toBe("UNAVAILABLE")

    const whatMentionsKanban = (await import("../../src/handlers/index.ts")).createHandlers({
      ...deps,
      provider: {
        ...base,
        call: async (alias, tool, input, context) => {
          if (tool === "listJiraBoardSprints") {
            throw new ProviderError("UNAVAILABLE", "Atlassian's listJiraBoardSprints failed: Board does not support sprints", "Try again.")
          }
          return base.call(alias, tool, input, context)
        },
      },
    })
    const skipped = (await whatMentionsKanban.sprints_read.run({ source: "sprints" }, methodCall("work"))) as Snapshot
    expect(skipped.data.rows).toEqual([])
  })
})

describe("the table builder", () => {
  test("stops at the byte ceiling and says a row was left out", () => {
    const columns = [{ key: "text", label: "Text" }]
    const rows = Array.from({ length: 100 }, (_, index) => ({ text: `${index}`.padStart(200, "x") }))
    const table = tableOf(columns, rows, 2048)
    expect(table.truncated).toBe(true)
    expect(table.rows.length).toBeGreaterThan(0)
    expect(table.rows.length).toBeLessThan(rows.length)
    expect(Buffer.byteLength(JSON.stringify(table))).toBeLessThanOrEqual(2048)
  })

  test("the whole envelope fits the source's maxBytes, not just the table", () => {
    const asOf = new Date(NOW).toISOString()
    const limit = tableLimitFor("work", asOf)
    const rows = Array.from({ length: 200 }, (_, index) => ({ text: "x".repeat(400) + index }))
    const table = tableOf([{ key: "text", label: "Text" }], rows, limit)
    const envelope = JSON.stringify({ account: "work", data: table, asOf, trust: "untrusted" })
    expect(Buffer.byteLength(envelope)).toBeLessThanOrEqual(65536)
    expect(table.truncated).toBe(true)
  })

  test("caps at the schema's 500 rows, and cuts a string cell to 4096 characters", () => {
    const rows = Array.from({ length: 600 }, (_, index) => ({ text: `${index}` }))
    const many = tableOf([{ key: "text", label: "Text" }], rows)
    expect(many.rows.length).toBe(500)
    expect(many.truncated).toBe(true)
    const long = tableOf([{ key: "text", label: "Text" }], [{ text: "y".repeat(9000) }])
    const [first] = long.rows
    const cell = first?.["text"]
    expect(typeof cell).toBe("string")
    expect(String(cell).length).toBe(4096)
  })

  test("a cell the row names as undefined reads as null, and one it omits is left out", () => {
    const table = tableOf([{ key: "a", label: "A" }, { key: "b", label: "B" }], [{ a: "one", b: undefined }, { a: "two" }])
    expect(table.rows).toEqual([{ a: "one", b: null }, { a: "two" }])
    expect(table.truncated).toBe(false)
  })
})

test("the snapshots take the account alias and no site input of their own", async () => {
  const { handlers } = handlerDeps(new FakeJira(), TEST_OPTIONS)
  for (const handler of [handlers.issues_read, handlers.sprints_read, handlers.boards_read, handlers.versions_read, handlers.filters_read]) {
    const properties = (handler.input as { properties: Record<string, unknown> }).properties
    expect(Object.keys(properties)).toEqual(["source"])
  }
})
