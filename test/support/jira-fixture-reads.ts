// Independent complete expected read answers for the Jira synthetic fixture, on the work profile; the personal
// answers follow only by replacing the synthetic site, URL and person identities from the immutable expectation.
import { EXPECTED_JIRA_FIXTURE } from "./jira-fixture-expectation.ts"

const WORK_ANA = { accountId: "acc-fixture-work-ana", displayName: "Ana Fixture" }
const WORK_KAI = { accountId: "acc-fixture-work-kai", displayName: "Kai Fixture" }
const WORK_ROWAN = { accountId: "acc-fixture-work-other", displayName: "Rowan Fixture" }
const SITE_WORK = EXPECTED_JIRA_FIXTURE.sites.work

const issue = (
  id: string,
  key: string,
  summary: string,
  description: string,
  updated: string,
  status: string,
  type: string,
  priority: string,
  assignee: { accountId: string; displayName: string },
  reporter: { accountId: string; displayName: string },
) => ({
  id,
  key,
  fields: {
    summary,
    description,
    updated,
    status: { name: status, statusCategory: { name: status } },
    issuetype: { name: type },
    priority: { name: priority },
    assignee,
    reporter,
  },
})

const ISSUE_42 = issue(
  "1042",
  "OPS-42",
  "Queue migration notes",
  "Initial fixture issue.",
  "2026-11-25T09:00:00.000+0000",
  "To Do",
  "Task",
  "High",
  WORK_ANA,
  WORK_KAI,
)
const ISSUE_43 = issue(
  "1043",
  "OPS-43",
  "Rehearsal passed",
  "Second fixture issue.",
  "2026-11-25T10:30:00.000+0000",
  "Done",
  "Story",
  "Medium",
  WORK_KAI,
  WORK_ANA,
)
const ISSUE_44 = issue(
  "1044",
  "OPS-44",
  "Handover",
  "Third fixture issue.",
  "2026-11-24T10:00:00.000+0000",
  "To Do",
  "Bug",
  "Low",
  WORK_ROWAN,
  WORK_ROWAN,
)
const SPRINT_101 = {
  id: 101,
  boardId: 7,
  siteId: SITE_WORK,
  name: "Sprint 42",
  state: "active",
  goal: "Initial goal",
  startDate: "2026-11-18T00:00:00.000Z",
  endDate: "2026-12-02T00:00:00.000Z",
  completeDate: null,
  issues: [],
}
const SPRINT_100 = {
  id: 100,
  boardId: 7,
  siteId: SITE_WORK,
  name: "Sprint 41",
  state: "closed",
  goal: "Previous goal",
  startDate: "2026-11-04T00:00:00.000Z",
  endDate: "2026-11-18T00:00:00.000Z",
  completeDate: "2026-11-17T00:00:00.000Z",
  issues: [],
}

