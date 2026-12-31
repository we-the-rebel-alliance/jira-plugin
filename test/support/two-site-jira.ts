// Two synthetic Jira sites that deliberately share the same issue key and account display name, so a test cannot tell
// them apart by a key or a name alone. Every call is counted and transitions mutate the site's issue state.
import { ProviderError, type ExecutorContext, type Provider } from "../../src/provider/atlassian.ts"

export const SITE_A = "11111111-1111-4111-8111-111111111201"
export const SITE_B = "11111111-1111-4111-8111-111111111202"
export const WORK_ANA = { accountId: "acc-work-ana", displayName: "Ana Silva" }
export const OTHER_ANA = { accountId: "acc-other-ana", displayName: "Ana Silva" }

interface Person {
  readonly accountId: string
  readonly displayName: string
}

interface SyntheticIssue {
  readonly id: string
  readonly key: string
  readonly summary: string
  updated: string
  status: string
  category: string
  readonly type: string
  readonly priority: string
  readonly assignee: Person
  readonly reporter: Person
}

interface SyntheticSite {
  readonly cloudId: string
  readonly url: string
  readonly issues: SyntheticIssue[]
}

interface SyntheticAccount {
  person: Person
  sites: SyntheticSite[]
}

interface SyntheticTransition {
  readonly alias: string
  readonly cloudId: string
  readonly issue: string
  readonly status: string
  readonly updated: string
}

const TWO_SITE_TOOLS = [
  "atlassianUserInfo",
  "getAccessibleAtlassianResources",
  "getJiraIssue",
  "searchJiraIssuesUsingJql",
  "transitionJiraIssue",
] as const

