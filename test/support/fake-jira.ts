// A faithful fake of the Atlassian MCP boundary the provider calls: one tool executor per alias and vendor tool, the
// tools the plugin's own methods use, JQL's minute window, and pagination. People, sites and issues are invented.
import { ProviderError, type ExecutorContext, type Provider } from "../../src/provider/atlassian.ts"

export const NOW = Date.parse("2026-11-25T12:00:00.000Z")

interface FakePerson {
  readonly accountId: string
  readonly displayName: string
}

interface FakeIssue {
  readonly id: string
  readonly key: string
  readonly summary: string
  /** Jira's own timestamp shape, which `jiraTime` normalises. */
  readonly updated: string
  readonly status: string
  readonly category: string
  readonly type: string
  readonly priority: string
  readonly assignee: FakePerson
  readonly reporter: FakePerson
}

interface FakeVersion {
  readonly id: string
  readonly name: string
  readonly released: boolean
  readonly archived?: boolean
  readonly releaseDate?: string
  readonly startDate?: string
}

interface FakeProject {
  readonly id?: string
  readonly key: string
  readonly name: string
  readonly versions?: readonly FakeVersion[]
}

interface FakeFilter {
  readonly id: string
  readonly name: string
  readonly jql?: string
}

export interface FakeSite {
  readonly cloudId: string
  readonly url: string
  /** The Atlassian products the resource lists; Jira alone when both products and scopes are omitted. */
  readonly products?: readonly string[]
  /** The OAuth scopes the resource lists; omitted when the fake uses products alone. */
  readonly scopes?: readonly string[]
  readonly issues: readonly FakeIssue[]
  readonly projects?: readonly FakeProject[]
  readonly filters?: readonly FakeFilter[]
}

interface FakeSprint {
  readonly id: string
  readonly name: string
  readonly state: string
  readonly startDate: string
  readonly endDate: string
  readonly completeDate: string
}

interface FakeBoard {
  readonly id: number
  readonly name: string
  /** `scrum` or `kanban`; a Kanban board holds no sprints. */
  readonly type?: string
  readonly sprints: readonly FakeSprint[]
}

interface FakeAccount {
  readonly person: FakePerson
  readonly sites: readonly FakeSite[]
  /** The boards the account sees on its first site, for the sprints snapshot. */
  readonly boards?: readonly FakeBoard[]
}

const ana = { accountId: "acc-work-ana", displayName: "Ana Silva" }
const kai = { accountId: "acc-work-kai", displayName: "Kai Mensah" }
const anaHome = { accountId: "acc-personal-ana", displayName: "Ana Silva" }
const rowan = { accountId: "acc-personal-rowan", displayName: "Rowan Vale" }

/** The synthetic accounts the conformance fixture records. */
const FIXTURE_ACCOUNTS: Readonly<Record<string, FakeAccount>> = {
  work: {
    person: ana,
    sites: [
      {
        cloudId: "11111111-1111-4111-8111-111111111101",
        url: "https://acme-work.atlassian.net",
        issues: [
          {
            id: "1042",
            key: "OPS-42",
            summary: "Queue migration notes",
            updated: "2026-11-25T09:00:00.000+0000",
            status: "In Progress",
            category: "In Progress",
            type: "Task",
            priority: "High",
            assignee: ana,
            reporter: kai,
          },
          {
            id: "1043",
            key: "OPS-43",
            summary: "Rehearsal passed",
            updated: "2026-11-25T10:30:00.000+0000",
            status: "Done",
            category: "Done",
            type: "Story",
            priority: "Medium",
            assignee: kai,
            reporter: ana,
          },
        ],
      },
      {
        cloudId: "11111111-1111-4111-8111-111111111102",
        url: "https://ops-work.atlassian.net",
        issues: [
          {
            id: "1044",
            key: "OPS-44",
            summary: "Handover",
            updated: "2026-11-25T10:00:00.000+0000",
            status: "To Do",
            category: "To Do",
            type: "Bug",
            priority: "Low",
            assignee: ana,
            reporter: ana,
          },
        ],
      },
    ],
    boards: [
      {
        id: 7,
        name: "Ops board",
        type: "scrum",
        sprints: [
          { id: "101", name: "Sprint 42", state: "active", startDate: "2026-11-18T00:00:00.000Z", endDate: "2026-12-02T00:00:00.000Z", completeDate: "" },
          { id: "100", name: "Sprint 41", state: "closed", startDate: "2026-11-04T00:00:00.000Z", endDate: "2026-11-18T00:00:00.000Z", completeDate: "2026-11-17T00:00:00.000Z" },
        ],
      },
    ],
  },
  personal: {
    person: anaHome,
    sites: [
      {
        cloudId: "22222222-2222-4222-8222-222222222201",
        url: "https://ana-home.atlassian.net",
        issues: [
          {
            id: "7007",
            key: "HOME-7",
            summary: "Weekend",
            updated: "2026-11-24T18:00:00.000+0000",
            status: "To Do",
            category: "To Do",
            type: "Task",
            priority: "Low",
            assignee: anaHome,
            reporter: rowan,
          },
        ],
      },
    ],
  },
}

