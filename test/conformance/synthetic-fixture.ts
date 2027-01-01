/**
 * The programmatic Jira synthetic provider fixture for plugin-contract conformance.
 *
 * The fixture is built with the public `syntheticProviderFixture(...)` surface. It models two independent synthetic
 * Jira accounts, `work` and `personal`, each with its own site, person and mutable resources. Every declared typed
 * action commit and every raw mutating MCP tool has an explicit account, operation, target and complete before/after
 * state transition in `expectedEffects`. Host-local administration (`accounts_add` and `accounts_remove`) and the
 * always-refused `jira.revoke` pair make no provider effect and are proved through the real host instead.
 *
 * The adapter derives its recorded effect from the actual call, the arguments, the mutated state and the destination
 * entity; it never reads `expectedEffects`. Unknown tools, wrong server names, wrong accounts, unknown extra arguments
 * and malformed payloads are refused before any state change or effect.
 */
import { toolAction } from "@we-the-rebel-alliance/plugin-contract/access"
import {
  type SyntheticAsk,
  type SyntheticAskDecision,
  type SyntheticEffectInput,
  type SyntheticExpectedEffect,
  type SyntheticMcpCall,
  type SyntheticMcpTool,
  type SyntheticProviderContext,
  type SyntheticProviderFixture,
  type SyntheticProviderFixtureSpec,
  syntheticProviderFixture,
} from "@we-the-rebel-alliance/plugin-contract/conformance"
import { manifest } from "../../src/manifest.ts"
import { EXPECTED_JIRA_FIXTURE } from "../support/jira-fixture-expectation.ts"

export const JIRA_FIXTURE_SITES = {
  work: "11111111-1111-4111-8111-111111111101",
  personal: "22222222-2222-4222-8222-222222222201",
} as const

const ALIASES = ["work", "personal"] as const
type Alias = (typeof ALIASES)[number]

const SITE_WORK = JIRA_FIXTURE_SITES.work
const SITE_PERSONAL = JIRA_FIXTURE_SITES.personal
const WRITE_UPDATED = "2026-11-25T11:30:00.000+0000"
const UPLOAD_CONTENT = "c3ludGhldGljLXJhdw=="
const ORDER_SINCE = "2026-11-24T00:00:00.000Z"

const WORK_PERSON = { accountId: "acc-fixture-work-ana", displayName: "Ana Fixture" }
const WORK_KAI = { accountId: "acc-fixture-work-kai", displayName: "Kai Fixture" }
const WORK_OTHER = { accountId: "acc-fixture-work-other", displayName: "Rowan Fixture" }
const PERSONAL_PERSON = { accountId: "acc-fixture-personal-ana", displayName: "Ana Fixture" }
const PERSONAL_KAI = { accountId: "acc-fixture-personal-kai", displayName: "Kai Fixture" }
const PERSONAL_OTHER = { accountId: "acc-fixture-personal-other", displayName: "Rowan Fixture" }

const ISSUE_42 = {
  id: "1042",
  key: "OPS-42",
  siteId: SITE_WORK,
  summary: "Queue migration notes",
  description: "Initial fixture issue.",
  updated: "2026-11-25T09:00:00.000+0000",
  status: "To Do",
  category: "To Do",
  type: "Task",
  priority: "High",
  assignee: WORK_PERSON,
  reporter: WORK_KAI,
  watching: false,
  parent: null as string | null,
  hierarchy: null as string | null,
  labels: [] as string[],
}
const ISSUE_43 = {
  id: "1043",
  key: "OPS-43",
  siteId: SITE_WORK,
  summary: "Rehearsal passed",
  description: "Second fixture issue.",
  updated: "2026-11-25T10:30:00.000+0000",
  status: "Done",
  category: "Done",
  type: "Story",
  priority: "Medium",
  assignee: WORK_KAI,
  reporter: WORK_PERSON,
  watching: false,
  parent: null as string | null,
  hierarchy: null as string | null,
  labels: [] as string[],
}
const ISSUE_44 = {
  id: "1044",
  key: "OPS-44",
  siteId: SITE_WORK,
  summary: "Handover",
  description: "Third fixture issue.",
  updated: "2026-11-24T10:00:00.000+0000",
  status: "To Do",
  category: "To Do",
  type: "Bug",
  priority: "Low",
  assignee: WORK_OTHER,
  reporter: WORK_OTHER,
  watching: false,
  parent: null as string | null,
  hierarchy: null as string | null,
  labels: [] as string[],
}
const COMMENT_9000 = { id: "9000", issueKey: "OPS-42", siteId: SITE_WORK, body: "Fixture initial comment", author: WORK_PERSON.accountId }
const COMMENT_9001 = { id: "9001", issueKey: "OPS-43", siteId: SITE_WORK, body: "Fixture raw editable comment", author: WORK_KAI.accountId }
const WORKLOG_8000 = {
  id: "8000",
  issueKey: "OPS-43",
  siteId: SITE_WORK,
  timeSpent: "1h",
  started: "2026-11-25T09:00:00.000+0000",
  comment: "Fixture initial worklog",
  author: WORK_PERSON.accountId,
}
const LINK_7000 = { id: "7000", siteId: SITE_WORK, linkType: "Relates", inwardIssue: "OPS-43", outwardIssue: "OPS-42" }
const SPRINT_101 = {
  id: 101,
  boardId: 7,
  siteId: SITE_WORK,
  name: "Sprint 42",
  state: "active",
  goal: "Initial goal",
  startDate: "2026-11-18T00:00:00.000Z",
  endDate: "2026-12-02T00:00:00.000Z",
  completeDate: null as string | null,
  issues: [] as string[],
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
  issues: [] as string[],
}
const BOARD_7 = { id: 7, siteId: SITE_WORK, name: "Ops board", type: "scrum", projectKey: "OPS" }
const PROJECT_OPS = {
  key: "OPS",
  id: "10001",
  name: "Ops",
  description: "Fixture Ops project",
  siteId: SITE_WORK,
  projectTypeKey: "software",
}
const PROJECT_FIX = {
  key: "FIX",
  id: "10002",
  name: "Fixture Project",
  description: "Fixture raw target project",
  siteId: SITE_WORK,
  projectTypeKey: "software",
}
const VERSION_1 = {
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
}
const VERSION_2 = {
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
}
const FILTER_10001 = {
  id: "10001",
  siteId: SITE_WORK,
  name: "My open issues",
  jql: "assignee = currentUser() AND statusCategory != Done",
}
const ATTACHMENT_1 = {
  id: "att-1",
  issueKey: "OPS-42",
  siteId: SITE_WORK,
  filename: "fixture-spec.txt",
  contentType: "text/plain",
  size: 22,
  content: "synthetic-fixture-spec",
}
const ATTACHMENT_2 = {
  id: "att-2",
  issueKey: "OPS-42",
  siteId: SITE_WORK,
  filename: "fixture-delete.txt",
  contentType: "text/plain",
  size: 20,
  content: "synthetic-delete-me!",
}
const SCREEN_1 = { id: "screen-1", siteId: SITE_WORK, name: "Fixture Screen", description: "Initial screen" }

interface JiraPerson {
  readonly accountId: string
  readonly displayName: string
}
interface JiraIssue {
  id: string
  key: string
  siteId: string
  summary: string
  description: string
  updated: string
  status: string
  category: string
  type: string
  priority: string
  assignee: JiraPerson | null
  reporter: JiraPerson | null
  watching: boolean
  parent: string | null
  hierarchy: string | null
  labels: string[]
}
interface JiraComment {
  id: string
  issueKey: string
  siteId: string
  body: string
  author: string
}
interface JiraWorklog {
  id: string
  issueKey: string
  siteId: string
  timeSpent: string
  started: string
  comment: string
  author: string
}
interface JiraIssueLink {
  id: string
  siteId: string
  linkType: string
  inwardIssue: string
  outwardIssue: string
}
interface JiraSprint {
  id: number
  boardId: number
  siteId: string
  name: string
  state: string
  goal: string
  startDate: string
  endDate: string
  completeDate: string | null
  issues: string[]
}
interface JiraBoard {
  id: number
  siteId: string
  name: string
  type: string
  projectKey: string
}
interface JiraProject {
  key: string
  id: string
  name: string
  description: string
  siteId: string
  projectTypeKey: string
}
interface JiraVersion {
  id: string
  projectKey: string
  siteId: string
  name: string
  description: string
  releaseDate: string
  startDate: string
  released: boolean
  archived: boolean
  driver: string
}
interface JiraFilter {
  id: string
  siteId: string
  name: string
  jql: string
}
interface JiraAttachment {
  id: string
  issueKey: string
  siteId: string
  filename: string
  contentType: string
  size: number
  content: string
}
interface JiraScreen {
  id: string
  siteId: string
  name: string
  description: string
}
interface JiraResources {
  people: JiraPerson[]
  issues: JiraIssue[]
  comments: JiraComment[]
  worklogs: JiraWorklog[]
  issueLinks: JiraIssueLink[]
  sprints: JiraSprint[]
  boards: JiraBoard[]
  projects: JiraProject[]
  versions: JiraVersion[]
  filters: JiraFilter[]
  properties: Record<string, unknown>[]
  remoteLinks: Record<string, unknown>[]
  attachments: JiraAttachment[]
  downloads: Record<string, unknown>[]
  versionLinks: Record<string, unknown>[]
  screens: JiraScreen[]
}
interface JiraState {
  accounts: Record<Alias, { person: JiraPerson; sites: { cloudId: string; url: string }[] }>
  resources: Record<Alias, JiraResources>
}

const personalReplacements: Readonly<Record<string, string>> = {
  [SITE_WORK]: SITE_PERSONAL,
  [WORK_PERSON.accountId]: PERSONAL_PERSON.accountId,
  [WORK_KAI.accountId]: PERSONAL_KAI.accountId,
  [WORK_OTHER.accountId]: PERSONAL_OTHER.accountId,
}

function personalize<T>(value: T): T {
  if (typeof value === "string") return (personalReplacements[value] ?? value) as T
  if (Array.isArray(value)) return value.map((entry) => personalize(entry)) as T
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, personalize(entry)])) as T
  }
  return value
}

const WORK_RESOURCES: JiraResources = {
  people: [WORK_PERSON, WORK_KAI, WORK_OTHER],
  issues: [ISSUE_42, ISSUE_43, ISSUE_44],
  comments: [COMMENT_9000, COMMENT_9001],
  worklogs: [WORKLOG_8000],
  issueLinks: [LINK_7000],
  sprints: [SPRINT_101, SPRINT_100],
  boards: [BOARD_7],
  projects: [PROJECT_OPS, PROJECT_FIX],
  versions: [VERSION_1, VERSION_2],
  filters: [FILTER_10001],
  properties: [],
  remoteLinks: [],
  attachments: [ATTACHMENT_1, ATTACHMENT_2],
  downloads: [],
  versionLinks: [],
  screens: [SCREEN_1],
}

const PERSONAL_RESOURCES: JiraResources = personalize(WORK_RESOURCES)

const INITIAL_STATE: JiraState = {
  accounts: {
    work: {
      person: WORK_PERSON,
      sites: [{ cloudId: SITE_WORK, url: "https://fixture-work.atlassian.net" }],
    },
    personal: {
      person: PERSONAL_PERSON,
      sites: [{ cloudId: SITE_PERSONAL, url: "https://fixture-personal.atlassian.net" }],
    },
  },
  resources: {
    work: WORK_RESOURCES,
    personal: PERSONAL_RESOURCES,
  },
}

/** A fresh mutable fixture state, with independent work and personal accounts and sites. */
export function createJiraFixtureState(): JiraState {
  return structuredClone(INITIAL_STATE)
}

const clone = <T>(value: T): T => structuredClone(value)

const entityEffect = (
  tool: string,
  collection: keyof JiraResources,
  identity: Readonly<Record<string, unknown>>,
  target: string,
  before: unknown,
  after?: unknown,
): SyntheticExpectedEffect => ({
  operation: `jira.${tool}`,
  account: "work",
  target,
  state: {
    path: ["resources", "work", collection],
    identity,
    ...(before === undefined ? {} : { before: clone(before) }),
    ...(after === undefined ? {} : { after: clone(after) }),
  },
})