const workResponses: Readonly<Record<string, unknown>> = {
  atlassianUserInfo: { data: WORK_ANA },
  getAccessibleAtlassianResources: {
    data: {
      resources: [
        {
          id: SITE_WORK,
          url: "https://fixture-work.atlassian.net",
          name: SITE_WORK,
          products: [{ id: "jira" }],
        },
      ],
    },
  },
  getJiraCurrentUser: { data: WORK_ANA },
  getContentFormatGuide: { data: { default: "markdown", formats: ["markdown", "html"] } },
  getJiraIssue: { data: ISSUE_42 },
  searchJiraIssuesUsingJql: { data: { issues: [ISSUE_42, ISSUE_43], isLast: true } },
  listJiraBoards: {
    data: {
      values: [{ id: 7, name: "Ops board", type: "scrum", location: { projectKey: "OPS" } }],
      isLast: true,
    },
  },
  listJiraBoardSprints: { data: { values: [SPRINT_101, SPRINT_100], isLast: true } },
  getJiraBoardConfig: { data: { id: 7, name: "Ops board", type: "scrum", location: { projectKey: "OPS" } } },
  getJiraBoardIssueData: { data: { issues: [ISSUE_42, ISSUE_43, ISSUE_44], isLast: true } },
  getJiraBoardSprintData: { data: { values: [SPRINT_101, SPRINT_100], isLast: true } },
  listJiraProjects: {
    data: {
      values: [
        { id: "10001", key: "OPS", name: "Ops" },
        { id: "10002", key: "FIX", name: "Fixture Project" },
      ],
      isLast: true,
    },
  },
  getJiraProjectVersions: {
    data: {
      values: [
        {
          id: "OPS-v1",
          projectKey: "OPS",
          siteId: SITE_WORK,
          name: "1.0.0",
          description: "Initial release",
          releaseDate: "2026-11-01",
          startDate: "2026-10-01",
          released: true,
          archived: false,
          driver: "",
        },
        {
          id: "OPS-v2",
          projectKey: "OPS",
          siteId: SITE_WORK,
          name: "1.1.0",
          description: "Next release",
          releaseDate: "2026-12-01",
          startDate: "2026-11-15",
          released: false,
          archived: false,
          driver: "",
        },
      ],
      isLast: true,
    },
  },
  getJiraProjectVersionRelatedWork: { data: { values: [], isLast: true } },
  listJiraFilters: {
    data: {
      values: [
        {
          id: "10001",
          siteId: SITE_WORK,
          name: "My open issues",
          jql: "assignee = currentUser() AND statusCategory != Done",
        },
      ],
      isLast: true,
    },
  },
  getJiraScreen: {
    data: { id: "screen-1", siteId: SITE_WORK, name: "Fixture Screen", description: "Initial screen" },
  },
  getJiraUser: { data: { cloudId: SITE_WORK, ...WORK_ANA } },
  listJiraIssueAssignableUsers: { data: { values: [WORK_ANA], isLast: true } },
  listJiraIssueComments: {
    data: {
      values: [
        {
          id: "9000",
          issueKey: "OPS-42",
          siteId: SITE_WORK,
          body: "Fixture initial comment",
          author: WORK_ANA.accountId,
        },
      ],
      isLast: true,
    },
  },
  listJiraIssueLinkTypes: { data: { values: [{ name: "Relates" }], isLast: true } },
  listJiraIssueRemoteIssueLinks: { data: { values: [], isLast: true } },
  listJiraIssueTransitions: {
    data: { transitions: [{ name: "Start Progress", to: { name: "In Progress" } }], isLast: true },
  },
  listJiraIssueWorklogs: {
    data: {
      values: [
        {
          id: "8000",
          issueKey: "OPS-43",
          siteId: SITE_WORK,
          timeSpent: "1h",
          started: "2026-11-25T09:00:00.000+0000",
          comment: "Fixture initial worklog",
          author: WORK_ANA.accountId,
        },
      ],
      isLast: true,
    },
  },
  listJiraStatuses: {
    data: {
      values: [
        { name: "To Do", statusCategory: { name: "To Do" } },
        { name: "Done", statusCategory: { name: "Done" } },
      ],
      isLast: true,
    },
  },
  lookupJiraAccountId: { data: { values: [{ cloudId: SITE_WORK, ...WORK_ANA }], isLast: true } },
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

export const EXPECTED_JIRA_READ_RESPONSES = workResponses
export const EXPECTED_PERSONAL_READ_RESPONSES = personalize(workResponses) as Readonly<Record<string, unknown>>

export const JIRA_READ_REFUSALS: Readonly<Record<string, RegExp>> = {
  getJiraEntityProperty: /has no property/,
  getJiraIssueTypeMetaWithFields: /does not model/,
  getJiraWorkflowEditorLink: /does not model/,
  getJiraWorkflows: /does not model/,
  listJiraDashboards: /does not model/,
  listJiraIssueChangelogs: /does not model/,
  listJiraProjectComponents: /does not model/,
  listJiraProjectIssueTypesMetadata: /does not model/,
}