const serverFor = (alias: string) => (alias === "default" ? "jira" : `jira-${alias}`)
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const jiraTime = (ms: number) => new Date(ms).toISOString().replace(/Z$/, "+0000")
const epoch = (value: string) => Date.parse(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"))

const issueOf = (updated: number, person: Person): SyntheticIssue => ({
  id: "2042",
  key: "OPS-42",
  summary: "Queue migration notes",
  updated: jiraTime(updated),
  status: "To Do",
  category: "To Do",
  type: "Task",
  priority: "High",
  assignee: person,
  reporter: person,
})

/** The two sites and their issue as Atlassian's search answers them. */
function issueJson(issue: SyntheticIssue) {
  return {
    id: issue.id,
    key: issue.key,
    fields: {
      summary: issue.summary,
      updated: issue.updated,
      status: { name: issue.status, statusCategory: { name: issue.category } },
      issuetype: { name: issue.type },
      priority: { name: issue.priority },
      assignee: { accountId: issue.assignee.accountId, displayName: issue.assignee.displayName },
      reporter: { accountId: issue.reporter.accountId, displayName: issue.reporter.displayName },
    },
  }
}

/** A counted synthetic provider for the two-site transition, refusal, replay and cursor scenarios. */
export class TwoSiteJira {
  readonly calls: { alias: string; tool: string; input: Readonly<Record<string, unknown>> }[] = []
  readonly transitions: SyntheticTransition[] = []
  private accounts: Record<string, SyntheticAccount>
  private statuses: Record<string, "connected" | "needs_auth"> = {}
  private readonly startedAt = Date.now()

  constructor() {
    const initial = this.startedAt - 10 * 60_000
    this.accounts = {
      work: {
        person: WORK_ANA,
        sites: [
          { cloudId: SITE_A, url: "https://alpha-work.atlassian.net", issues: [issueOf(initial, WORK_ANA)] },
          { cloudId: SITE_B, url: "https://beta-work.atlassian.net", issues: [issueOf(initial + 1000, WORK_ANA)] },
        ],
      },
    }
  }

  /** Replace one alias's signed-in person and reached sites, as a re-sign-in or a site change would. */
  set(alias: string, account: { readonly person: Person; readonly sites: readonly SyntheticSite[] }): void {
    this.accounts = { ...this.accounts, [alias]: clone(account) as SyntheticAccount }
  }

  /** Mark one alias's sign-in as expired; its server then lists no tools and answers needs_auth. */
  expire(alias: string): void {
    this.statuses = { ...this.statuses, [alias]: "needs_auth" }
  }

  /** Read one issue's current status and timestamp on one alias's site. */
  issue(alias: string, cloudId: string, key = "OPS-42"): SyntheticIssue {
    const site = this.accounts[alias]?.sites.find((entry) => entry.cloudId === cloudId)
    const issue = site?.issues.find((entry) => entry.key === key)
    if (issue === undefined) throw new Error(`the synthetic fixture has no issue ${key} on ${cloudId} for ${alias}`)
    return clone(issue)
  }

  /** The settled-end update stamp a transition writes, after the first cursor's watermark and inside the next poll. */
  private transitionedAt(): number {
    return Date.now() - 5 * 60_000
  }

  call(alias: string, tool: string, input: Readonly<Record<string, unknown>>): unknown {
    this.calls.push({ alias, tool, input: clone(input as Record<string, unknown>) })
    const account = this.accounts[alias]
    if (account === undefined) throw new Error(`the synthetic fixture has no account ${alias}`)
    if (tool === "atlassianUserInfo") return { data: { accountId: account.person.accountId, displayName: account.person.displayName } }
    if (tool === "getAccessibleAtlassianResources") {
      return {
        data: {
          resources: account.sites.map((site) => ({
            id: site.cloudId,
            url: site.url,
            name: site.cloudId,
            products: [{ id: "jira" }],
          })),
        },
      }
    }
    if (tool === "getJiraIssue") {
      const site = account.sites.find((entry) => entry.cloudId === input.cloudId)
      const issue = site?.issues.find((entry) => entry.key === input.issueIdOrKey)
      if (issue === undefined) throw new Error(`the synthetic fixture has no issue ${String(input.issueIdOrKey)} on ${String(input.cloudId)}`)
      return { data: issueJson(issue) }
    }
    if (tool === "searchJiraIssuesUsingJql") return this.search(account, input)
    if (tool === "transitionJiraIssue") return this.transition(alias, account, input)
    throw new Error(`the synthetic fixture has no tool ${tool}`)
  }

  private transition(alias: string, account: SyntheticAccount, input: Readonly<Record<string, unknown>>): unknown {
    const cloudId = String(input.cloudId ?? "")
    const key = String(input.issueIdOrKey ?? "")
    const site = account.sites.find((entry) => entry.cloudId === cloudId)
    const issue = site?.issues.find((entry) => entry.key === key)
    const target = input.targetStatus as { name?: unknown } | undefined
    const transition = input.transition as { name?: unknown } | undefined
    const name = typeof target?.name === "string" ? target.name : typeof transition?.name === "string" ? transition.name : "In Progress"
    const updated = jiraTime(this.transitionedAt())
    this.transitions.push({ alias, cloudId, issue: key, status: name, updated })
    if (site === undefined || issue === undefined) throw new Error(`the synthetic fixture has no issue ${key} on ${cloudId}`)
    issue.status = name
    issue.category = name
    issue.updated = updated
    return { data: { key, status: name } }
  }

  private search(account: SyntheticAccount, input: Readonly<Record<string, unknown>>) {
    const cloudId = String(input.cloudId ?? "")
    const site = account.sites.find((entry) => entry.cloudId === cloudId)
    if (site === undefined) throw new Error(`the synthetic fixture has no site ${cloudId}`)
    const jql = String(input.jql ?? "")
    const window = /updated >= "-(\d+)m"/.exec(jql)
    if (window === null) throw new Error(`the synthetic fixture cannot read the JQL ${jql}`)
    const from = Date.now() - Number(window[1]) * 60_000
    const matched = site.issues
      .filter((issue) => {
        const involved = issue.assignee.accountId === account.person.accountId || issue.reporter.accountId === account.person.accountId
        return involved && epoch(issue.updated) >= from
      })
      .sort((left, right) => epoch(left.updated) - epoch(right.updated) || left.key.localeCompare(right.key))
    return { data: { issues: matched.map(issueJson), isLast: true } }
  }

  /** The MCP server list the host sees: expired aliases answer needs_auth. */
  mcpList() {
    return {
      data: Object.keys(this.accounts).map((alias) => {
        const status = this.statuses[alias] ?? "connected"
        return {
          name: serverFor(alias),
          status: status === "needs_auth" ? { status, error: "the synthetic sign-in expired" } : { status },
        }
      }),
    }
  }

  /** Vendor tool executors for the connected aliases only; an expired alias lists no tools. */
  executors(): { id: string; execute: (input: unknown, context: ExecutorContext) => Promise<unknown> }[] {
    return Object.keys(this.accounts).flatMap((alias) =>
      (this.statuses[alias] ?? "connected") !== "connected"
        ? []
        : TWO_SITE_TOOLS.map((tool) => ({
            id: `${serverFor(alias)}_${tool}`,
            execute: async (input: unknown) => ({ output: this.call(alias, tool, (input ?? {}) as Record<string, unknown>) }),
          })),
    )
  }

  /** A provider over the synthetic boundary, for handler-level tests. */
  provider(): Provider {
    return {
      call: async (alias, tool, input) => this.call(alias, tool, input),
      available: async (alias, tool) => {
        if (this.accounts[alias] === undefined) throw new ProviderError("UNAVAILABLE", `The synthetic fixture has no account ${alias}`, "Use a configured alias.")
        if ((this.statuses[alias] ?? "connected") !== "connected") {
          throw new ProviderError("NEEDS_SIGN_IN", `The ${serverFor(alias)} MCP server needs a sign-in before ${tool} can run`, `Open /mcps, choose ${serverFor(alias)} and sign in.`)
        }
        if (!(TWO_SITE_TOOLS as readonly string[]).includes(tool)) {
          throw new ProviderError("UNAVAILABLE", `Atlassian's ${tool} is not available for ${alias}`, "Use a tool the synthetic fixture serves.")
        }
      },
    }
  }
}