const expectedEffects: Record<string, SyntheticExpectedEffect> = {
  commit_comment: entityEffect("addOrEditJiraIssueComment", "comments", { id: "9002" }, "9002", undefined, {
    id: "9002",
    issueKey: "OPS-42",
    siteId: SITE_WORK,
    body: "Fixture action comment",
    author: WORK_PERSON.accountId,
  }),
  "mcp:addOrEditJiraIssueComment": entityEffect(
    "addOrEditJiraIssueComment",
    "comments",
    { id: "9001" },
    "9001",
    COMMENT_9001,
    { ...COMMENT_9001, body: "Fixture raw updated comment" },
  ),
  commit_issue_create: entityEffect("createJiraIssue", "issues", { key: "OPS-45" }, "OPS-45", undefined, {
    id: "1045",
    key: "OPS-45",
    siteId: SITE_WORK,
    summary: "Fixture action created issue",
    description: "Fixture action description",
    updated: WRITE_UPDATED,
    status: "To Do",
    category: "To Do",
    type: "Task",
    priority: "High",
    assignee: null,
    reporter: WORK_PERSON,
    watching: false,
    parent: null,
    hierarchy: null,
    labels: ["fixture-action"],
  }),
  "mcp:createJiraIssue": entityEffect("createJiraIssue", "issues", { key: "FIX-1" }, "FIX-1", undefined, {
    id: "1045",
    key: "FIX-1",
    siteId: SITE_WORK,
    summary: "Fixture raw created issue",
    description: "Fixture raw description",
    updated: WRITE_UPDATED,
    status: "To Do",
    category: "To Do",
    type: "Task",
    priority: "Low",
    assignee: null,
    reporter: WORK_PERSON,
    watching: false,
    parent: null,
    hierarchy: null,
    labels: ["fixture-raw"],
  }),
  commit_issue_update: entityEffect("editJiraIssue", "issues", { key: "OPS-42" }, "OPS-42", ISSUE_42, {
    ...ISSUE_42,
    summary: "Fixture action updated summary",
  }),
  "mcp:editJiraIssue": entityEffect("editJiraIssue", "issues", { key: "OPS-43" }, "OPS-43", ISSUE_43, {
    ...ISSUE_43,
    summary: "Fixture raw updated summary",
  }),
  commit_issue_transition: entityEffect("transitionJiraIssue", "issues", { key: "OPS-42" }, "OPS-42", ISSUE_42, {
    ...ISSUE_42,
    status: "In Progress",
    category: "In Progress",
  }),
  "mcp:transitionJiraIssue": entityEffect("transitionJiraIssue", "issues", { key: "OPS-43" }, "OPS-43", ISSUE_43, {
    ...ISSUE_43,
    status: "In Review",
    category: "In Review",
  }),
  commit_worklog_add: entityEffect("addOrEditJiraIssueWorklog", "worklogs", { id: "8001" }, "8001", undefined, {
    id: "8001",
    issueKey: "OPS-42",
    siteId: SITE_WORK,
    timeSpent: "2h 30m",
    started: "2026-11-25T09:00:00.000+0000",
    comment: "Fixture action worklog",
    author: WORK_PERSON.accountId,
  }),
  "mcp:addOrEditJiraIssueWorklog": entityEffect(
    "addOrEditJiraIssueWorklog",
    "worklogs",
    { id: "8000" },
    "8000",
    WORKLOG_8000,
    { ...WORKLOG_8000, timeSpent: "1h 15m", comment: "Fixture raw updated worklog" },
  ),
  commit_issue_link: entityEffect("createJiraIssueLink", "issueLinks", { id: "7001" }, "OPS-43", undefined, {
    id: "7001",
    siteId: SITE_WORK,
    linkType: "Relates",
    inwardIssue: "OPS-42",
    outwardIssue: "OPS-43",
  }),
  "mcp:createJiraIssueLink": entityEffect("createJiraIssueLink", "issueLinks", { id: "7001" }, "OPS-42", undefined, {
    id: "7001",
    siteId: SITE_WORK,
    linkType: "Blocks",
    inwardIssue: "OPS-44",
    outwardIssue: "OPS-42",
  }),
  commit_issue_watch: entityEffect("watchJiraIssue", "issues", { key: "OPS-42" }, "OPS-42", ISSUE_42, {
    ...ISSUE_42,
    watching: true,
  }),
  "mcp:watchJiraIssue": entityEffect("watchJiraIssue", "issues", { key: "OPS-43" }, "OPS-43", ISSUE_43, {
    ...ISSUE_43,
    watching: true,
  }),
  commit_issue_delete: entityEffect("deleteJiraIssue", "issues", { key: "OPS-42" }, "OPS-42", ISSUE_42),
  "mcp:deleteJiraIssue": entityEffect("deleteJiraIssue", "issues", { key: "OPS-43" }, "OPS-43", ISSUE_43),
  commit_comment_update: entityEffect("addOrEditJiraIssueComment", "comments", { id: "9000" }, "9000", COMMENT_9000, {
    ...COMMENT_9000,
    body: "Fixture action updated comment",
  }),
  "mcp:deleteJiraComment": entityEffect("deleteJiraComment", "comments", { id: "9001" }, "9001", COMMENT_9001),
  commit_issue_assign: entityEffect("editJiraIssue", "issues", { key: "OPS-42" }, "OPS-42", ISSUE_42, {
    ...ISSUE_42,
    assignee: WORK_KAI,
  }),
  commit_sprint_update: entityEffect("manageJiraSprint", "sprints", { id: 101 }, "Sprint 42", SPRINT_101, {
    ...SPRINT_101,
    goal: "Ship fixture action",
  }),
  "mcp:manageJiraSprint": entityEffect("manageJiraSprint", "sprints", { id: 102 }, "Fixture raw sprint", undefined, {
    id: 102,
    boardId: 7,
    siteId: SITE_WORK,
    name: "Fixture raw sprint",
    state: "future",
    goal: "Raw sprint goal",
    startDate: "",
    endDate: "",
    completeDate: null,
    issues: [],
  }),
  commit_version_create: entityEffect("manageJiraProjectVersion", "versions", { id: "OPS-v3" }, "1.2.0", undefined, {
    id: "OPS-v3",
    projectKey: "OPS",
    siteId: SITE_WORK,
    name: "1.2.0",
    description: "",
    releaseDate: "2026-12-15",
    startDate: "",
    released: true,
    archived: true,
    driver: "",
  }),
  "mcp:manageJiraProjectVersion": entityEffect("manageJiraProjectVersion", "versions", { id: "FIX-v1" }, "raw-2.0.0", undefined, {
    id: "FIX-v1",
    projectKey: "FIX",
    siteId: SITE_WORK,
    name: "raw-2.0.0",
    description: "",
    releaseDate: "2026-12-20",
    startDate: "",
    released: true,
    archived: true,
    driver: "",
  }),
  "mcp:convertJiraIssueHierarchy": entityEffect("convertJiraIssueHierarchy", "issues", { key: "OPS-44" }, "OPS-44", ISSUE_44, {
    ...ISSUE_44,
    parent: "OPS-42",
    hierarchy: "subtask",
  }),
  "mcp:createJiraBoard": entityEffect("createJiraBoard", "boards", { id: 8 }, "Fixture raw board", undefined, {
    id: 8,
    siteId: SITE_WORK,
    name: "Fixture raw board",
    type: "scrum",
    projectKey: "OPS",
  }),
  "mcp:createJiraIssueRemoteIssueLink": entityEffect(
    "createJiraIssueRemoteIssueLink",
    "remoteLinks",
    { id: "rl-1" },
    "https://fixture.example/raw-remote-link",
    undefined,
    {
      id: "rl-1",
      issueKey: "OPS-44",
      siteId: SITE_WORK,
      url: "https://fixture.example/raw-remote-link",
      title: "Fixture raw remote link",
    },
  ),
  "mcp:editJiraEntityProperty": entityEffect(
    "editJiraEntityProperty",
    "properties",
    { entityId: "OPS-43", key: "fixture.raw.property" },
    "fixture.raw.property",
    undefined,
    {
      entityType: "issue",
      entityId: "OPS-43",
      key: "fixture.raw.property",
      value: { note: "Fixture raw property" },
    },
  ),
  "mcp:manageJiraProjectVersionRelatedWork": entityEffect(
    "manageJiraProjectVersionRelatedWork",
    "versionLinks",
    { id: "vl-1" },
    "OPS-v2",
    undefined,
    { id: "vl-1", siteId: SITE_WORK, versionId: "OPS-v2", issueKey: "OPS-43" },
  ),
  "mcp:uploadAttachmentToJiraIssue": entityEffect("uploadAttachmentToJiraIssue", "attachments", { id: "att-3" }, "att-3", undefined, {
    id: "att-3",
    issueKey: "OPS-43",
    siteId: SITE_WORK,
    filename: "fixture-upload-raw.txt",
    contentType: "text/plain",
    size: UPLOAD_CONTENT.length,
    content: UPLOAD_CONTENT,
  }),
  "mcp:deleteJiraIssueAttachment": entityEffect("deleteJiraIssueAttachment", "attachments", { id: "att-2" }, "att-2", ATTACHMENT_2),
  "mcp:createJiraProject": entityEffect("createJiraProject", "projects", { key: "RAW" }, "RAW", undefined, {
    key: "RAW",
    id: "10003",
    name: "Fixture Raw Project",
    description: "Fixture raw project",
    siteId: SITE_WORK,
    projectTypeKey: "business",
  }),
  "mcp:updateJiraProject": entityEffect("updateJiraProject", "projects", { key: "OPS" }, "OPS", PROJECT_OPS, {
    ...PROJECT_OPS,
    name: "Fixture Updated Ops",
    description: "Fixture updated project",
  }),
  "mcp:updateJiraScreen": entityEffect("updateJiraScreen", "screens", { id: "screen-1" }, "screen-1", SCREEN_1, {
    ...SCREEN_1,
    name: "Fixture Updated Screen",
    description: "Fixture updated screen",
  }),
  "mcp:downloadJiraIssueAttachment": entityEffect("downloadJiraIssueAttachment", "downloads", { id: "dl-1" }, "att-1", undefined, {
    id: "dl-1",
    issueKey: "OPS-42",
    siteId: SITE_WORK,
    attachmentId: "att-1",
    filename: "fixture-spec.txt",
    contentType: "text/plain",
    size: ATTACHMENT_1.size,
  }),
}

const ACTION_INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "jira.comment": { issue: "OPS-42", body: "Fixture action comment" },
  "jira.issue-create": {
    project: "OPS",
    summary: "Fixture action created issue",
    type: "Task",
    description: "Fixture action description",
    priority: "High",
    labels: ["fixture-action"],
  },
  "jira.issue-update": { issue: "OPS-42", summary: "Fixture action updated summary" },
  "jira.issue-transition": { issue: "OPS-42", transition: "Start Progress" },
  "jira.worklog-add": {
    issue: "OPS-42",
    time_spent: "2h 30m",
    started: "2026-11-25T09:00:00.000+0000",
    comment: "Fixture action worklog",
  },
  "jira.issue-link": { link_type: "Relates", inward: "OPS-42", outward: "OPS-43" },
  "jira.issue-watch": { issue: "OPS-42" },
  "jira.issue-delete": { issue: "OPS-42" },
  "jira.comment-update": { issue: "OPS-42", comment_id: "9000", body: "Fixture action updated comment" },
  "jira.issue-assign": { issue: "OPS-42", assignee: { id: WORK_KAI.accountId } },
  "jira.sprint-update": { action: "update", sprint_id: 101, goal: "Ship fixture action" },
  "jira.version-create": { project: "OPS", name: "1.2.0", release_date: "2026-12-15", released: true, archived: true },
  "jira.revoke": {},
}

export const JIRA_ACTION_INPUTS = ACTION_INPUTS
export const JIRA_PERSONAL_ACTION_INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = personalize(ACTION_INPUTS)

const RAW_ARGUMENTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  addOrEditJiraIssueComment: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-43",
    commentId: "9001",
    commentBody: "Fixture raw updated comment",
  },
  addOrEditJiraIssueWorklog: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-43",
    worklogId: "8000",
    timeSpent: "1h 15m",
    comment: "Fixture raw updated worklog",
  },
  convertJiraIssueHierarchy: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-44",
    parentIssueIdOrKey: "OPS-42",
    hierarchy: "subtask",
  },
  createJiraBoard: { cloudId: SITE_WORK, name: "Fixture raw board", type: "scrum", projectKey: "OPS" },
  createJiraIssue: {
    cloudId: SITE_WORK,
    projectKey: "FIX",
    summary: "Fixture raw created issue",
    issueType: "Task",
    description: "Fixture raw description",
    priority: "Low",
    labels: ["fixture-raw"],
  },
  createJiraIssueLink: { cloudId: SITE_WORK, linkType: "Blocks", inwardIssue: "OPS-44", outwardIssue: "OPS-42" },
  createJiraIssueRemoteIssueLink: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-44",
    url: "https://fixture.example/raw-remote-link",
    title: "Fixture raw remote link",
  },
  editJiraEntityProperty: {
    cloudId: SITE_WORK,
    entityType: "issue",
    entityId: "OPS-43",
    propertyKey: "fixture.raw.property",
    value: { note: "Fixture raw property" },
  },
  editJiraIssue: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-43",
    fields: [{ name: "Summary", value: "Fixture raw updated summary" }],
  },
  manageJiraProjectVersion: {
    cloudId: SITE_WORK,
    action: "create",
    projectIdOrKey: "FIX",
    name: "raw-2.0.0",
    releaseDate: "2026-12-20",
    released: true,
    archived: true,
  },
  manageJiraProjectVersionRelatedWork: {
    cloudId: SITE_WORK,
    action: "add",
    versionId: "OPS-v2",
    issueIdOrKey: "OPS-43",
  },
  manageJiraSprint: {
    cloudId: SITE_WORK,
    action: "create",
    boardId: 7,
    name: "Fixture raw sprint",
    goal: "Raw sprint goal",
  },
  transitionJiraIssue: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-43",
    targetStatus: { name: "In Review" },
  },
  uploadAttachmentToJiraIssue: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-43",
    filename: "fixture-upload-raw.txt",
    content: UPLOAD_CONTENT,
    contentType: "text/plain",
  },
  watchJiraIssue: { cloudId: SITE_WORK, issueIdOrKey: "OPS-43", action: "watch" },
  deleteJiraComment: { cloudId: SITE_WORK, issueIdOrKey: "OPS-43", commentId: "9001" },
  deleteJiraIssue: { cloudId: SITE_WORK, issueIdOrKey: "OPS-43" },
  deleteJiraIssueAttachment: { cloudId: SITE_WORK, issueIdOrKey: "OPS-42", attachmentId: "att-2" },
  createJiraProject: {
    cloudId: SITE_WORK,
    projectKey: "RAW",
    name: "Fixture Raw Project",
    projectTypeKey: "business",
    description: "Fixture raw project",
  },
  updateJiraProject: {
    cloudId: SITE_WORK,
    projectKey: "OPS",
    name: "Fixture Updated Ops",
    description: "Fixture updated project",
  },
  updateJiraScreen: {
    cloudId: SITE_WORK,
    screenId: "screen-1",
    name: "Fixture Updated Screen",
    description: "Fixture updated screen",
  },
  downloadJiraIssueAttachment: { cloudId: SITE_WORK, issueIdOrKey: "OPS-42", attachmentId: "att-1" },
}