const epoch = (value: string) => Date.parse(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"))
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** The vendor's server name for an alias, as contract §3 derives it. */
const serverFor = (alias: string) => (alias === "default" ? "jira" : `jira-${alias}`)

/** Every vendor tool the plugin calls, in the order its own methods and actions use them. */
const TOOLS = [
  "atlassianUserInfo",
  "getAccessibleAtlassianResources",
  "getJiraIssue",
  "searchJiraIssuesUsingJql",
  "listJiraBoards",
  "listJiraBoardSprints",
  "listJiraProjects",
  "getJiraProjectVersions",
  "listJiraFilters",
  "addOrEditJiraIssueComment",
  "createJiraIssue",
  "editJiraIssue",
  "transitionJiraIssue",
  "addOrEditJiraIssueWorklog",
  "createJiraIssueLink",
  "watchJiraIssue",
  "deleteJiraIssue",
  "manageJiraSprint",
  "manageJiraProjectVersion",
] as const

/** One issue as Atlassian's search answers it. */
function issueJson(issue: FakeIssue) {
  return {
    id: issue.id,
    key: issue.key,
    fields: {
      summary: issue.summary,
      description: "Internal notes stay out of events and tables.",
      updated: issue.updated,
      status: { name: issue.status, statusCategory: { name: issue.category } },
      issuetype: { name: issue.type },
      priority: { name: issue.priority },
      assignee: { accountId: issue.assignee.accountId },
      reporter: { accountId: issue.reporter.accountId },
    },
  }
}

const projectKeyOf = (key: string): string => key.split("-")[0] ?? key

/** The projects a site carries: its declared ones, or one derived from its issues. */
function projectsOf(site: FakeSite): FakeProject[] {
  if (site.projects !== undefined) return [...site.projects]
  const keys = [...new Set(site.issues.map((issue) => projectKeyOf(issue.key)).filter((key) => key !== ""))]
  return keys.map((key) => ({
    id: key === "OPS" ? "10001" : key === "HOME" ? "10002" : key,
    key,
    name: key,
    versions: [
      { id: `${key}-v1`, name: "1.0.0", released: true, archived: false, releaseDate: "2026-11-01", startDate: "2026-10-01" },
      { id: `${key}-v2`, name: "1.1.0", released: false, archived: false, releaseDate: "2026-12-01", startDate: "2026-11-15" },
    ],
  }))
}

const DEFAULT_FILTERS: readonly FakeFilter[] = [{ id: "10001", name: "My open issues", jql: "assignee = currentUser() AND statusCategory != Done" }]

export class FakeJira {
  readonly calls: { alias: string; tool: string; input: Readonly<Record<string, unknown>> }[] = []
  private accounts: Record<string, FakeAccount>

  constructor(accounts: Readonly<Record<string, FakeAccount>> = FIXTURE_ACCOUNTS) {
    this.accounts = clone(accounts)
  }

  /** Replace one account's issues, for a test that needs a burst, a secret or two updates in one second. */
  set(alias: string, account: FakeAccount): void {
    this.accounts = { ...this.accounts, [alias]: clone(account) }
  }

  call(alias: string, tool: string, input: Readonly<Record<string, unknown>>): unknown {
    this.calls.push({ alias, tool, input })
    const account = this.accounts[alias]
    if (account === undefined) throw new Error(`the fake has no account ${alias}`)
    if (tool === "atlassianUserInfo") return { data: { accountId: account.person.accountId, displayName: account.person.displayName } }
    if (tool === "getAccessibleAtlassianResources") {
      return {
        data: {
          resources: account.sites.map((site) => ({
            id: site.cloudId,
            url: site.url,
            name: site.cloudId,
            ...(site.products === undefined && site.scopes === undefined ? { products: [{ id: "jira" }] } : {}),
            ...(site.products === undefined ? {} : { products: site.products.map((id) => ({ id })) }),
            ...(site.scopes === undefined ? {} : { scopes: [...site.scopes] }),
          })),
        },
      }
    }
    if (tool === "getJiraIssue") {
      const site = account.sites.find((entry) => entry.cloudId === input.cloudId)
      if (site === undefined) throw new Error(`the fake has no site ${String(input.cloudId)} for this account`)
      const issue = site.issues.find((entry) => entry.key === input.issueIdOrKey)
      if (issue === undefined) throw new Error(`the fake has no issue ${String(input.issueIdOrKey)} on ${site.cloudId}`)
      return { data: issueJson(issue) }
    }
    if (tool === "searchJiraIssuesUsingJql") return this.search(account, input)
    if (tool === "listJiraBoards") {
      const all = account.boards ?? []
      const max = typeof input.maxResults === "number" && input.maxResults > 0 ? input.maxResults : all.length
      const start = typeof input.nextPageToken === "string" ? Number(input.nextPageToken) : 0
      const page = all.slice(start, start + max)
      const more = start + page.length < all.length
      return {
        data: {
          values: page.map((board) => ({ id: board.id, name: board.name, ...(board.type === undefined ? {} : { type: board.type }) })),
          ...(more ? { nextPageToken: String(start + page.length), isLast: false } : { isLast: true }),
        },
      }
    }
    if (tool === "listJiraBoardSprints") {
      const board = (account.boards ?? []).find((entry) => entry.id === Number(input.boardId))
      if (board === undefined) throw new Error(`the fake has no board ${String(input.boardId)}`)
      const state = typeof input.state === "string" ? input.state.toLowerCase() : "all"
      if (state !== "all" && state !== "active" && state !== "future" && state !== "closed") throw new Error(`the fake does not know the sprint state ${state}`)
      const matched = board.sprints.filter((sprint) => state === "all" || sprint.state.toLowerCase() === state)
      const max = typeof input.maxResults === "number" && input.maxResults > 0 ? input.maxResults : matched.length
      const page = matched.slice(0, max)
      const more = page.length < matched.length
      return {
        data: {
          values: page.map((sprint) => ({ ...sprint, completeDate: sprint.completeDate === "" ? undefined : sprint.completeDate })),
          ...(more ? { nextPageToken: String(page.length), isLast: false } : { isLast: true }),
        },
      }
    }
    if (tool === "listJiraProjects") {
      const site = account.sites.find((entry) => entry.cloudId === input.cloudId)
      if (site === undefined) throw new Error(`the fake has no site ${String(input.cloudId)} for this account`)
      const all = projectsOf(site)
      return { data: { values: all.map((project) => ({ id: project.id ?? project.key, key: project.key, name: project.name })), isLast: true } }
    }
    if (tool === "getJiraProjectVersions") {
      const site = account.sites.find((entry) => entry.cloudId === input.cloudId)
      if (site === undefined) throw new Error(`the fake has no site ${String(input.cloudId)} for this account`)
      if (input.versionId !== undefined) throw new Error("the fake reads versions by project only")
      const project = projectsOf(site).find((entry) => entry.key === input.projectIdOrKey || entry.id === input.projectIdOrKey)
      if (project === undefined) throw new Error(`the fake has no project ${String(input.projectIdOrKey)}`)
      const versions = project.versions ?? []
      return { data: { values: versions, isLast: true } }
    }
    if (tool === "listJiraFilters") {
      const site = account.sites.find((entry) => entry.cloudId === input.cloudId)
      if (site === undefined) throw new Error(`the fake has no site ${String(input.cloudId)} for this account`)
      const filters = site.filters ?? DEFAULT_FILTERS
      return { data: { values: filters, isLast: true } }
    }
    return this.write(tool, input)
  }

  /** The eight write tools the actions run: each answers the shape Atlassian's own tool answers, and records nothing. */
  private write(tool: string, input: Readonly<Record<string, unknown>>): unknown {
    const issue = String(input.issueIdOrKey ?? input.inwardIssue ?? "")
    if (tool === "addOrEditJiraIssueComment") return { data: { id: input.commentId ?? "9001", body: input.commentBody } }
    if (tool === "createJiraIssue") return { data: { id: "1100", key: `${String(input.projectKey)}-45`, self: "https://acme-work.atlassian.net/rest/api/3/issue/1100" } }
    if (tool === "editJiraIssue") return { data: { key: issue, updated: "2026-11-25T12:00:00.000+0000" } }
    if (tool === "transitionJiraIssue") return { data: { key: issue, status: "In Progress" } }
    if (tool === "addOrEditJiraIssueWorklog") return { data: { id: "8001", timeSpent: input.timeSpent } }
    if (tool === "createJiraIssueLink") return { data: { linkType: input.linkType, inward: input.inwardIssue, outward: input.outwardIssue } }
    if (tool === "watchJiraIssue") return { data: { key: issue, watching: input.action !== "unwatch" } }
    if (tool === "deleteJiraIssue") return { data: { key: issue, deleted: true } }
    if (tool === "manageJiraSprint") return { data: { id: input.sprintId ?? 201, name: input.name, action: input.action } }
    if (tool === "manageJiraProjectVersion") return { data: { id: "20003", name: input.name, action: input.action } }
    throw new Error(`the fake has no tool ${tool}`)
  }

  private search(account: FakeAccount, input: Readonly<Record<string, unknown>>) {
    const cloudId = String(input.cloudId ?? "")
    const site = account.sites.find((entry) => entry.cloudId === cloudId)
    if (site === undefined) throw new Error(`the fake has no site ${cloudId} for this account`)
    const jql = String(input.jql ?? "")
    const window = /updated >= "-(\d+)m"/.exec(jql)
    if (window === null && /assignee = currentUser\(\)/i.test(jql) === false) {
      throw new Error(`the fake cannot read the JQL ${jql}`)
    }
    const matched = site.issues
      .filter((issue) => (window === null ? true : epoch(issue.updated) >= NOW - Number(window[1]) * 60_000))
      .sort((left, right) => (window === null ? epoch(right.updated) - epoch(left.updated) : epoch(left.updated) - epoch(right.updated)) || left.key.localeCompare(right.key))
    const max = typeof input.maxResults === "number" ? input.maxResults : 100
    const start = typeof input.nextPageToken === "string" ? Number(input.nextPageToken) : 0
    const page = matched.slice(start, start + max)
    const more = start + page.length < matched.length
    return {
      data: {
        issues: page.map(issueJson),
        ...(more ? { nextPageToken: String(start + page.length) } : { isLast: true }),
      },
    }
  }

  /** Every vendor tool as OpenCode executors, one server per alias. */
  executors(): { id: string; execute: (input: unknown, context: ExecutorContext) => Promise<unknown> }[] {
    const tools = TOOLS
    return Object.keys(this.accounts).flatMap((alias) =>
      tools.map((tool) => ({
        id: `${serverFor(alias)}_${tool}`,
        execute: async (input: unknown) => ({ output: this.call(alias, tool, (input ?? {}) as Record<string, unknown>) }),
      })),
    )
  }

  /** What `ctx.mcp.list()` answers for these servers: connected unless a test says otherwise. */
  mcpList(statuses: Readonly<Record<string, "connected" | "needs_auth" | "pending" | "disabled" | "failed">> = {}) {
    return {
      data: Object.keys(this.accounts).map((alias) => {
        const status = statuses[alias] ?? "connected"
        const error = "the fake failed"
        return {
          name: serverFor(alias),
          status: status === "failed" ? { status, error } : status === "needs_auth" ? { status, error } : { status },
        }
      }),
    }
  }

  /** The provider the handlers call: one aliased read, answered from the fake boundary. */
  provider(): Provider {
    return {
      call: async (alias, tool, input) => this.call(alias, tool, input),
      available: async (alias, tool) => {
        if (this.accounts[alias] === undefined) throw new ProviderError("UNAVAILABLE", `The fake has no account ${alias}`, "Use a configured alias.")
        if (!(TOOLS as readonly string[]).includes(tool)) {
          throw new ProviderError("UNAVAILABLE", `Atlassian's ${tool} is not available for ${alias}`, "Use a tool the fake serves.")
        }
      },
    }
  }
}
