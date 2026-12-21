// The two snapshot reads: the work items assigned to the signed-in person, and the sprints of the boards they can see.
//
// A snapshot is the latest state, read on demand, and answers the contract's `table` output inside a snapshot envelope:
// `{ account, data, asOf, trust }`. Both reads assert only the vendor tools their source declares, and both stop at the
// source's byte ceiling, so a large answer is a shorter table with `truncated: true`, never a refused read.
import { ProviderError, type Read } from "./atlassian.ts"
import { snapshotSite } from "./sites.ts"
import { ISSUES_SOURCE, SPRINTS_SOURCE } from "../sources.ts"
import { tableOf, type Column, type Table } from "../table.ts"
import { record, text, unwrap } from "../values.ts"

/** The Jira reads behind the two snapshots, by their vendor tool names. */
const SEARCH_TOOL = "searchJiraIssuesUsingJql"
const BOARDS_TOOL = "listJiraBoards"
const SPRINTS_TOOL = "listJiraBoardSprints"

/** The work items one search reads: Jira's own maximum page. */
const ISSUE_PAGE = 100
/** The boards one sprint read walks, and the sprints of each: enough for a dashboard, and bounded. */
const BOARD_PAGE = 50
const BOARD_LIMIT = 10
const SPRINT_PAGE = 50

/** An issue table's columns, in the order a person reads them. */
const ISSUE_COLUMNS: readonly Column[] = [
  { key: "key", label: "Key" },
  { key: "summary", label: "Summary" },
  { key: "status", label: "Status" },
  { key: "type", label: "Type" },
  { key: "priority", label: "Priority" },
  { key: "assignee", label: "Assignee" },
  { key: "reporter", label: "Reporter" },
  { key: "updated", label: "Updated" },
  { key: "url", label: "URL" },
]

/** A sprint table's columns: the board a sprint belongs to, then the sprint's own state. */
const SPRINT_COLUMNS: readonly Column[] = [
  { key: "board", label: "Board" },
  { key: "board_id", label: "Board id" },
  { key: "sprint", label: "Sprint" },
  { key: "sprint_id", label: "Sprint id" },
  { key: "state", label: "State" },
  { key: "start", label: "Start" },
  { key: "end", label: "End" },
  { key: "completed", label: "Completed" },
]

/** The fields an issue row reads, and nothing more. */
const ISSUE_FIELDS = ["summary", "updated", "status", "issuetype", "priority", "assignee", "reporter"]

/** The JQL the issues snapshot runs: the person's own work items, in every state, newest update first. */
const ASSIGNED_JQL = "assignee = currentUser() ORDER BY updated DESC"

/** An event's url is kept only on Atlassian's own cloud hosts: the same host rule as the activity source. */
const CLOUD_HOST = /^[a-z0-9][a-z0-9-]*\.atlassian\.net$/

/** One snapshot's answer: the account, the contract's table, when it was read, and its trust. */
export interface Snapshot {
  readonly account: string
  readonly data: Table
  readonly asOf: string
  readonly trust: "untrusted"
}

/** A named person's label: their display name, or their account id, and never their email address. */
const person = (value: unknown): string | undefined => text(record(value).displayName) ?? text(record(value).accountId) ?? text(record(value).name)

const named = (value: unknown): string | undefined => text(value) ?? text(record(value).name)

/** An id Jira writes as a number or as a string, in one form: `7` and `"7"` read the same. */
const idOf = (value: unknown): string | undefined => text(value) ?? (typeof value === "number" && Number.isFinite(value) ? String(value) : undefined)

/** An array the answer names, under any of `keys`, or an empty list when it names none of them. */
function listOf(answer: unknown, keys: readonly string[]): unknown[] {
  const data = unwrap(answer)
  for (const key of keys) {
    const value = data[key]
    if (Array.isArray(value)) return value
  }
  return []
}

/** Whether a list answer says more pages follow: `isLast` false, or a page token. */
function hasMore(answer: unknown): boolean {
  const data = unwrap(answer)
  return data.isLast === false || text(data.nextPageToken) !== undefined
}

const unreadable = (tool: string, method: string) =>
  new ProviderError(
    "UNAVAILABLE",
    `Atlassian's ${tool} answered in a shape ${method} does not read`,
    `Call ${tool} directly to see Atlassian's answer, and run /jira.`,
  )