export const JIRA_RAW_MUTATION_ARGUMENTS = RAW_ARGUMENTS
export const JIRA_PERSONAL_RAW_MUTATION_ARGUMENTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = personalize(RAW_ARGUMENTS)

const ACTION_VENDOR_PAYLOADS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  commit_comment: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-42",
    commentBody: "Fixture action comment",
  },
  commit_issue_create: {
    cloudId: SITE_WORK,
    projectKey: "OPS",
    summary: "Fixture action created issue",
    issueType: "Task",
    description: "Fixture action description",
    priority: "High",
    labels: ["fixture-action"],
  },
  commit_issue_update: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-42",
    fields: [{ name: "Summary", value: "Fixture action updated summary" }],
  },
  commit_issue_transition: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-42",
    transition: { name: "Start Progress" },
  },
  commit_worklog_add: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-42",
    timeSpent: "2h 30m",
    started: "2026-11-25T09:00:00.000+0000",
    comment: "Fixture action worklog",
  },
  commit_issue_link: {
    cloudId: SITE_WORK,
    linkType: "Relates",
    inwardIssue: "OPS-42",
    outwardIssue: "OPS-43",
  },
  commit_issue_watch: { cloudId: SITE_WORK, issueIdOrKey: "OPS-42", action: "watch" },
  commit_issue_delete: { cloudId: SITE_WORK, issueIdOrKey: "OPS-42" },
  commit_comment_update: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-42",
    commentId: "9000",
    commentBody: "Fixture action updated comment",
  },
  commit_issue_assign: {
    cloudId: SITE_WORK,
    issueIdOrKey: "OPS-42",
    fields: { assignee: { accountId: WORK_KAI.accountId } },
  },
  commit_sprint_update: {
    cloudId: SITE_WORK,
    action: "update",
    sprintId: 101,
    goal: "Ship fixture action",
  },
  commit_version_create: {
    cloudId: SITE_WORK,
    action: "create",
    projectIdOrKey: "OPS",
    name: "1.2.0",
    releaseDate: "2026-12-15",
    released: true,
    archived: true,
  },
}

export const JIRA_ACTION_VENDOR_PAYLOADS = ACTION_VENDOR_PAYLOADS
export const JIRA_PERSONAL_ACTION_VENDOR_PAYLOADS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = personalize(ACTION_VENDOR_PAYLOADS)

const inputs: Record<string, Record<string, unknown>> = {
  status: {},
  accounts_list: {},
  probe: { source: "jira" },
  events_list: { source: "jira", since: ORDER_SINCE, limit: 2 },
  issues_read: { source: "issues" },
  sprints_read: { source: "sprints" },
  boards_read: { source: "boards" },
  versions_read: { source: "versions" },
  filters_read: { source: "filters" },
  accounts_add: {
    alias: "fixturetemp",
    profile: {},
    label: "Fixture Dynamic",
    ownerId: "atlassian:acc-fixture-dynamic",
  },
  accounts_remove: { alias: "fixturetemp" },
  ...Object.fromEntries(manifest.actions.map((action) => [action.preview, clone(ACTION_INPUTS[action.id])])),
}

const isMutatingTool = (method: string, item: { readonly class?: string }): boolean => method.startsWith("mcp:") && item.class !== "read"

const MUTATING_TOOLS = new Set(
  Object.entries(manifest.methods)
    .filter(([method, item]) => isMutatingTool(method, item))
    .map(([method]) => method.slice("mcp:".length)),
)

const mcpTools: readonly SyntheticMcpTool[] = Object.keys(manifest.methods)
  .filter((method) => method.startsWith("mcp:"))
  .map((method) => {
    const name = method.slice("mcp:".length)
    const mutating = MUTATING_TOOLS.has(name)
    const args = mutating ? RAW_ARGUMENTS[name] : undefined
    if (mutating && args === undefined) throw new Error(`the synthetic fixture has no arguments for ${name}`)
    return {
      name,
      mutating,
      ...(args === undefined ? {} : { arguments: clone(args) }),
    }
  })

export const JIRA_MCP_TOOLS = mcpTools

const isPlain = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

function fail(message: string): never {
  throw new Error(`UNAVAILABLE: ${message}`)
}

const expectKeys = (tool: string, args: unknown, required: readonly string[], optional: readonly string[] = []): Record<string, unknown> => {
  if (!isPlain(args)) fail(`${tool} needs an argument object`)
  const held = args as Record<string, unknown>
  const allowed = new Set([...required, ...optional])
  for (const key of Object.keys(held)) {
    if (!allowed.has(key)) fail(`${tool} does not declare argument ${key}`)
  }
  for (const key of required) {
    if (!Object.hasOwn(held, key)) fail(`${tool} requires argument ${key}`)
  }
  return held
}

const textOf = (tool: string, args: Record<string, unknown>, key: string): string => {
  const value = args[key]
  if (typeof value !== "string" || value === "") fail(`${tool}.${key} must be a non-empty string`)
  return value as string
}

const optionalText = (tool: string, args: Record<string, unknown>, key: string): string | undefined => {
  if (!Object.hasOwn(args, key)) return undefined
  return textOf(tool, args, key)
}

const intOf = (tool: string, args: Record<string, unknown>, key: string, required: boolean): number | undefined => {
  if (!Object.hasOwn(args, key)) {
    if (required) fail(`${tool} requires argument ${key}`)
    return undefined
  }
  const value = args[key]
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) fail(`${tool}.${key} must be a positive integer`)
  return value as number
}

const nonNegativeIntOf = (tool: string, args: Record<string, unknown>, key: string): number | undefined => {
  if (!Object.hasOwn(args, key)) return undefined
  const value = args[key]
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) fail(`${tool}.${key} must be a non-negative integer`)
  return value as number
}

const boolOf = (tool: string, args: Record<string, unknown>, key: string): boolean | undefined => {
  if (!Object.hasOwn(args, key)) return undefined
  const value = args[key]
  if (typeof value !== "boolean") fail(`${tool}.${key} must be a boolean`)
  return value as boolean
}

const textArrayOf = (tool: string, args: Record<string, unknown>, key: string): string[] | undefined => {
  if (!Object.hasOwn(args, key)) return undefined
  const value = args[key]
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string" || entry === "")) fail(`${tool}.${key} must be an array of non-empty strings`)
  return [...(value as string[])]
}

const objectOf = (tool: string, args: Record<string, unknown>, key: string): { readonly name: string } => {
  const value = args[key]
  if (!isPlain(value)) fail(`${tool}.${key} must be an object`)
  const held = expectKeys(`${tool}.${key}`, value, ["name"])
  return { name: textOf(`${tool}.${key}`, held, "name") }
}

