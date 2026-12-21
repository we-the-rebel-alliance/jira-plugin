# Capabilities

Every method, source, action and bus event the manifest declares.

<!-- generated:capabilities -->
### Methods

| Method | Class | Accounts | Operations |
|---|---|---|---|
| `status` | read | none | none |
| `accounts_list` | read | none | `atlassianUserInfo` |
| `probe` | read | optional | `atlassianUserInfo` |
| `events_list` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` |
| `issues_read` | read | optional | `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` |
| `sprints_read` | read | optional | `listJiraBoards`, `listJiraBoardSprints` |
| `plan_revoke` | read | optional | none |
| `revoke` | write | optional | none |
| `plan_comment` | read | optional | `addOrEditJiraIssueComment` |
| `commit_comment` | send | optional | `getAccessibleAtlassianResources`, `addOrEditJiraIssueComment` |
| `plan_issue_create` | read | optional | `createJiraIssue` |
| `commit_issue_create` | write | optional | `getAccessibleAtlassianResources`, `createJiraIssue` |
| `plan_issue_update` | read | optional | `editJiraIssue` |
| `commit_issue_update` | write | optional | `getAccessibleAtlassianResources`, `editJiraIssue` |
| `plan_issue_transition` | read | optional | `transitionJiraIssue` |
| `commit_issue_transition` | write | optional | `getAccessibleAtlassianResources`, `transitionJiraIssue` |
| `plan_worklog_add` | read | optional | `addOrEditJiraIssueWorklog` |
| `commit_worklog_add` | write | optional | `getAccessibleAtlassianResources`, `addOrEditJiraIssueWorklog` |
| `plan_issue_link` | read | optional | `createJiraIssueLink` |
| `commit_issue_link` | write | optional | `getAccessibleAtlassianResources`, `createJiraIssueLink` |
| `plan_issue_watch` | read | optional | `watchJiraIssue` |
| `commit_issue_watch` | write | optional | `getAccessibleAtlassianResources`, `watchJiraIssue` |
| `plan_issue_delete` | read | optional | `deleteJiraIssue` |
| `commit_issue_delete` | delete | optional | `getAccessibleAtlassianResources`, `deleteJiraIssue` |
| `mcp:atlassianUserInfo` | read | none | `atlassianUserInfo` |
| `mcp:getAccessibleAtlassianResources` | read | none | `getAccessibleAtlassianResources` |
| `mcp:getContentFormatGuide` | read | none | `getContentFormatGuide` |
| `mcp:getJiraBoardConfig` | read | none | `getJiraBoardConfig` |
| `mcp:getJiraBoardIssueData` | read | none | `getJiraBoardIssueData` |
| `mcp:getJiraBoardSprintData` | read | none | `getJiraBoardSprintData` |
| `mcp:getJiraCurrentUser` | read | none | `getJiraCurrentUser` |
| `mcp:getJiraEntityProperty` | read | none | `getJiraEntityProperty` |
| `mcp:getJiraIssue` | read | none | `getJiraIssue` |
| `mcp:getJiraIssueTypeMetaWithFields` | read | none | `getJiraIssueTypeMetaWithFields` |
| `mcp:getJiraProjectVersionRelatedWork` | read | none | `getJiraProjectVersionRelatedWork` |
| `mcp:getJiraProjectVersions` | read | none | `getJiraProjectVersions` |
| `mcp:getJiraScreen` | read | none | `getJiraScreen` |
| `mcp:getJiraUser` | read | none | `getJiraUser` |
| `mcp:getJiraWorkflowEditorLink` | read | none | `getJiraWorkflowEditorLink` |
| `mcp:getJiraWorkflows` | read | none | `getJiraWorkflows` |
| `mcp:listJiraBoardSprints` | read | none | `listJiraBoardSprints` |
| `mcp:listJiraBoards` | read | none | `listJiraBoards` |
| `mcp:listJiraDashboards` | read | none | `listJiraDashboards` |
| `mcp:listJiraFilters` | read | none | `listJiraFilters` |
| `mcp:listJiraIssueAssignableUsers` | read | none | `listJiraIssueAssignableUsers` |
| `mcp:listJiraIssueChangelogs` | read | none | `listJiraIssueChangelogs` |
| `mcp:listJiraIssueComments` | read | none | `listJiraIssueComments` |
| `mcp:listJiraIssueLinkTypes` | read | none | `listJiraIssueLinkTypes` |
| `mcp:listJiraIssueRemoteIssueLinks` | read | none | `listJiraIssueRemoteIssueLinks` |
| `mcp:listJiraIssueTransitions` | read | none | `listJiraIssueTransitions` |
| `mcp:listJiraIssueWorklogs` | read | none | `listJiraIssueWorklogs` |
| `mcp:listJiraProjectComponents` | read | none | `listJiraProjectComponents` |
| `mcp:listJiraProjectIssueTypesMetadata` | read | none | `listJiraProjectIssueTypesMetadata` |
| `mcp:listJiraProjects` | read | none | `listJiraProjects` |
| `mcp:listJiraStatuses` | read | none | `listJiraStatuses` |
| `mcp:lookupJiraAccountId` | read | none | `lookupJiraAccountId` |
| `mcp:searchJiraIssuesUsingJql` | read | none | `searchJiraIssuesUsingJql` |
| `mcp:addOrEditJiraIssueComment` | send | none | `addOrEditJiraIssueComment` |
| `mcp:addOrEditJiraIssueWorklog` | write | none | `addOrEditJiraIssueWorklog` |
| `mcp:convertJiraIssueHierarchy` | write | none | `convertJiraIssueHierarchy` |
| `mcp:createJiraBoard` | write | none | `createJiraBoard` |
| `mcp:createJiraIssue` | write | none | `createJiraIssue` |
| `mcp:createJiraIssueLink` | write | none | `createJiraIssueLink` |
| `mcp:createJiraIssueRemoteIssueLink` | write | none | `createJiraIssueRemoteIssueLink` |
| `mcp:editJiraEntityProperty` | write | none | `editJiraEntityProperty` |
| `mcp:editJiraIssue` | write | none | `editJiraIssue` |
| `mcp:manageJiraProjectVersion` | write | none | `manageJiraProjectVersion` |
| `mcp:manageJiraProjectVersionRelatedWork` | write | none | `manageJiraProjectVersionRelatedWork` |
| `mcp:manageJiraSprint` | write | none | `manageJiraSprint` |
| `mcp:transitionJiraIssue` | write | none | `transitionJiraIssue` |
| `mcp:uploadAttachmentToJiraIssue` | write | none | `uploadAttachmentToJiraIssue` |
| `mcp:watchJiraIssue` | write | none | `watchJiraIssue` |
| `mcp:deleteJiraComment` | delete | none | `deleteJiraComment` |
| `mcp:deleteJiraIssue` | delete | none | `deleteJiraIssue` |
| `mcp:deleteJiraIssueAttachment` | delete | none | `deleteJiraIssueAttachment` |
| `mcp:createJiraProject` | admin | none | `createJiraProject` |
| `mcp:updateJiraProject` | admin | none | `updateJiraProject` |
| `mcp:updateJiraScreen` | admin | none | `updateJiraScreen` |
| `mcp:downloadJiraIssueAttachment` | export | none | `downloadJiraIssueAttachment` |

### Sources

| Source | Kind | Reads or output | Method | Cost |
|---|---|---|---|---|
| `jira.activity` | events | `issue` | `events_list` | free |
| `jira.issues` | snapshot | `table` | `issues_read` | free |
| `jira.sprints` | snapshot | `table` | `sprints_read` | free |

### Actions

| Action | Effect | Preview | Commit |
|---|---|---|---|
| `jira.comment` | notify | `plan_comment` | `commit_comment` |
| `jira.issue-create` | notify | `plan_issue_create` | `commit_issue_create` |
| `jira.issue-update` | notify | `plan_issue_update` | `commit_issue_update` |
| `jira.issue-transition` | notify | `plan_issue_transition` | `commit_issue_transition` |
| `jira.worklog-add` | local | `plan_worklog_add` | `commit_worklog_add` |
| `jira.issue-link` | local | `plan_issue_link` | `commit_issue_link` |
| `jira.issue-watch` | local | `plan_issue_watch` | `commit_issue_watch` |
| `jira.issue-delete` | irreversible | `plan_issue_delete` | `commit_issue_delete` |
| `jira.revoke` | local | `plan_revoke` | `revoke` |

### Bus events

`rpc.jira.changed`, `rpc.jira.account`
<!-- /generated:capabilities -->

## Notes

### `status`

The plugin's identity, version, the OpenCode range it was tested on, every alias's state, the agents whose rules no
longer give the generated rules their effect, and one next step. It reads each alias's MCP server state and the owner a
probe last read; it never calls Atlassian for content.

### `probe`

One `atlassianUserInfo` read through the alias's server, and nothing else: the account alias, the owner id
(`atlassian:<account id>`) and the display name as the label. It fills the owner status shows.

### `events_list`

One page of Jira activity for the account, oldest first, with a cursor bound to the plugin, the source and the alias. A
work item is listed once per read that finds it updated, not once per change: Jira's search exposes only the latest
update. The event carries the key and summary, the update time, the status, type and priority, the assignee and
reporter, and a link on the item's `*.atlassian.net` site; never a description, comment or field value. A page is at
most 64 KB.

The `site` profile field narrows `events_list` to one cloud id. Without it, the read covers every Jira site the sign-in
reaches, up to eight; more than eight is refused with a next step naming the `site` option.

### `issues_read` and `jira.issues`

The work items assigned to the signed-in person on the account's own site, in every state, newest update first, as the
contract's `table` output in a snapshot envelope: `{ account, data, asOf, trust }`. The columns are the key, summary,
status, type, priority, assignee, reporter, update time and link, and the link is kept only on the item's
`*.atlassian.net` host. It reads one Jira page of at most 100 work items, and the table stops at 64 KB with
`truncated: true`, so it is a sample, never a total. The read asserts two vendor operations,
`getAccessibleAtlassianResources` and `searchJiraIssuesUsingJql`. It answers the `jira.issues` source, which declares `kind: snapshot`, `output: table`,
`category: work`, the `bus` signal, `private: true`, `cost: free` and a 64 KB ceiling.

### `sprints_read` and `jira.sprints`

The sprints of the boards the account can see on its own site, in every state, as the contract's `table` output in the
same snapshot envelope. The columns are the board and its id, the sprint and its id, its state, its start, its end and
its completion time. It reads up to ten boards once each, and the table stops at 64 KB with `truncated: true`. The read
asserts two vendor operations, `listJiraBoards` and `listJiraBoardSprints`. It answers the `jira.sprints` source, which
declares the same shape as `jira.issues` and a 64 KB ceiling.

Both snapshots take the account's `site`; none is a discovery read, so a request names one and the read never guesses.
Neither reads a work item's description or a sprint's content. The table stays inside the contract's own bounds, at most
500 rows with a string cell cut to 4096 characters, and inside the source's 64 KB answer: the ceiling counts the whole
snapshot envelope, not only the table. A row that carries a secret is dropped for good, as the activity source drops such
an event. The issues link uses the site's real address from `getAccessibleAtlassianResources`, and the sprints read skips
a Kanban board, which holds no sprints, rather than fail the whole snapshot.

### The actions

Each action is typed fields, previewed and then committed: `plan_<action>` writes nothing and answers the exact call the
commit sends, and `commit_<action>` takes only the `planId` the preview answered. The commit rebuilds the call from the
plan's checked input and sends it through the provider, then emits `changed` for the sources it writes to, so an app
re-reads them.

| Action | What it changes | Who it reaches |
|---|---|---|
| `jira.comment` | a work item's comment | everyone who can see the item, and every account the comment mentions |
| `jira.issue-create` | a new work item | the whole project, and its assignee, reporter and watchers |
| `jira.issue-update` | a work item's fields | everyone who can see the item, and its history keeps the old values |
| `jira.issue-transition` | a work item's status | every board and report, and any automation the transition runs |
| `jira.worklog-add` | a work item's logged time | the person's own time tracking, and the project's time reports |
| `jira.issue-link` | a link between two work items | both work items, and the watchers of both |
| `jira.issue-watch` | the person's watch state | the person alone, and the action is reversible |
| `jira.issue-delete` | a work item | the whole project, and the delete cannot be undone |

A preview never calls Atlassian: it checks the input, names the site and the call, and answers the plan. A commit takes
the site the plan names, or the only Jira site the account's sign-in reaches; several sites and no choice is refused
with a next step, never guessed. The commit asserts `getAccessibleAtlassianResources` beside the action's own tool, so the
one-site lookup runs inside the action's own grant, and a malformed `site` in the plan is refused with `PLAN_INVALID`,
never quietly replaced by the only site.

Every input is checked again at the commit: a blank or over-long text, a list over its limit, a field entry with no
value, a `parent` that is not a work item key, or an `unwatch` that is not a boolean is refused with `INPUT_INVALID`.

Three actions declare the sources they write to, `appliesTo.sources: ["jira.activity", "jira.issues"]`, and their commit
emits `changed` for each: a comment, an edit and a transition all appear in both a collector's page and a dashboard's
table. The other five declare no source and emit no `changed`, so a dashboard reads them on its own cadence. The `jira.comment` commit answers Atlassian's own comment id when it names one, and
every commit answers the vendor's own result marked `untrusted`.

The pinned sign-in does not grant `deleteJiraIssue`, so `jira.issue-delete` answers `UNAVAILABLE` on a pinned sign-in:
the action is declared so a wider sign-in of the person's own stays fenced by the same preview and commit.

### The pass-through MCP tools

The `mcp:<tool>` rows are Atlassian's own tools, one server per alias. This plugin declares their class so access and grants
can treat them correctly, but it registers no tool and no handler for them: the vendor's server owns their schemas and
their calls. The alias selects the server, so a rule or grant for `work` never reaches `personal`'s tools.

- **read:** search and read work items, boards, sprints, dashboards, filters, projects, versions, statuses, users,
  comments, changelogs, worklogs, link types, remote links and attachment metadata.
- **write:** create and edit items, links and remote links, transition an item, log work, attach a file, watch an item,
  convert a hierarchy, manage sprints and versions, create a board, and write an entity property.
- **send:** `addOrEditJiraIssueComment` delivers text other people read.
- **delete:** `deleteJiraComment`, `deleteJiraIssue` and `deleteJiraIssueAttachment` remove a resource by name.
- **admin:** `createJiraProject`, `updateJiraProject` and `updateJiraScreen` change project or screen settings for
  everyone.
- **export:** `downloadJiraIssueAttachment` mints a short-lived signed link and returns a local download command, so
  content leaves the provider.

The pinned sign-in scope grants Jira read, write and search only. Atlassian therefore does not load the three
`manage_jira` reads (`getJiraScreen`, `getJiraWorkflowEditorLink`, `getJiraWorkflows`) or the delete and administration
tools; the manifest still declares them, so a wider sign-in of the person's own stays fenced by the same rules. A tool
the server does not list answers `UNAVAILABLE` with a next step.

### The `jira.activity` source

One events source, read by `events_list`. It declares the three vendor operations its read asserts
(`atlassianUserInfo`, `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql`), no scope, a suggested cadence of
five minutes, `private: true`, `cost: free`, a 64 KB page, and links only on `*.atlassian.net`.

### The bus events

The plugin emits `account` when an alias's MCP server changes state, with `{ account, state }` where state is `ready`,
`needs_sign_in` or `error`. It emits `changed` after one of its own commits, with `{ capability, account, reason }` and
`reason: "write"`, naming each source the action's `appliesTo` declares: an app that reads `jira.activity` or
`jira.issues` re-reads it after a comment, an edit or a transition. An action with no `appliesTo` emits no `changed`, and
a write through a pass-through `mcp:` tool is the vendor's own call, which the plugin cannot see.