/** The input's source name, when it is this read's, or a refusal naming the source it has. */
function sourceOf(input: Readonly<Record<string, unknown>>, expected: string): void {
  const source = input.source
  if (source !== undefined && source !== expected) {
    throw new ProviderError(
      "SOURCE_UNKNOWN",
      `This read answers the source ${JSON.stringify(source)}, and only "${expected}"`,
      `Leave "source" out, or pass "${expected}".`,
    )
  }
}

/** A work item's page on its own site: `https://<cloud id>.atlassian.net/browse/<key>`, the source's `urlHosts`. */
function issueUrl(cloudId: string, key: string | undefined): string | undefined {
  if (key === undefined) return undefined
  return CLOUD_HOST.test(`${cloudId}.atlassian.net`) ? `https://${cloudId}.atlassian.net/browse/${key}` : undefined
}

/**
 * The work items assigned to the signed-in person, on the account's site, in every state, newest update first, as a
 * table. The first page only: `truncated` is true when Jira says another page follows.
 */
export async function readIssues(
  read: Read,
  alias: string,
  input: Readonly<Record<string, unknown>>,
  now: number,
  profileSite: string | undefined,
): Promise<Snapshot> {
  sourceOf(input, ISSUES_SOURCE)
  const cloudId = snapshotSite(alias, profileSite)
  const answer = await read(SEARCH_TOOL, {
    cloudId,
    jql: ASSIGNED_JQL,
    maxResults: ISSUE_PAGE,
    fields: ISSUE_FIELDS,
    view: "evidence",
  })
  const issues = unwrap(answer).issues
  if (!Array.isArray(issues)) throw unreadable(SEARCH_TOOL, "issues_read")
  const rows = issues.map((item) => {
    const data = record(item)
    const fields = record(data.fields)
    const key = text(data.key)
    return {
      key,
      summary: text(fields.summary),
      status: named(fields.status),
      type: named(fields.issuetype),
      priority: named(fields.priority),
      assignee: person(fields.assignee),
      reporter: person(fields.reporter),
      updated: text(fields.updated),
      url: issueUrl(cloudId, key),
    }
  })
  const table = tableOf(ISSUE_COLUMNS, rows)
  return { account: alias, data: { ...table, truncated: hasMore(answer) || table.truncated }, asOf: new Date(now).toISOString(), trust: "untrusted" }
}

/** One sprint row, for a board and a sprint as the two reads answered them. */
function sprintRow(board: Record<string, unknown>, sprint: unknown) {
  const data = record(sprint)
  return {
    board: text(board.name),
    board_id: idOf(board.id),
    sprint: text(data.name),
    sprint_id: idOf(data.id),
    state: text(data.state),
    start: text(data.startDate),
    end: text(data.endDate),
    completed: text(data.completeDate),
  }
}

/**
 * The sprints of the boards the account can see, on its site, in every state: up to ten boards, each read once. The
 * pages that follow the first one are named by `truncated`, never followed, so the read stays bounded.
 */
export async function readSprints(
  read: Read,
  alias: string,
  input: Readonly<Record<string, unknown>>,
  now: number,
  profileSite: string | undefined,
): Promise<Snapshot> {
  sourceOf(input, SPRINTS_SOURCE)
  const cloudId = snapshotSite(alias, profileSite)
  const boardAnswer = await read(BOARDS_TOOL, { cloudId, maxResults: BOARD_PAGE })
  const allBoards = listOf(boardAnswer, ["values", "boards"])
  const boards = allBoards.slice(0, BOARD_LIMIT)
  const rows: Record<string, string | undefined>[] = []
  let truncated = hasMore(boardAnswer) || allBoards.length > BOARD_LIMIT
  for (const item of boards) {
    const board = record(item)
    const boardId = idOf(board.id)
    if (boardId === undefined || !/^\d+$/.test(boardId)) continue
    const sprintAnswer = await read(SPRINTS_TOOL, { cloudId, boardId: Number(boardId), state: "all", maxResults: SPRINT_PAGE })
    for (const sprint of listOf(sprintAnswer, ["values", "sprints"])) rows.push(sprintRow(board, sprint))
    if (hasMore(sprintAnswer)) truncated = true
  }
  const table = tableOf(SPRINT_COLUMNS, rows)
  return { account: alias, data: { ...table, truncated: truncated || table.truncated }, asOf: new Date(now).toISOString(), trust: "untrusted" }
}