const mutationValidators: Record<string, (args: Record<string, unknown>) => void> = {
  addOrEditJiraIssueComment: (args) => {
    expectKeys("addOrEditJiraIssueComment", args, ["cloudId", "issueIdOrKey", "commentBody"], ["commentId", "contentFormat"])
    textOf("addOrEditJiraIssueComment", args, "cloudId")
    textOf("addOrEditJiraIssueComment", args, "issueIdOrKey")
    textOf("addOrEditJiraIssueComment", args, "commentBody")
    optionalText("addOrEditJiraIssueComment", args, "commentId")
    const format = optionalText("addOrEditJiraIssueComment", args, "contentFormat")
    if (format !== undefined && format !== "markdown" && format !== "html") fail("addOrEditJiraIssueComment.contentFormat must be markdown or html")
  },
  addOrEditJiraIssueWorklog: (args) => {
    expectKeys("addOrEditJiraIssueWorklog", args, ["cloudId", "issueIdOrKey", "timeSpent"], ["worklogId", "started", "comment"])
    textOf("addOrEditJiraIssueWorklog", args, "cloudId")
    textOf("addOrEditJiraIssueWorklog", args, "issueIdOrKey")
    textOf("addOrEditJiraIssueWorklog", args, "timeSpent")
    optionalText("addOrEditJiraIssueWorklog", args, "worklogId")
    optionalText("addOrEditJiraIssueWorklog", args, "started")
    optionalText("addOrEditJiraIssueWorklog", args, "comment")
  },
  convertJiraIssueHierarchy: (args) => {
    expectKeys("convertJiraIssueHierarchy", args, ["cloudId", "issueIdOrKey", "parentIssueIdOrKey", "hierarchy"])
    for (const key of ["cloudId", "issueIdOrKey", "parentIssueIdOrKey", "hierarchy"]) textOf("convertJiraIssueHierarchy", args, key)
  },
  createJiraBoard: (args) => {
    expectKeys("createJiraBoard", args, ["cloudId", "name", "type", "projectKey"])
    for (const key of ["cloudId", "name", "type", "projectKey"]) textOf("createJiraBoard", args, key)
    if (args["type"] !== "scrum" && args["type"] !== "kanban") fail("createJiraBoard.type must be scrum or kanban")
  },
  createJiraIssue: (args) => {
    expectKeys("createJiraIssue", args, ["cloudId", "projectKey", "summary", "issueType"], ["description", "priority", "labels", "parent"])
    for (const key of ["cloudId", "projectKey", "summary", "issueType"]) textOf("createJiraIssue", args, key)
    optionalText("createJiraIssue", args, "description")
    optionalText("createJiraIssue", args, "priority")
    optionalText("createJiraIssue", args, "parent")
    textArrayOf("createJiraIssue", args, "labels")
  },
  createJiraIssueLink: (args) => {
    expectKeys("createJiraIssueLink", args, ["cloudId", "linkType", "inwardIssue", "outwardIssue"])
    for (const key of ["cloudId", "linkType", "inwardIssue", "outwardIssue"]) textOf("createJiraIssueLink", args, key)
  },
  createJiraIssueRemoteIssueLink: (args) => {
    expectKeys("createJiraIssueRemoteIssueLink", args, ["cloudId", "issueIdOrKey", "url"], ["title"])
    for (const key of ["cloudId", "issueIdOrKey", "url"]) textOf("createJiraIssueRemoteIssueLink", args, key)
    optionalText("createJiraIssueRemoteIssueLink", args, "title")
  },
  editJiraEntityProperty: (args) => {
    expectKeys("editJiraEntityProperty", args, ["cloudId", "entityType", "entityId", "propertyKey", "value"])
    for (const key of ["cloudId", "entityType", "entityId", "propertyKey"]) textOf("editJiraEntityProperty", args, key)
    if (!Object.hasOwn(args, "value") || args["value"] === undefined) fail("editJiraEntityProperty.value must be a JSON value")
  },
  editJiraIssue: (args) => {
    expectKeys("editJiraIssue", args, ["cloudId", "issueIdOrKey"], ["fields"])
    textOf("editJiraIssue", args, "cloudId")
    textOf("editJiraIssue", args, "issueIdOrKey")
    if (!Object.hasOwn(args, "fields")) fail("editJiraIssue requires argument fields")
    const fields = args["fields"]
    if (Array.isArray(fields)) {
      if (fields.length === 0) fail("editJiraIssue.fields must not be empty")
      for (const entry of fields) {
        if (!isPlain(entry)) fail("editJiraIssue.fields entries must be objects")
        const held = expectKeys("editJiraIssue.fields entry", entry, [], ["id", "name", "value"])
        if (!Object.hasOwn(held, "value") || held["value"] === undefined) fail("editJiraIssue.fields entry requires value")
        const id = optionalText("editJiraIssue.fields entry", held, "id")
        const name = optionalText("editJiraIssue.fields entry", held, "name")
        if ((id === undefined) === (name === undefined)) fail("editJiraIssue.fields entry must name exactly one of id or name")
      }
    } else if (isPlain(fields)) {
      const held = expectKeys("editJiraIssue.fields", fields, ["assignee"])
      const assignee = held["assignee"]
      if (assignee !== null && typeof assignee !== "string" && !isPlain(assignee)) fail("editJiraIssue.fields.assignee must be null, a string or an object")
      if (isPlain(assignee)) expectKeys("editJiraIssue.fields.assignee", assignee, ["accountId"])
    } else {
      fail("editJiraIssue.fields must be an array or an object")
    }
  },
  manageJiraProjectVersion: (args) => {
    expectKeys("manageJiraProjectVersion", args, ["cloudId", "action", "projectIdOrKey", "name"], [
      "description",
      "releaseDate",
      "startDate",
      "released",
      "archived",
      "driver",
    ])
    for (const key of ["cloudId", "action", "projectIdOrKey", "name"]) textOf("manageJiraProjectVersion", args, key)
    const action = args["action"]
    if (action !== "create" && action !== "update" && action !== "delete") fail("manageJiraProjectVersion.action must be create, update or delete")
    for (const key of ["description", "releaseDate", "startDate", "driver"]) optionalText("manageJiraProjectVersion", args, key)
    boolOf("manageJiraProjectVersion", args, "released")
    boolOf("manageJiraProjectVersion", args, "archived")
  },
  manageJiraProjectVersionRelatedWork: (args) => {
    expectKeys("manageJiraProjectVersionRelatedWork", args, ["cloudId", "action", "versionId", "issueIdOrKey"])
    for (const key of ["cloudId", "action", "versionId", "issueIdOrKey"]) textOf("manageJiraProjectVersionRelatedWork", args, key)
    if (args["action"] !== "add" && args["action"] !== "remove") fail("manageJiraProjectVersionRelatedWork.action must be add or remove")
  },
  manageJiraSprint: (args) => {
    expectKeys("manageJiraSprint", args, ["cloudId", "action"], [
      "boardId",
      "sprintId",
      "name",
      "goal",
      "startDate",
      "endDate",
      "issueIdsOrKeys",
      "storyPoints",
    ])
    textOf("manageJiraSprint", args, "cloudId")
    const action = textOf("manageJiraSprint", args, "action")
    if (!["create", "addIssues", "start", "update", "close"].includes(action)) fail("manageJiraSprint.action is not a sprint action")
    intOf("manageJiraSprint", args, "boardId", false)
    intOf("manageJiraSprint", args, "sprintId", false)
    for (const key of ["name", "goal", "startDate", "endDate"]) optionalText("manageJiraSprint", args, key)
    textArrayOf("manageJiraSprint", args, "issueIdsOrKeys")
    if (Object.hasOwn(args, "storyPoints")) {
      const points = args["storyPoints"]
      if (!isPlain(points)) fail("manageJiraSprint.storyPoints must be an object")
      for (const [key, value] of Object.entries(points as Record<string, unknown>)) {
        if (!/^[A-Z][A-Z0-9_]*-[0-9]+$/.test(key) || typeof value !== "number" || !Number.isFinite(value) || value < 0) {
          fail("manageJiraSprint.storyPoints must map issue keys to non-negative numbers")
        }
      }
    }
  },
  transitionJiraIssue: (args) => {
    expectKeys("transitionJiraIssue", args, ["cloudId", "issueIdOrKey"], ["transition", "targetStatus"])
    textOf("transitionJiraIssue", args, "cloudId")
    textOf("transitionJiraIssue", args, "issueIdOrKey")
    const hasTransition = Object.hasOwn(args, "transition")
    const hasStatus = Object.hasOwn(args, "targetStatus")
    if (hasTransition === hasStatus) fail("transitionJiraIssue needs exactly one of transition or targetStatus")
    if (hasTransition) objectOf("transitionJiraIssue", args, "transition")
    if (hasStatus) objectOf("transitionJiraIssue", args, "targetStatus")
  },
  uploadAttachmentToJiraIssue: (args) => {
    expectKeys("uploadAttachmentToJiraIssue", args, ["cloudId", "issueIdOrKey", "filename", "content", "contentType"])
    for (const key of ["cloudId", "issueIdOrKey", "filename", "content", "contentType"]) textOf("uploadAttachmentToJiraIssue", args, key)
  },
  watchJiraIssue: (args) => {
    expectKeys("watchJiraIssue", args, ["cloudId", "issueIdOrKey", "action"])
    for (const key of ["cloudId", "issueIdOrKey", "action"]) textOf("watchJiraIssue", args, key)
    if (args["action"] !== "watch" && args["action"] !== "unwatch") fail("watchJiraIssue.action must be watch or unwatch")
  },
  deleteJiraComment: (args) => {
    expectKeys("deleteJiraComment", args, ["cloudId", "issueIdOrKey", "commentId"])
    for (const key of ["cloudId", "issueIdOrKey", "commentId"]) textOf("deleteJiraComment", args, key)
  },
  deleteJiraIssue: (args) => {
    expectKeys("deleteJiraIssue", args, ["cloudId", "issueIdOrKey"])
    for (const key of ["cloudId", "issueIdOrKey"]) textOf("deleteJiraIssue", args, key)
  },
  deleteJiraIssueAttachment: (args) => {
    expectKeys("deleteJiraIssueAttachment", args, ["cloudId", "issueIdOrKey", "attachmentId"])
    for (const key of ["cloudId", "issueIdOrKey", "attachmentId"]) textOf("deleteJiraIssueAttachment", args, key)
  },
  createJiraProject: (args) => {
    expectKeys("createJiraProject", args, ["cloudId", "projectKey", "name"], ["projectTypeKey", "description"])
    for (const key of ["cloudId", "projectKey", "name"]) textOf("createJiraProject", args, key)
    optionalText("createJiraProject", args, "projectTypeKey")
    optionalText("createJiraProject", args, "description")
  },
  updateJiraProject: (args) => {
    expectKeys("updateJiraProject", args, ["cloudId", "projectKey", "name"], ["description"])
    for (const key of ["cloudId", "projectKey", "name"]) textOf("updateJiraProject", args, key)
    optionalText("updateJiraProject", args, "description")
  },
  updateJiraScreen: (args) => {
    expectKeys("updateJiraScreen", args, ["cloudId", "screenId"], ["name", "description"])
    textOf("updateJiraScreen", args, "cloudId")
    textOf("updateJiraScreen", args, "screenId")
    const name = optionalText("updateJiraScreen", args, "name")
    const description = optionalText("updateJiraScreen", args, "description")
    if (name === undefined && description === undefined) fail("updateJiraScreen names neither name nor description")
  },
  downloadJiraIssueAttachment: (args) => {
    expectKeys("downloadJiraIssueAttachment", args, ["cloudId", "issueIdOrKey", "attachmentId"])
    for (const key of ["cloudId", "issueIdOrKey", "attachmentId"]) textOf("downloadJiraIssueAttachment", args, key)
  },
}

const readValidators: Record<string, (args: Record<string, unknown>) => void> = {
  atlassianUserInfo: (args) => {
    expectKeys("atlassianUserInfo", args, [])
  },
  getAccessibleAtlassianResources: (args) => {
    expectKeys("getAccessibleAtlassianResources", args, [])
  },
  getJiraIssue: (args) => {
    expectKeys("getJiraIssue", args, ["cloudId", "issueIdOrKey"])
    textOf("getJiraIssue", args, "cloudId")
    textOf("getJiraIssue", args, "issueIdOrKey")
  },
  searchJiraIssuesUsingJql: (args) => {
    expectKeys("searchJiraIssuesUsingJql", args, ["cloudId", "jql"], ["fields", "maxResults", "nextPageToken", "view"])
    textOf("searchJiraIssuesUsingJql", args, "cloudId")
    textOf("searchJiraIssuesUsingJql", args, "jql")
    textArrayOf("searchJiraIssuesUsingJql", args, "fields")
    intOf("searchJiraIssuesUsingJql", args, "maxResults", false)
    optionalText("searchJiraIssuesUsingJql", args, "nextPageToken")
    optionalText("searchJiraIssuesUsingJql", args, "view")
  },
  listJiraBoards: (args) => {
    expectKeys("listJiraBoards", args, ["cloudId"], ["maxResults", "nextPageToken", "startAt", "state"])
    textOf("listJiraBoards", args, "cloudId")
  },
  listJiraBoardSprints: (args) => {
    expectKeys("listJiraBoardSprints", args, ["cloudId", "boardId"], ["state", "maxResults", "startAt"])
    textOf("listJiraBoardSprints", args, "cloudId")
    intOf("listJiraBoardSprints", args, "boardId", true)
    optionalText("listJiraBoardSprints", args, "state")
  },
  listJiraProjects: (args) => {
    expectKeys("listJiraProjects", args, ["cloudId"], ["maxResults", "startAt"])
    textOf("listJiraProjects", args, "cloudId")
    intOf("listJiraProjects", args, "maxResults", false)
    nonNegativeIntOf("listJiraProjects", args, "startAt")
  },
  getJiraProjectVersions: (args) => {
    expectKeys("getJiraProjectVersions", args, ["cloudId", "projectIdOrKey"], ["maxResults", "startAt"])
    textOf("getJiraProjectVersions", args, "cloudId")
    textOf("getJiraProjectVersions", args, "projectIdOrKey")
  },
  listJiraFilters: (args) => {
    expectKeys("listJiraFilters", args, ["cloudId"], ["maxResults", "startAt"])
    textOf("listJiraFilters", args, "cloudId")
  },
  getContentFormatGuide: (args) => {
    expectKeys("getContentFormatGuide", args, [])
  },
  getJiraBoardConfig: (args) => {
    expectKeys("getJiraBoardConfig", args, ["cloudId", "boardId"])
    textOf("getJiraBoardConfig", args, "cloudId")
    intOf("getJiraBoardConfig", args, "boardId", true)
  },
  getJiraBoardIssueData: (args) => {
    expectKeys("getJiraBoardIssueData", args, ["cloudId", "boardId"], ["startAt", "maxResults", "jql"])
    textOf("getJiraBoardIssueData", args, "cloudId")
    intOf("getJiraBoardIssueData", args, "boardId", true)
    intOf("getJiraBoardIssueData", args, "startAt", false)
    intOf("getJiraBoardIssueData", args, "maxResults", false)
    optionalText("getJiraBoardIssueData", args, "jql")
  },
  getJiraBoardSprintData: (args) => {
    expectKeys("getJiraBoardSprintData", args, ["cloudId", "boardId"], ["startAt", "maxResults", "state"])
    textOf("getJiraBoardSprintData", args, "cloudId")
    intOf("getJiraBoardSprintData", args, "boardId", true)
    intOf("getJiraBoardSprintData", args, "startAt", false)
    intOf("getJiraBoardSprintData", args, "maxResults", false)
    optionalText("getJiraBoardSprintData", args, "state")
  },
  getJiraCurrentUser: (args) => {
    expectKeys("getJiraCurrentUser", args, [])
  },
  getJiraEntityProperty: (args) => {
    expectKeys("getJiraEntityProperty", args, ["cloudId", "entityType", "entityId", "propertyKey"])
    for (const key of ["cloudId", "entityType", "entityId", "propertyKey"]) textOf("getJiraEntityProperty", args, key)
  },
  getJiraIssueTypeMetaWithFields: (args) => {
    expectKeys("getJiraIssueTypeMetaWithFields", args, ["cloudId"], ["projectIdOrKey", "issueTypeId"])
    textOf("getJiraIssueTypeMetaWithFields", args, "cloudId")
    optionalText("getJiraIssueTypeMetaWithFields", args, "projectIdOrKey")
    optionalText("getJiraIssueTypeMetaWithFields", args, "issueTypeId")
  },
  getJiraProjectVersionRelatedWork: (args) => {
    expectKeys("getJiraProjectVersionRelatedWork", args, ["cloudId", "versionId"])
    textOf("getJiraProjectVersionRelatedWork", args, "cloudId")
    textOf("getJiraProjectVersionRelatedWork", args, "versionId")
  },
  getJiraScreen: (args) => {
    expectKeys("getJiraScreen", args, ["cloudId", "screenId"])
    textOf("getJiraScreen", args, "cloudId")
    textOf("getJiraScreen", args, "screenId")
  },
  getJiraUser: (args) => {
    expectKeys("getJiraUser", args, ["cloudId", "accountId"])
    textOf("getJiraUser", args, "cloudId")
    textOf("getJiraUser", args, "accountId")
  },
  getJiraWorkflowEditorLink: (args) => {
    expectKeys("getJiraWorkflowEditorLink", args, ["cloudId", "workflowId"])
    textOf("getJiraWorkflowEditorLink", args, "cloudId")
    textOf("getJiraWorkflowEditorLink", args, "workflowId")
  },
  getJiraWorkflows: (args) => {
    expectKeys("getJiraWorkflows", args, ["cloudId"])
    textOf("getJiraWorkflows", args, "cloudId")
  },
  listJiraDashboards: (args) => {
    expectKeys("listJiraDashboards", args, ["cloudId"], ["startAt", "maxResults", "filter"])
    textOf("listJiraDashboards", args, "cloudId")
    intOf("listJiraDashboards", args, "startAt", false)
    intOf("listJiraDashboards", args, "maxResults", false)
    optionalText("listJiraDashboards", args, "filter")
  },
  listJiraIssueAssignableUsers: (args) => {
    expectKeys("listJiraIssueAssignableUsers", args, ["cloudId"], ["issueIdOrKey", "query", "maxResults"])
    textOf("listJiraIssueAssignableUsers", args, "cloudId")
    optionalText("listJiraIssueAssignableUsers", args, "issueIdOrKey")
    optionalText("listJiraIssueAssignableUsers", args, "query")
    intOf("listJiraIssueAssignableUsers", args, "maxResults", false)
  },
  listJiraIssueChangelogs: (args) => {
    expectKeys("listJiraIssueChangelogs", args, ["cloudId", "issueIdOrKey"], ["startAt", "maxResults"])
    textOf("listJiraIssueChangelogs", args, "cloudId")
    textOf("listJiraIssueChangelogs", args, "issueIdOrKey")
    intOf("listJiraIssueChangelogs", args, "startAt", false)
    intOf("listJiraIssueChangelogs", args, "maxResults", false)
  },
  listJiraIssueComments: (args) => {
    expectKeys("listJiraIssueComments", args, ["cloudId", "issueIdOrKey"], ["startAt", "maxResults"])
    textOf("listJiraIssueComments", args, "cloudId")
    textOf("listJiraIssueComments", args, "issueIdOrKey")
    intOf("listJiraIssueComments", args, "startAt", false)
    intOf("listJiraIssueComments", args, "maxResults", false)
  },
  listJiraIssueLinkTypes: (args) => {
    expectKeys("listJiraIssueLinkTypes", args, ["cloudId"])
    textOf("listJiraIssueLinkTypes", args, "cloudId")
  },
  listJiraIssueRemoteIssueLinks: (args) => {
    expectKeys("listJiraIssueRemoteIssueLinks", args, ["cloudId", "issueIdOrKey"])
    textOf("listJiraIssueRemoteIssueLinks", args, "cloudId")
    textOf("listJiraIssueRemoteIssueLinks", args, "issueIdOrKey")
  },
  listJiraIssueTransitions: (args) => {
    expectKeys("listJiraIssueTransitions", args, ["cloudId", "issueIdOrKey"], ["expand"])
    textOf("listJiraIssueTransitions", args, "cloudId")
    textOf("listJiraIssueTransitions", args, "issueIdOrKey")
    optionalText("listJiraIssueTransitions", args, "expand")
  },
  listJiraIssueWorklogs: (args) => {
    expectKeys("listJiraIssueWorklogs", args, ["cloudId", "issueIdOrKey"], ["startAt", "maxResults"])
    textOf("listJiraIssueWorklogs", args, "cloudId")
    textOf("listJiraIssueWorklogs", args, "issueIdOrKey")
    intOf("listJiraIssueWorklogs", args, "startAt", false)
    intOf("listJiraIssueWorklogs", args, "maxResults", false)
  },
  listJiraProjectComponents: (args) => {
    expectKeys("listJiraProjectComponents", args, ["cloudId", "projectIdOrKey"])
    textOf("listJiraProjectComponents", args, "cloudId")
    textOf("listJiraProjectComponents", args, "projectIdOrKey")
  },
  listJiraProjectIssueTypesMetadata: (args) => {
    expectKeys("listJiraProjectIssueTypesMetadata", args, ["cloudId", "projectIdOrKey"])
    textOf("listJiraProjectIssueTypesMetadata", args, "cloudId")
    textOf("listJiraProjectIssueTypesMetadata", args, "projectIdOrKey")
  },
  listJiraStatuses: (args) => {
    expectKeys("listJiraStatuses", args, ["cloudId"], ["startAt", "maxResults"])
    textOf("listJiraStatuses", args, "cloudId")
    intOf("listJiraStatuses", args, "startAt", false)
    intOf("listJiraStatuses", args, "maxResults", false)
  },
  lookupJiraAccountId: (args) => {
    expectKeys("lookupJiraAccountId", args, ["cloudId", "query"], ["maxResults"])
    textOf("lookupJiraAccountId", args, "cloudId")
    textOf("lookupJiraAccountId", args, "query")
    intOf("lookupJiraAccountId", args, "maxResults", false)
  },
}

