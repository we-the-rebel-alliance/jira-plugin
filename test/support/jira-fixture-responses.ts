// Independent exact expected provider responses for every typed action commit and raw mutation on both profiles.
import { EXPECTED_JIRA_FIXTURE } from "./jira-fixture-expectation.ts"

const workResponses: Readonly<Record<string, unknown>> = {
  commit_comment: { data: { id: "9002", body: "Fixture action comment" } },
  commit_issue_create: { data: { id: "1045", key: "OPS-45", self: "https://fixture-work.atlassian.net/rest/api/3/issue/1045" } },
  commit_issue_update: { data: { key: "OPS-42", updated: "2026-11-25T09:00:00.000+0000" } },
  commit_issue_transition: { data: { key: "OPS-42", status: "In Progress" } },
  commit_worklog_add: { data: { id: "8001", timeSpent: "2h 30m" } },
  commit_issue_link: { data: { id: "7001", linkType: "Relates", inwardIssue: "OPS-42", outwardIssue: "OPS-43" } },
  commit_issue_watch: { data: { key: "OPS-42", watching: true } },
  commit_issue_delete: { data: { key: "OPS-42", deleted: true } },
  commit_comment_update: { data: { id: "9000", body: "Fixture action updated comment" } },
  commit_issue_assign: { data: { key: "OPS-42", updated: "2026-11-25T09:00:00.000+0000" } },
  commit_sprint_update: { data: { id: 101, name: "Sprint 42", action: "update" } },
  commit_version_create: { data: { id: "OPS-v3", name: "1.2.0", action: "create" } },
  "mcp:addOrEditJiraIssueComment": { data: { id: "9001", body: "Fixture raw updated comment" } },
  "mcp:addOrEditJiraIssueWorklog": { data: { id: "8000", timeSpent: "1h 15m" } },
  "mcp:convertJiraIssueHierarchy": { data: { key: "OPS-44", parent: "OPS-42", hierarchy: "subtask" } },
  "mcp:createJiraBoard": { data: { id: 8, name: "Fixture raw board", type: "scrum", projectKey: "OPS" } },
  "mcp:createJiraIssue": { data: { id: "1045", key: "FIX-1", self: "https://fixture-work.atlassian.net/rest/api/3/issue/1045" } },
  "mcp:createJiraIssueLink": { data: { id: "7001", linkType: "Blocks", inwardIssue: "OPS-44", outwardIssue: "OPS-42" } },
  "mcp:createJiraIssueRemoteIssueLink": { data: { id: "rl-1", issueKey: "OPS-44", url: "https://fixture.example/raw-remote-link", title: "Fixture raw remote link" } },
  "mcp:editJiraEntityProperty": { data: { entityType: "issue", entityId: "OPS-43", key: "fixture.raw.property", value: { note: "Fixture raw property" } } },
  "mcp:editJiraIssue": { data: { key: "OPS-43", updated: "2026-11-25T10:30:00.000+0000" } },
  "mcp:manageJiraProjectVersion": { data: { id: "FIX-v1", name: "raw-2.0.0", action: "create" } },
  "mcp:manageJiraProjectVersionRelatedWork": { data: { id: "vl-1", versionId: "OPS-v2", issueKey: "OPS-43", action: "add" } },
  "mcp:manageJiraSprint": { data: { id: 102, name: "Fixture raw sprint", action: "create" } },
  "mcp:transitionJiraIssue": { data: { key: "OPS-43", status: "In Review" } },
  "mcp:uploadAttachmentToJiraIssue": { data: { id: "att-3", issueKey: "OPS-43", filename: "fixture-upload-raw.txt", contentType: "text/plain", size: 20 } },
  "mcp:watchJiraIssue": { data: { key: "OPS-43", watching: true } },
  "mcp:deleteJiraComment": { data: { id: "9001", issueKey: "OPS-43", deleted: true } },
  "mcp:deleteJiraIssue": { data: { key: "OPS-43", deleted: true } },
  "mcp:deleteJiraIssueAttachment": { data: { id: "att-2", issueKey: "OPS-42", deleted: true } },
  "mcp:createJiraProject": { data: { id: "10003", key: "RAW", name: "Fixture Raw Project" } },
  "mcp:updateJiraProject": { data: { key: "OPS", name: "Fixture Updated Ops", description: "Fixture updated project" } },
  "mcp:updateJiraScreen": { data: { id: "screen-1", name: "Fixture Updated Screen", description: "Fixture updated screen" } },
  "mcp:downloadJiraIssueAttachment": {
    data: {
      id: "dl-1",
      issueKey: "OPS-42",
      siteId: "11111111-1111-4111-8111-111111111101",
      attachmentId: "att-1",
      filename: "fixture-spec.txt",
      contentType: "text/plain",
      size: 22,
      content: "synthetic-fixture-spec",
    },
  },
}

const replacements = (() => {
  const workPeople = (EXPECTED_JIRA_FIXTURE.state as { resources: { work: { people: { accountId: string }[] } } }).resources.work.people
  const personalPeople = (EXPECTED_JIRA_FIXTURE.state as { resources: { personal: { people: { accountId: string }[] } } }).resources.personal.people
  const map: Record<string, string> = {
    [EXPECTED_JIRA_FIXTURE.sites.work]: EXPECTED_JIRA_FIXTURE.sites.personal,
    "https://fixture-work.atlassian.net": "https://fixture-personal.atlassian.net",
  }
  for (const [index, person] of workPeople.entries()) {
    const personal = personalPeople[index]
    if (personal !== undefined) map[person.accountId] = personal.accountId
  }
  return map
})()

const personalize = (value: unknown): unknown => {
  if (typeof value === "string") {
    let next = value
    for (const [from, to] of Object.entries(replacements)) next = next.replaceAll(from, to)
    return next
  }
  if (Array.isArray(value)) return value.map(personalize)
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, personalize(entry)]))
  }
  return value
}

export const EXPECTED_WORK_RESPONSES = workResponses
export const EXPECTED_PERSONAL_RESPONSES = personalize(workResponses) as Readonly<Record<string, unknown>>