const DECLARED_TOOLS = new Set(mcpTools.map((tool) => tool.name))

function siteFor(state: JiraState, alias: Alias, cloudId: string): void {
  const sites = state.accounts[alias].sites.map((site) => site.cloudId)
  if (!sites.includes(cloudId)) fail(`fixture cloudId ${cloudId} is not a site for ${alias}`)
}

function issueOf(resources: JiraResources, key: string): Record<string, unknown> {
  const found = (resources.issues as unknown as readonly Record<string, unknown>[]).find((issue) => issue["key"] === key)
  if (found === undefined) fail(`fixture ${key} issue does not exist`)
  return found as Record<string, unknown>
}

function personById(resources: JiraResources, accountId: string): { accountId: string; displayName: string } {
  return (
    (resources.people as readonly { accountId: string; displayName: string }[]).find((person) => person.accountId === accountId) ??
    fail(`fixture person ${accountId} does not exist`)
  )
}

function personByName(resources: JiraResources, name: string): { accountId: string; displayName: string } {
  return (
    (resources.people as readonly { accountId: string; displayName: string }[]).find((person) => person.displayName === name) ??
    fail(`fixture person ${name} does not exist`)
  )
}

function nextNumericId(items: readonly Record<string, unknown>[], prefix = "", first = "1"): string {
  let max = 0
  for (const item of items) {
    const id = String(item["id"] ?? "")
    const match = new RegExp(`^${prefix}(\\d+)$`).exec(id)
    if (match !== null) max = Math.max(max, Number(match[1]))
  }
  return max === 0 ? first : `${prefix}${max + 1}`
}

function issueJson(issue: Record<string, unknown>) {
  const assignee = issue["assignee"]
  const reporter = issue["reporter"]
  return {
    id: issue["id"],
    key: issue["key"],
    fields: {
      summary: issue["summary"],
      description: issue["description"],
      updated: issue["updated"],
      status: { name: issue["status"], statusCategory: { name: issue["category"] } },
      issuetype: { name: issue["type"] },
      priority: { name: issue["priority"] },
      assignee: assignee === null ? null : assignee,
      reporter: reporter === null ? null : reporter,
    },
  }
}

function readTool(state: JiraState, alias: Alias, tool: string, args: Record<string, unknown>): unknown {
  const resources = state.resources[alias]
  const account = state.accounts[alias]
  if (tool === "atlassianUserInfo") {
    return { data: { accountId: account.person.accountId, displayName: account.person.displayName } }
  }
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
    const cloudId = textOf(tool, args, "cloudId")
    const key = textOf(tool, args, "issueIdOrKey")
    const found = (resources.issues as unknown as readonly Record<string, unknown>[]).find((issue) => issue["key"] === key && issue["siteId"] === cloudId)
    if (found === undefined) fail(`fixture has no issue ${key} on ${cloudId}`)
    return { data: issueJson(found as Record<string, unknown>) }
  }
  if (tool === "searchJiraIssuesUsingJql") {
    const cloudId = textOf(tool, args, "cloudId")
    const jql = textOf(tool, args, "jql")
    const person = account.person
    const involves = /reporter\s*=\s*currentUser\(\)/i.test(jql)
    const assignedOnly = !involves && /assignee\s*=\s*currentUser\(\)/i.test(jql)
    if (!involves && !assignedOnly) fail(`fixture cannot read the JQL ${jql}`)
    const window = /updated\s*>=\s*"-(\d+)m"/i.exec(jql)
    const from = window === null ? Number.NEGATIVE_INFINITY : Date.now() - Number(window[1]) * 60_000
    const descending = /ORDER\s+BY\s+updated\s+DESC/i.test(jql)
    const epoch = (value: unknown) => {
      const raw = String(value ?? "")
      const parsed = Date.parse(raw.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"))
      return Number.isFinite(parsed) ? parsed : Number.NaN
    }
    const matched = (resources.issues as unknown as readonly Record<string, unknown>[])
      .filter((issue) => issue["siteId"] === cloudId)
      .filter((issue) => {
        const assignee = issue["assignee"] as { accountId?: string } | null
        const reporter = issue["reporter"] as { accountId?: string } | null
        if (assignedOnly) return assignee?.accountId === person.accountId
        return assignee?.accountId === person.accountId || reporter?.accountId === person.accountId || issue["watching"] === true
      })
      .filter((issue) => epoch(issue["updated"]) >= from)
      .sort((left, right) => {
        const delta = epoch(descending ? right["updated"] : left["updated"]) - epoch(descending ? left["updated"] : right["updated"])
        return delta !== 0 ? delta : String(left["key"]).localeCompare(String(right["key"]))
      })
    const max = typeof args["maxResults"] === "number" && Number.isInteger(args["maxResults"]) && args["maxResults"] > 0 ? args["maxResults"] : 100
    const start = typeof args["nextPageToken"] === "string" && args["nextPageToken"] !== "" ? Number(args["nextPageToken"]) : 0
    const page = matched.slice(start, start + max)
    const more = start + page.length < matched.length
    return {
      data: {
        issues: page.map((issue) => issueJson(issue)),
        ...(more ? { nextPageToken: String(start + page.length) } : { isLast: true }),
      },
    }
  }
  if (tool === "listJiraBoards") {
    const cloudId = textOf(tool, args, "cloudId")
    const boards = (resources.boards as unknown as readonly Record<string, unknown>[]).filter((board) => board["siteId"] === cloudId)
    return {
      data: {
        values: boards.map((board) => ({
          id: board["id"],
          name: board["name"],
          type: board["type"],
          location: { projectKey: board["projectKey"] },
        })),
        isLast: true,
      },
    }
  }
  if (tool === "listJiraBoardSprints") {
    const cloudId = textOf(tool, args, "cloudId")
    const boardId = intOf(tool, args, "boardId", true)
    const board = (resources.boards as unknown as readonly Record<string, unknown>[]).find((entry) => entry["id"] === boardId && entry["siteId"] === cloudId)
    if (board === undefined) fail(`fixture has no board ${String(boardId)} on ${cloudId}`)
    const stateFilter = typeof args["state"] === "string" ? args["state"].toLowerCase() : "all"
    if (!["all", "active", "future", "closed"].includes(stateFilter)) fail(`fixture does not know sprint state ${stateFilter}`)
    const sprints = (resources.sprints as unknown as readonly Record<string, unknown>[])
      .filter((sprint) => sprint["boardId"] === boardId && sprint["siteId"] === cloudId)
      .filter((sprint) => stateFilter === "all" || String(sprint["state"]).toLowerCase() === stateFilter)
    return {
      data: {
        values: sprints,
        isLast: true,
      },
    }
  }
  if (tool === "listJiraProjects") {
    const cloudId = textOf(tool, args, "cloudId")
    const startAt = nonNegativeIntOf(tool, args, "startAt") ?? 0
    const maxResults = intOf(tool, args, "maxResults", false) ?? 50
    const projects = (resources.projects as unknown as readonly Record<string, unknown>[]).filter((project) => project["siteId"] === cloudId)
    const page = projects.slice(startAt, startAt + maxResults)
    return {
      data: {
        values: page.map((project) => ({ id: project["id"], key: project["key"], name: project["name"] })),
        isLast: startAt + page.length >= projects.length,
      },
    }
  }
  if (tool === "getJiraProjectVersions") {
    const cloudId = textOf(tool, args, "cloudId")
    const projectIdOrKey = textOf(tool, args, "projectIdOrKey")
    const project = (resources.projects as unknown as readonly Record<string, unknown>[]).find(
      (entry) => entry["siteId"] === cloudId && (entry["key"] === projectIdOrKey || entry["id"] === projectIdOrKey),
    )
    if (project === undefined) fail(`fixture has no project ${projectIdOrKey} on ${cloudId}`)
    const versions = (resources.versions as unknown as readonly Record<string, unknown>[]).filter(
      (version) => version["projectKey"] === project["key"] && version["siteId"] === cloudId,
    )
    return { data: { values: versions, isLast: true } }
  }
  if (tool === "listJiraFilters") {
    const cloudId = textOf(tool, args, "cloudId")
    const filters = (resources.filters as unknown as readonly Record<string, unknown>[]).filter((filter) => filter["siteId"] === cloudId)
    return { data: { values: filters, isLast: true } }
  }
  if (tool === "getJiraCurrentUser") {
    return { data: { accountId: account.person.accountId, displayName: account.person.displayName } }
  }
  if (tool === "getContentFormatGuide") {
    return { data: { default: "markdown", formats: ["markdown", "html"] } }
  }
  if (tool === "getJiraBoardConfig") {
    const cloudId = textOf(tool, args, "cloudId")
    const boardId = intOf(tool, args, "boardId", true) as number
    const board = (resources.boards as unknown as readonly Record<string, unknown>[]).find((entry) => entry["id"] === boardId && entry["siteId"] === cloudId)
    if (board === undefined) fail(`fixture has no board ${boardId} on ${cloudId}`)
    return { data: { id: board["id"], name: board["name"], type: board["type"], location: { projectKey: board["projectKey"] } } }
  }
  if (tool === "getJiraBoardIssueData") {
    const cloudId = textOf(tool, args, "cloudId")
    const boardId = intOf(tool, args, "boardId", true) as number
    const board = (resources.boards as unknown as readonly Record<string, unknown>[]).find((entry) => entry["id"] === boardId && entry["siteId"] === cloudId)
    if (board === undefined) fail(`fixture has no board ${boardId} on ${cloudId}`)
    if (args["jql"] !== undefined) fail("fixture does not model board issue JQL")
    const prefix = `${String(board["projectKey"])}-`
    const issues = (resources.issues as unknown as readonly Record<string, unknown>[])
      .filter((issue) => issue["siteId"] === cloudId && String(issue["key"]).startsWith(prefix))
      .map((issue) => issueJson(issue))
    return { data: { issues, isLast: true } }
  }
  if (tool === "getJiraBoardSprintData") {
    const cloudId = textOf(tool, args, "cloudId")
    const boardId = intOf(tool, args, "boardId", true) as number
    const board = (resources.boards as unknown as readonly Record<string, unknown>[]).find((entry) => entry["id"] === boardId && entry["siteId"] === cloudId)
    if (board === undefined) fail(`fixture has no board ${boardId} on ${cloudId}`)
    const stateFilter = typeof args["state"] === "string" ? args["state"].toLowerCase() : "all"
    if (!["all", "active", "future", "closed"].includes(stateFilter)) fail(`fixture does not know sprint state ${stateFilter}`)
    const values = (resources.sprints as unknown as readonly Record<string, unknown>[])
      .filter((sprint) => sprint["boardId"] === boardId && sprint["siteId"] === cloudId)
      .filter((sprint) => stateFilter === "all" || String(sprint["state"]).toLowerCase() === stateFilter)
    return { data: { values, isLast: true } }
  }
  if (tool === "getJiraEntityProperty") {
    const cloudId = textOf(tool, args, "cloudId")
    const entityType = textOf(tool, args, "entityType")
    const entityId = textOf(tool, args, "entityId")
    const propertyKey = textOf(tool, args, "propertyKey")
    const property = (resources.properties as unknown as readonly Record<string, unknown>[]).find(
      (entry) => entry["entityType"] === entityType && entry["entityId"] === entityId && entry["key"] === propertyKey,
    )
    if (property === undefined) fail(`fixture has no property ${propertyKey} on ${entityType} ${entityId} on ${cloudId}`)
    return { data: property }
  }
  if (tool === "getJiraProjectVersionRelatedWork") {
    const cloudId = textOf(tool, args, "cloudId")
    const versionId = textOf(tool, args, "versionId")
    const version = (resources.versions as unknown as readonly Record<string, unknown>[]).find((entry) => entry["id"] === versionId && entry["siteId"] === cloudId)
    if (version === undefined) fail(`fixture has no version ${versionId} on ${cloudId}`)
    const values = (resources.versionLinks as unknown as readonly Record<string, unknown>[]).filter(
      (entry) => entry["versionId"] === versionId && entry["siteId"] === cloudId,
    )
    return { data: { values, isLast: true } }
  }
  if (tool === "getJiraScreen") {
    const cloudId = textOf(tool, args, "cloudId")
    const screenId = textOf(tool, args, "screenId")
    const screen = (resources.screens as unknown as readonly Record<string, unknown>[]).find((entry) => entry["id"] === screenId && entry["siteId"] === cloudId)
    if (screen === undefined) fail(`fixture has no screen ${screenId} on ${cloudId}`)
    return { data: screen }
  }
  if (tool === "getJiraUser") {
    const cloudId = textOf(tool, args, "cloudId")
    const accountId = textOf(tool, args, "accountId")
    const person = personById(resources, accountId)
    return { data: { cloudId, ...person } }
  }
  if (tool === "listJiraIssueAssignableUsers") {
    const cloudId = textOf(tool, args, "cloudId")
    const issueKey = optionalText(tool, args, "issueIdOrKey")
    if (issueKey !== undefined) {
      const issue = issueOf(resources, issueKey)
      if (issue["siteId"] !== cloudId) fail(`fixture issue ${issueKey} is not on ${cloudId}`)
    }
    const query = optionalText(tool, args, "query")?.toLowerCase()
    const values = (resources.people as readonly { accountId: string; displayName: string }[]).filter(
      (person) => query === undefined || person.accountId.toLowerCase().includes(query) || person.displayName.toLowerCase().includes(query),
    )
    return { data: { values, isLast: true } }
  }
  if (tool === "listJiraIssueComments") {
    const cloudId = textOf(tool, args, "cloudId")
    const issueKey = textOf(tool, args, "issueIdOrKey")
    const issue = issueOf(resources, issueKey)
    if (issue["siteId"] !== cloudId) fail(`fixture issue ${issueKey} is not on ${cloudId}`)
    const values = (resources.comments as unknown as readonly Record<string, unknown>[]).filter(
      (comment) => comment["issueKey"] === issueKey && comment["siteId"] === cloudId,
    )
    return { data: { values, isLast: true } }
  }
  if (tool === "listJiraIssueLinkTypes") {
    const cloudId = textOf(tool, args, "cloudId")
    const names = [...new Set((resources.issueLinks as unknown as readonly Record<string, unknown>[])
      .filter((link) => link["siteId"] === cloudId)
      .map((link) => String(link["linkType"])))]
    return { data: { values: names.map((name) => ({ name })), isLast: true } }
  }
  if (tool === "listJiraIssueRemoteIssueLinks") {
    const cloudId = textOf(tool, args, "cloudId")
    const issueKey = textOf(tool, args, "issueIdOrKey")
    const issue = issueOf(resources, issueKey)
    if (issue["siteId"] !== cloudId) fail(`fixture issue ${issueKey} is not on ${cloudId}`)
    const values = (resources.remoteLinks as unknown as readonly Record<string, unknown>[]).filter(
      (link) => link["issueKey"] === issueKey && link["siteId"] === cloudId,
    )
    return { data: { values, isLast: true } }
  }
  if (tool === "listJiraIssueTransitions") {
    const cloudId = textOf(tool, args, "cloudId")
    const issueKey = textOf(tool, args, "issueIdOrKey")
    const issue = issueOf(resources, issueKey)
    if (issue["siteId"] !== cloudId) fail(`fixture issue ${issueKey} is not on ${cloudId}`)
    const status = String(issue["status"])
    const transitions =
      status === "To Do"
        ? [{ name: "Start Progress", to: { name: "In Progress" } }]
        : status === "In Progress"
          ? [{ name: "In Review", to: { name: "In Review" } }, { name: "Done", to: { name: "Done" } }]
          : []
    return { data: { transitions, isLast: true } }
  }
  if (tool === "listJiraIssueWorklogs") {
    const cloudId = textOf(tool, args, "cloudId")
    const issueKey = textOf(tool, args, "issueIdOrKey")
    const issue = issueOf(resources, issueKey)
    if (issue["siteId"] !== cloudId) fail(`fixture issue ${issueKey} is not on ${cloudId}`)
    const values = (resources.worklogs as unknown as readonly Record<string, unknown>[]).filter(
      (worklog) => worklog["issueKey"] === issueKey && worklog["siteId"] === cloudId,
    )
    return { data: { values, isLast: true } }
  }
  if (tool === "listJiraStatuses") {
    const cloudId = textOf(tool, args, "cloudId")
    const seen = new Map<string, string>()
    for (const issue of resources.issues as unknown as readonly Record<string, unknown>[]) {
      if (issue["siteId"] === cloudId) seen.set(String(issue["status"]), String(issue["category"]))
    }
    return {
      data: {
        values: [...seen.entries()].map(([name, category]) => ({ name, statusCategory: { name: category } })),
        isLast: true,
      },
    }
  }
  if (tool === "lookupJiraAccountId") {
    const cloudId = textOf(tool, args, "cloudId")
    const query = textOf(tool, args, "query").toLowerCase()
    const values = (resources.people as readonly { accountId: string; displayName: string }[])
      .filter((person) => person.accountId.toLowerCase().includes(query) || person.displayName.toLowerCase().includes(query))
      .map((person) => ({ cloudId, ...person }))
    return { data: { values, isLast: true } }
  }
  return fail(`fixture does not model the ${tool} read`)
}

function applyMutation(state: JiraState, alias: Alias, tool: string, args: Record<string, unknown>): unknown {
  const resources = state.resources[alias]
  const person = state.accounts[alias].person
  const cloudId = textOf(tool, args, "cloudId")
  const issueKeyOf = () => textOf(tool, args, "issueIdOrKey")
  const mutateIssue = (key: string, update: (issue: Record<string, unknown>) => void) => {
    const issue = issueOf(resources, key)
    update(issue)
    return issue
  }
  switch (tool) {
    case "addOrEditJiraIssueComment": {
      const issueKey = issueKeyOf()
      issueOf(resources, issueKey)
      const body = textOf(tool, args, "commentBody")
      const commentId = optionalText(tool, args, "commentId")
      if (commentId !== undefined) {
        const comment = (resources.comments as unknown as Record<string, unknown>[]).find((entry) => entry["id"] === commentId && entry["issueKey"] === issueKey)
        if (comment === undefined) fail(`fixture has no comment ${commentId} on ${issueKey}`)
        comment["body"] = body
        return { data: { id: commentId, body } }
      }
      const id = nextNumericId(resources.comments as unknown as readonly Record<string, unknown>[], "", "9001")
      resources.comments.push({ id, issueKey, siteId: cloudId, body, author: person.accountId })
      return { data: { id, body } }
    }
    case "addOrEditJiraIssueWorklog": {
      const issueKey = issueKeyOf()
      issueOf(resources, issueKey)
      const timeSpent = textOf(tool, args, "timeSpent")
      const worklogId = optionalText(tool, args, "worklogId")
      if (worklogId !== undefined) {
        const worklog = (resources.worklogs as unknown as Record<string, unknown>[]).find((entry) => entry["id"] === worklogId && entry["issueKey"] === issueKey)
        if (worklog === undefined) fail(`fixture has no worklog ${worklogId} on ${issueKey}`)
        worklog["timeSpent"] = timeSpent
        const started = optionalText(tool, args, "started")
        if (started !== undefined) worklog["started"] = started
        const comment = optionalText(tool, args, "comment")
        if (comment !== undefined) worklog["comment"] = comment
        return { data: { id: worklogId, timeSpent } }
      }
      const id = nextNumericId(resources.worklogs as unknown as readonly Record<string, unknown>[], "", "8001")
      resources.worklogs.push({
        id,
        issueKey,
        siteId: cloudId,
        timeSpent,
        started: optionalText(tool, args, "started") ?? "",
        comment: optionalText(tool, args, "comment") ?? "",
        author: person.accountId,
      })
      return { data: { id, timeSpent } }
    }
    case "convertJiraIssueHierarchy": {
      const key = issueKeyOf()
      const parent = textOf(tool, args, "parentIssueIdOrKey")
      const hierarchy = textOf(tool, args, "hierarchy")
      issueOf(resources, parent)
      const issue = mutateIssue(key, (held) => {
        held["parent"] = parent
        held["hierarchy"] = hierarchy
      })
      return { data: { key, parent: issue["parent"], hierarchy: issue["hierarchy"] } }
    }
    case "createJiraBoard": {
      const name = textOf(tool, args, "name")
      const type = textOf(tool, args, "type")
      const projectKey = textOf(tool, args, "projectKey")
      const id = Number(nextNumericId(resources.boards as unknown as readonly Record<string, unknown>[]))
      resources.boards.push({ id, siteId: cloudId, name, type, projectKey })
      return { data: { id, name, type, projectKey } }
    }
    case "createJiraIssue": {
      const projectKey = textOf(tool, args, "projectKey")
      const project = (resources.projects as unknown as readonly Record<string, unknown>[]).find((entry) => entry["key"] === projectKey && entry["siteId"] === cloudId)
      if (project === undefined) fail(`fixture has no project ${projectKey} on ${cloudId}`)
      const summary = textOf(tool, args, "summary")
      const issueType = textOf(tool, args, "issueType")
      const id = nextNumericId(resources.issues as unknown as readonly Record<string, unknown>[], "", "1045")
      let number = 0
      for (const issue of resources.issues as unknown as readonly Record<string, unknown>[]) {
        const key = String(issue["key"] ?? "")
        const match = new RegExp(`^${projectKey}-(\\d+)$`).exec(key)
        if (match !== null) number = Math.max(number, Number(match[1]))
      }
      const key = `${projectKey}-${number + 1}`
      const created = {
        id,
        key,
        siteId: cloudId,
        summary,
        description: optionalText(tool, args, "description") ?? "",
        updated: WRITE_UPDATED,
        status: "To Do",
        category: "To Do",
        type: issueType,
        priority: optionalText(tool, args, "priority") ?? "Medium",
        assignee: null,
        reporter: person,
        watching: false,
        parent: optionalText(tool, args, "parent") ?? null,
        hierarchy: null,
        labels: textArrayOf(tool, args, "labels") ?? [],
      }
      resources.issues.push(created)
      const site = state.accounts[alias].sites.find((entry) => entry.cloudId === cloudId)
      return { data: { id, key, self: `${site?.url ?? "https://fixture.atlassian.net"}/rest/api/3/issue/${id}` } }
    }
    case "createJiraIssueLink": {
      const linkType = textOf(tool, args, "linkType")
      const inwardIssue = textOf(tool, args, "inwardIssue")
      const outwardIssue = textOf(tool, args, "outwardIssue")
      issueOf(resources, inwardIssue)
      issueOf(resources, outwardIssue)
      const id = nextNumericId(resources.issueLinks as unknown as readonly Record<string, unknown>[], "", "7001")
      resources.issueLinks.push({ id, siteId: cloudId, linkType, inwardIssue, outwardIssue })
      return { data: { id, linkType, inwardIssue, outwardIssue } }
    }
    case "createJiraIssueRemoteIssueLink": {
      const issueKey = issueKeyOf()
      issueOf(resources, issueKey)
      const url = textOf(tool, args, "url")
      const title = optionalText(tool, args, "title") ?? ""
      const id = `rl-${resources.remoteLinks.length + 1}`
      resources.remoteLinks.push({ id, issueKey, siteId: cloudId, url, title })
      return { data: { id, issueKey, url, title } }
    }
    case "editJiraEntityProperty": {
      const entityType = textOf(tool, args, "entityType")
      const entityId = textOf(tool, args, "entityId")
      const propertyKey = textOf(tool, args, "propertyKey")
      if (entityType !== "issue") fail(`fixture does not model property entities of type ${entityType}`)
      const issue = issueOf(resources, entityId)
      if (issue["siteId"] !== cloudId) fail(`fixture issue ${entityId} is not on ${cloudId}`)
      const value = clone(args["value"])
      const existing = (resources.properties as unknown as Record<string, unknown>[]).find(
        (entry) => entry["entityType"] === entityType && entry["entityId"] === entityId && entry["key"] === propertyKey,
      )
      if (existing === undefined) {
        resources.properties.push({ entityType, entityId, key: propertyKey, value })
      } else {
        existing["value"] = value
      }
      return { data: { entityType, entityId, key: propertyKey, value } }
    }
    case "editJiraIssue": {
      const key = issueKeyOf()
      const issue = issueOf(resources, key)
      const fields = args["fields"]
      if (Array.isArray(fields)) {
        const summaries: string[] = []
        for (const entry of fields) {
          if (!isPlain(entry)) fail("editJiraIssue.fields entry is invalid")
          const held = entry as Record<string, unknown>
          const name = typeof held["name"] === "string" ? held["name"] : undefined
          const id = typeof held["id"] === "string" ? held["id"] : undefined
          if (name !== "Summary" && id !== "summary" && name !== "summary") fail(`fixture editJiraIssue does not support field ${name ?? id ?? "unknown"}`)
          if (typeof held["value"] !== "string" || held["value"] === "") fail("editJiraIssue Summary value must be a non-empty string")
          summaries.push(held["value"])
        }
        const summary = summaries.at(-1)
        if (summary === undefined) fail("editJiraIssue.fields must not be empty")
        issue["summary"] = summary
      } else if (isPlain(fields)) {
        const assignee = fields["assignee"]
        let nextAssignee: unknown
        if (assignee === null) {
          nextAssignee = null
        } else if (typeof assignee === "string") {
          nextAssignee = { ...personByName(resources, assignee) }
        } else if (isPlain(assignee)) {
          const accountId = textOf("editJiraIssue.fields.assignee", assignee, "accountId")
          nextAssignee = { ...personById(resources, accountId) }
        } else {
          fail("editJiraIssue.fields.assignee is invalid")
        }
        issue["assignee"] = nextAssignee
      } else {
        fail("editJiraIssue.fields is invalid")
      }
      return { data: { key, updated: issue["updated"] } }
    }
    case "manageJiraProjectVersion": {
      const action = textOf(tool, args, "action")
      if (action !== "create") fail(`fixture manageJiraProjectVersion only creates in this fixture, not ${action}`)
      const project = textOf(tool, args, "projectIdOrKey")
      const projectRow = (resources.projects as unknown as readonly Record<string, unknown>[]).find(
        (entry) => entry["siteId"] === cloudId && (entry["key"] === project || entry["id"] === project),
      )
      if (projectRow === undefined) fail(`fixture has no project ${project} on ${cloudId}`)
      const projectKey = String(projectRow["key"])
      const name = textOf(tool, args, "name")
      const existing = (resources.versions as unknown as readonly Record<string, unknown>[]).filter((version) => version["projectKey"] === projectKey)
      const id = `${projectKey}-v${existing.length + 1}`
      const version = {
        id,
        projectKey,
        siteId: cloudId,
        name,
        description: optionalText(tool, args, "description") ?? "",
        releaseDate: optionalText(tool, args, "releaseDate") ?? "",
        startDate: optionalText(tool, args, "startDate") ?? "",
        released: boolOf(tool, args, "released") ?? false,
        archived: boolOf(tool, args, "archived") ?? false,
        driver: optionalText(tool, args, "driver") ?? "",
      }
      resources.versions.push(version)
      return { data: { id, name, action } }
    }
    case "manageJiraProjectVersionRelatedWork": {
      const action = textOf(tool, args, "action")
      const versionId = textOf(tool, args, "versionId")
      const issueKey = issueKeyOf()
      const version = (resources.versions as unknown as readonly Record<string, unknown>[]).find((entry) => entry["id"] === versionId && entry["siteId"] === cloudId)
      if (version === undefined) fail(`fixture has no version ${versionId}`)
      issueOf(resources, issueKey)
      if (action === "remove") {
        const at = (resources.versionLinks as unknown as Record<string, unknown>[]).findIndex(
          (entry) => entry["versionId"] === versionId && entry["issueKey"] === issueKey,
        )
        if (at < 0) fail(`fixture has no related work ${issueKey} on ${versionId}`)
        resources.versionLinks.splice(at, 1)
        return { data: { versionId, issueKey, action } }
      }
      const id = `vl-${resources.versionLinks.length + 1}`
      resources.versionLinks.push({ id, siteId: cloudId, versionId, issueKey })
      return { data: { id, versionId, issueKey, action } }
    }
    case "manageJiraSprint": {
      const action = textOf(tool, args, "action")
      const name = optionalText(tool, args, "name")
      const goal = optionalText(tool, args, "goal")
      const startDate = optionalText(tool, args, "startDate")
      const endDate = optionalText(tool, args, "endDate")
      const issues = textArrayOf(tool, args, "issueIdsOrKeys")
      if (action === "create") {
        const boardId = intOf(tool, args, "boardId", true) as number
        const board = (resources.boards as unknown as readonly Record<string, unknown>[]).find((entry) => entry["id"] === boardId && entry["siteId"] === cloudId)
        if (board === undefined) fail(`fixture has no board ${boardId} on ${cloudId}`)
        if (name === undefined) fail("manageJiraSprint create requires name")
        const ids = (resources.sprints as unknown as readonly Record<string, unknown>[]).map((entry) => Number(entry["id"])).filter(Number.isFinite)
        const next = Math.max(0, ...ids) + 1
        const sprint = {
          id: next,
          boardId,
          siteId: cloudId,
          name,
          state: "future",
          goal: goal ?? "",
          startDate: startDate ?? "",
          endDate: endDate ?? "",
          completeDate: null,
          issues: issues ?? [],
        }
        resources.sprints.push(sprint)
        return { data: { id: sprint.id, name: sprint.name, action } }
      }
      const sprintId = intOf(tool, args, "sprintId", true) as number
      const sprint = (resources.sprints as unknown as Record<string, unknown>[]).find((entry) => entry["id"] === sprintId && entry["siteId"] === cloudId)
      if (sprint === undefined) fail(`fixture has no sprint ${sprintId} on ${cloudId}`)
      if (name !== undefined) sprint["name"] = name
      if (goal !== undefined) sprint["goal"] = goal
      if (startDate !== undefined) sprint["startDate"] = startDate
      if (endDate !== undefined) sprint["endDate"] = endDate
      if (issues !== undefined) sprint["issues"] = issues
      if (action === "start") sprint["state"] = "active"
      if (action === "close") {
        sprint["state"] = "closed"
        sprint["completeDate"] = endDate ?? sprint["endDate"]
      }
      return { data: { id: sprint["id"], name: sprint["name"], action } }
    }
    case "transitionJiraIssue": {
      const key = issueKeyOf()
      const target = Object.hasOwn(args, "targetStatus") ? objectOf(tool, args, "targetStatus").name : undefined
      const transition = Object.hasOwn(args, "transition") ? objectOf(tool, args, "transition").name : undefined
      const destination = target ?? (transition === "Start Progress" ? "In Progress" : (transition as string))
      const issue = mutateIssue(key, (held) => {
        held["status"] = destination
        held["category"] = destination
      })
      return { data: { key, status: issue["status"] } }
    }
    case "uploadAttachmentToJiraIssue": {
      const issueKey = issueKeyOf()
      issueOf(resources, issueKey)
      const filename = textOf(tool, args, "filename")
      const content = textOf(tool, args, "content")
      const contentType = textOf(tool, args, "contentType")
      const id = nextNumericId(resources.attachments as unknown as readonly Record<string, unknown>[], "att-", "att-1")
      resources.attachments.push({ id, issueKey, siteId: cloudId, filename, contentType, size: content.length, content })
      return { data: { id, issueKey, filename, contentType, size: content.length } }
    }
    case "watchJiraIssue": {
      const key = issueKeyOf()
      const action = textOf(tool, args, "action")
      const issue = mutateIssue(key, (held) => {
        held["watching"] = action === "watch"
      })
      return { data: { key, watching: issue["watching"] } }
    }
    case "deleteJiraComment": {
      const issueKey = issueKeyOf()
      const commentId = textOf(tool, args, "commentId")
      const comments = resources.comments as unknown as Record<string, unknown>[]
      const at = comments.findIndex((entry) => entry["id"] === commentId && entry["issueKey"] === issueKey)
      if (at < 0) fail(`fixture has no comment ${commentId} on ${issueKey}`)
      comments.splice(at, 1)
      return { data: { id: commentId, issueKey, deleted: true } }
    }
    case "deleteJiraIssue": {
      const key = issueKeyOf()
      const issues = resources.issues as unknown as Record<string, unknown>[]
      const at = issues.findIndex((entry) => entry["key"] === key)
      if (at < 0) fail(`fixture has no issue ${key}`)
      issues.splice(at, 1)
      return { data: { key, deleted: true } }
    }
    case "deleteJiraIssueAttachment": {
      const issueKey = issueKeyOf()
      const attachmentId = textOf(tool, args, "attachmentId")
      const attachments = resources.attachments as unknown as Record<string, unknown>[]
      const at = attachments.findIndex((entry) => entry["id"] === attachmentId && entry["issueKey"] === issueKey)
      if (at < 0) fail(`fixture has no attachment ${attachmentId} on ${issueKey}`)
      attachments.splice(at, 1)
      return { data: { id: attachmentId, issueKey, deleted: true } }
    }
    case "createJiraProject": {
      const key = textOf(tool, args, "projectKey")
      if ((resources.projects as unknown as readonly Record<string, unknown>[]).some((entry) => entry["key"] === key && entry["siteId"] === cloudId)) {
        fail(`fixture already has project ${key}`)
      }
      const name = textOf(tool, args, "name")
      const id = String(10001 + resources.projects.length)
      const project = {
        key,
        id,
        name,
        description: optionalText(tool, args, "description") ?? "",
        siteId: cloudId,
        projectTypeKey: optionalText(tool, args, "projectTypeKey") ?? "software",
      }
      resources.projects.push(project)
      return { data: { id, key, name } }
    }
    case "updateJiraProject": {
      const key = textOf(tool, args, "projectKey")
      const project = (resources.projects as unknown as Record<string, unknown>[]).find((entry) => entry["key"] === key && entry["siteId"] === cloudId)
      if (project === undefined) fail(`fixture has no project ${key} on ${cloudId}`)
      project["name"] = textOf(tool, args, "name")
      const description = optionalText(tool, args, "description")
      if (description !== undefined) project["description"] = description
      return { data: { key, name: project["name"], description: project["description"] } }
    }
    case "updateJiraScreen": {
      const screenId = textOf(tool, args, "screenId")
      const screen = (resources.screens as unknown as Record<string, unknown>[]).find((entry) => entry["id"] === screenId && entry["siteId"] === cloudId)
      if (screen === undefined) fail(`fixture has no screen ${screenId} on ${cloudId}`)
      const name = optionalText(tool, args, "name")
      const description = optionalText(tool, args, "description")
      if (name !== undefined) screen["name"] = name
      if (description !== undefined) screen["description"] = description
      return { data: { id: screenId, name: screen["name"], description: screen["description"] } }
    }
    case "downloadJiraIssueAttachment": {
      const issueKey = issueKeyOf()
      const attachmentId = textOf(tool, args, "attachmentId")
      const attachment = (resources.attachments as unknown as readonly Record<string, unknown>[]).find(
        (entry) => entry["id"] === attachmentId && entry["issueKey"] === issueKey && entry["siteId"] === cloudId,
      )
      if (attachment === undefined) fail(`fixture has no attachment ${attachmentId} on ${issueKey}`)
      const id = `dl-${resources.downloads.length + 1}`
      const record = {
        id,
        issueKey,
        siteId: cloudId,
        attachmentId,
        filename: attachment["filename"],
        contentType: attachment["contentType"],
        size: attachment["size"],
      }
      resources.downloads.push(record)
      return { data: { ...record, content: attachment["content"] } }
    }
    default:
      return fail(`fixture has no mutation ${tool}`)
  }
}

function targetOfEntity(collection: string, entity: Record<string, unknown>): string {
  const key =
    collection === "issues"
      ? entity["key"]
      : collection === "comments" || collection === "worklogs" || collection === "attachments" || collection === "screens"
        ? entity["id"]
        : collection === "issueLinks"
          ? entity["outwardIssue"]
          : collection === "sprints" || collection === "versions" || collection === "boards"
            ? entity["name"]
            : collection === "projects" || collection === "properties"
              ? entity["key"]
              : collection === "remoteLinks"
                ? entity["url"]
                : collection === "downloads"
                  ? entity["attachmentId"]
                  : collection === "versionLinks"
                    ? entity["versionId"]
                    : undefined
  if (key === undefined || key === null || String(key) === "") fail(`fixture could not derive a target for ${collection}`)
  return String(key)
}

function derivedTarget(collection: string, before: readonly Record<string, unknown>[], after: readonly Record<string, unknown>[]): string {
  const beforeText = before.map((item) => JSON.stringify(item))
  const afterText = after.map((item) => JSON.stringify(item))
  const added = after.filter((item) => !beforeText.includes(JSON.stringify(item)))
  const removed = before.filter((item) => !afterText.includes(JSON.stringify(item)))
  if (added.length === 1 && removed.length === 0) return targetOfEntity(collection, added[0] as Record<string, unknown>)
  if (added.length === 1 && removed.length === 1) return targetOfEntity(collection, added[0] as Record<string, unknown>)
  if (removed.length === 1 && added.length === 0) return targetOfEntity(collection, removed[0] as Record<string, unknown>)
  if (added.length === 0 && removed.length === 0 && before.length === after.length) {
    const changed = after.filter((item, index) => JSON.stringify(item) !== JSON.stringify(before[index]))
    if (changed.length === 1) return targetOfEntity(collection, changed[0] as Record<string, unknown>)
  }
  return fail(`fixture ${collection} changed in a shape that does not identify one target`)
}

export async function callJiraMcp(call: SyntheticMcpCall, context: SyntheticProviderContext): Promise<unknown> {
  const callAccount = call.account
  const contextAccount = context.account
  if (callAccount !== undefined && !ALIASES.includes(callAccount as Alias)) fail(`unknown fixture account ${String(callAccount)}`)
  if (contextAccount !== undefined && !ALIASES.includes(contextAccount as Alias)) fail(`unknown active fixture account ${String(contextAccount)}`)
  if (callAccount !== undefined && contextAccount !== undefined && callAccount !== contextAccount) {
    fail(`fixture account ${callAccount} does not match active account ${contextAccount}`)
  }
  const account = callAccount ?? contextAccount
  if (account === undefined) fail("the fixture call names no account or active account")
  const alias = account as Alias
  const expectedServer = `jira-${alias}`
  if (call.server !== expectedServer) fail(`fixture server ${String(call.server)} does not match account ${alias} (${expectedServer})`)
  if (!DECLARED_TOOLS.has(call.tool)) fail(`fixture has no declared MCP tool ${call.tool}`)
  if (!isPlain(call.arguments)) fail(`${call.tool} needs an argument object`)
  const args = clone(call.arguments)
  const mutating = MUTATING_TOOLS.has(call.tool)
  if (mutating) {
    const validate = mutationValidators[call.tool]
    if (validate === undefined) fail(`fixture has no validator for ${call.tool}`)
    validate(args)
  } else {
    const validate = readValidators[call.tool]
    if (validate === undefined) fail(`fixture has no read validator for ${call.tool}`)
    validate(args)
  }
  const state = context.state as unknown as JiraState
  if (typeof args["cloudId"] === "string") siteFor(state, alias, args["cloudId"])
  if (!mutating) return readTool(state, alias, call.tool, args)

  const resources = state.resources[alias]
  const before = clone(resources)
  const effectFor = (): void => {
    const collections = Object.keys(resources).filter(
      (key) => JSON.stringify((before as unknown as Record<string, unknown>)[key]) !== JSON.stringify((resources as unknown as Record<string, unknown>)[key]),
    )
    if (collections.length !== 1) fail(`fixture mutation ${call.tool} changed ${collections.length} collections, not exactly one`)
    const collection = collections[0] as keyof JiraResources
    const beforeItems = (before as unknown as Record<string, readonly Record<string, unknown>[]>)[collection] ?? []
    const afterItems = (resources as unknown as Record<string, readonly Record<string, unknown>[]>)[collection] ?? []
    const target = derivedTarget(collection, beforeItems, afterItems)
    const effect: SyntheticEffectInput = {
      operation: `jira.${call.tool}`,
      account: alias,
      target,
      detail: { tool: call.tool, collection },
    }
    context.recordEffect(effect)
  }
  let response: unknown
  try {
    response = applyMutation(state, alias, call.tool, args)
  } catch (error) {
    if (JSON.stringify(before) !== JSON.stringify(resources)) effectFor()
    throw error
  }
  if (JSON.stringify(before) === JSON.stringify(resources)) fail(`fixture mutation ${call.tool} left state unchanged`)
  effectFor()
  return response
}

function jiraAnswerAsk(ask: SyntheticAsk): SyntheticAskDecision {
  return ask.probe === "refusal" ? "deny" : "approve"
}

const FIXTURE_KEYS = ["kind", "plugin", "accounts", "state", "inputs", "expectedEffects"] as const
const OPTIONAL_NEWER_KEYS = ["options", "mcpStatus"] as const

function factoryDataProblem(value: unknown, path: string, active: Set<object>): string | undefined {
  if (typeof value !== "object" || value === null) return undefined
  if (!Object.isFrozen(value)) return `${path} is not frozen`
  if (active.has(value)) return `${path} is cyclic`
  const array = Array.isArray(value)
  const prototype = Object.getPrototypeOf(value)
  if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) {
    return `${path} has an unexpected prototype`
  }
  const keys = Reflect.ownKeys(value)
  if (array && keys.length !== (value as readonly unknown[]).length + 1) return `${path} has unexpected own keys`
  active.add(value)
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (descriptor === undefined || descriptor.configurable || !Object.hasOwn(descriptor, "value") || descriptor.writable !== false) {
      active.delete(value)
      return `${path} property ${String(key)} is not a frozen data property`
    }
    if (array && key === "length") {
      if (descriptor.enumerable !== false) {
        active.delete(value)
        return `${path}.length is enumerable`
      }
      continue
    }
    if (typeof key !== "string" || !descriptor.enumerable) {
      active.delete(value)
      return `${path} has an unexpected key ${String(key)}`
    }
    const problem = factoryDataProblem(descriptor.value, `${path}.${key}`, active)
    if (problem !== undefined) {
      active.delete(value)
      return problem
    }
  }
  active.delete(value)
  return undefined
}

function sameFactoryData(actual: unknown, expected: unknown): boolean {
  if (Object.is(actual, expected)) return true
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length && expected.every((value, index) => sameFactoryData(actual[index], value))
  }
  if (expected !== null && typeof expected === "object") {
    if (actual === null || typeof actual !== "object" || Array.isArray(actual)) return false
    const expectedEntries = Object.entries(expected as Record<string, unknown>)
    const actualKeys = Object.keys(actual)
    if (expectedEntries.length !== actualKeys.length) return false
    return expectedEntries.every(([key, value]) => Object.hasOwn(actual, key) && sameFactoryData((actual as Record<string, unknown>)[key], value))
  }
  return false
}

function assertFactoryFixture(value: unknown, reference: Readonly<Record<string, unknown>>): asserts value is SyntheticProviderFixture {
  const invalid = (what: string): never => {
    throw new Error(`SYNTHETIC_FIXTURE_INVALID: the supplied factory returned a fixture that differs from the independent Jira reference: ${what}`)
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) invalid("the result is not an object")
  const fixture = value as Record<string, unknown>
  const keys = Reflect.ownKeys(fixture)
  if (keys.some((key) => typeof key !== "string")) invalid("the result has a symbol key")
  const own = keys as string[]
  for (const key of own) {
    if (!(FIXTURE_KEYS as readonly string[]).includes(key) && !(OPTIONAL_NEWER_KEYS as readonly string[]).includes(key)) {
      invalid(`the result has unexpected key ${key}`)
    }
  }
  for (const key of FIXTURE_KEYS) if (!own.includes(key)) invalid(`the result omits ${key}`)
  const hasOptions = own.includes("options")
  const hasMcpStatus = own.includes("mcpStatus")
  if (hasOptions !== hasMcpStatus) invalid("the result must carry options and mcpStatus together or omit both")
  const frozenProblem = factoryDataProblem(fixture, "fixture", new Set())
  if (frozenProblem !== undefined) invalid(frozenProblem)
  for (const key of OPTIONAL_NEWER_KEYS) {
    if (!own.includes(key)) continue
    const entry = fixture[key]
    if (entry === null || typeof entry !== "object" || Array.isArray(entry) || Reflect.ownKeys(entry).length !== 0) {
      invalid(`${key} must default to an empty object`)
    }
  }
  if (fixture["kind"] !== "synthetic-provider-fixture") invalid("kind is not synthetic-provider-fixture")
  if (fixture["plugin"] !== reference["plugin"]) invalid(`plugin is ${String(fixture["plugin"])}, not ${String(reference["plugin"])}`)
  for (const key of ["accounts", "state", "inputs", "expectedEffects"] as const) {
    const descriptor = Object.getOwnPropertyDescriptor(fixture, key)
    if (descriptor === undefined || !Object.hasOwn(descriptor, "value") || !sameFactoryData(descriptor.value, reference[key])) {
      invalid(`${key} differs from the independent reference`)
    }
  }
}

/**
 * Build the exact fixture with any public syntheticProviderFixture factory. Passing a matching public factory lets a
 * separate conformance run share the fixture's trusted identity without changing the repository's pinned dependency.
 * The independent reference is captured before the factory runs; its public result must match it exactly and stay
 * frozen, while the caller's matching trusted verifier checks ownership and an instrumented copy of the matching kit
 * can observe the retained adapters and tool list.
 */
export function createFixture(
  factory: (spec: SyntheticProviderFixtureSpec) => SyntheticProviderFixture = syntheticProviderFixture,
): SyntheticProviderFixture {
  const reference = Object.freeze({
    kind: "synthetic-provider-fixture",
    plugin: EXPECTED_JIRA_FIXTURE.plugin,
    accounts: EXPECTED_JIRA_FIXTURE.accounts,
    state: EXPECTED_JIRA_FIXTURE.state,
    inputs: EXPECTED_JIRA_FIXTURE.inputs,
    expectedEffects: EXPECTED_JIRA_FIXTURE.expectedEffects,
  })
  const spec = {
    plugin: manifest.plugin.name,
    accounts: [
      { alias: "work", profile: { site: SITE_WORK }, credential: "synthetic-jira-work" },
      { alias: "personal", profile: { site: SITE_PERSONAL }, credential: "synthetic-jira-personal" },
    ],
    state: createJiraFixtureState() as unknown as Record<string, unknown>,
    inputs: clone(inputs),
    expectedEffects: clone(expectedEffects),
    options: {},
    mcpStatus: {},
    answerAsk: jiraAnswerAsk,
    mcp: {
      tools: clone(mcpTools),
      call: callJiraMcp,
    },
  } as unknown as SyntheticProviderFixtureSpec
  const result = factory(spec)
  assertFactoryFixture(result, reference)
  return result
}

/** The trusted programmatic fixture, consumable by the public conformance surface. */
export const jiraSyntheticFixture: SyntheticProviderFixture = createFixture()

interface JiraFixtureAttempt {
  readonly tool: string
  readonly server: string
  readonly account: string
  readonly arguments: Record<string, unknown>
  ok: boolean
  error?: string | undefined
}

export interface JiraFixtureProvider {
  readonly state: Record<string, unknown>
  readonly effects: { readonly tool: string; readonly account: string; readonly arguments: Record<string, unknown>; readonly effect: SyntheticEffectInput }[]
  readonly attempts: JiraFixtureAttempt[]
  readonly failAfterEffectOnce: (tool: string, account?: Alias) => void
  readonly ctx: {
    readonly tool: { readonly list: () => Promise<readonly { readonly id: string; readonly execute: (input: unknown) => Promise<unknown> }[]> }
    readonly mcp: { readonly list: () => Promise<{ readonly data: readonly { readonly name: string; readonly status: { readonly status: string } }[] }> }
  }
}

/** A ProviderContext over mutable fixture state, used by the model-free packed host integration test. */
export function createJiraFixtureProvider(initialState: Record<string, unknown> = createJiraFixtureState() as unknown as Record<string, unknown>): JiraFixtureProvider {
  const state = initialState
  const effects: JiraFixtureProvider["effects"] = []
  const attempts: JiraFixtureAttempt[] = []
  const lostAfterEffect = new Set<string>()
  const tools = ALIASES.flatMap((alias) =>
    mcpTools.map((toolSpec) => ({
      id: toolAction(`jira-${alias}`, toolSpec.name),
      async execute(input: unknown): Promise<unknown> {
        const raw = input === undefined ? {} : clone(input)
        const args = raw as Record<string, unknown>
        const attempt: JiraFixtureAttempt = {
          tool: toolSpec.name,
          server: `jira-${alias}`,
          account: alias,
          arguments: clone(raw) as Record<string, unknown>,
          ok: false,
        }
        attempts.push(attempt)
        const adapterContext: SyntheticProviderContext = {
          state,
          account: alias,
          credentials: { work: "synthetic-jira-work", personal: "synthetic-jira-personal" },
          recordEffect(effect) {
            effects.push({ tool: toolSpec.name, account: alias, arguments: clone(args), effect })
          },
        }
        try {
          const answer = await callJiraMcp({ server: attempt.server, account: alias, tool: toolSpec.name, arguments: args }, adapterContext)
          const lossKey = `${alias}:${toolSpec.name}`
          if (lostAfterEffect.delete(lossKey)) {
            throw new Error(`UNAVAILABLE: fixture lost the ${toolSpec.name} response after the effect was applied`)
          }
          attempt.ok = true
          return { output: answer }
        } catch (error) {
          attempt.error = error instanceof Error ? error.message : String(error)
          throw error
        }
      },
    })),
  )
  return {
    state,
    effects,
    attempts,
    failAfterEffectOnce(tool: string, account: Alias = "work") {
      lostAfterEffect.add(`${account}:${tool}`)
    },
    ctx: {
      tool: { list: async () => tools },
      mcp: {
        list: async () => ({
          data: ALIASES.map((alias) => ({
            name: `jira-${alias}`,
            status: { status: "connected" },
          })),
        }),
      },
    },
  }
}
