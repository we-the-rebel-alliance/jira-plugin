# Capabilities

Every method, source, action and bus event the manifest declares.

<!-- generated:capabilities -->
### Methods

| Method | Class | Accounts | Operations |
|---|---|---|---|
| `status` | read | none | none |
| `accounts_list` | read | none | `atlassianUserInfo` |
| `accounts_add` | admin | none | `accounts.add` |
| `accounts_remove` | admin | none | `accounts.remove` |
| `probe` | read | optional | `atlassianUserInfo` |
| `events_list` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` |
| `issues_read` | read | optional | `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` |
| `sprints_read` | read | optional | `getAccessibleAtlassianResources`, `listJiraBoards`, `listJiraBoardSprints` |
| `plan_revoke` | read | optional | none |
| `revoke` | write | optional | none |
| `plan_comment` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_comment` | send | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `addOrEditJiraIssueComment` |
| `plan_issue_create` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_issue_create` | write | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `createJiraIssue` |
| `plan_issue_update` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_issue_update` | write | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `editJiraIssue` |
| `plan_issue_transition` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_issue_transition` | write | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `transitionJiraIssue` |
| `plan_worklog_add` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_worklog_add` | write | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `addOrEditJiraIssueWorklog` |
| `plan_issue_link` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_issue_link` | write | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `createJiraIssueLink` |
| `plan_issue_watch` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_issue_watch` | write | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `watchJiraIssue` |
| `plan_issue_delete` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `getJiraIssue` |
| `commit_issue_delete` | delete | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `deleteJiraIssue` |
| `boards_read` | read | optional | `getAccessibleAtlassianResources`, `listJiraBoards` |
| `versions_read` | read | optional | `getAccessibleAtlassianResources`, `listJiraProjects`, `getJiraProjectVersions` |
| `filters_read` | read | optional | `getAccessibleAtlassianResources`, `listJiraFilters` |
| `plan_comment_update` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_comment_update` | send | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `addOrEditJiraIssueComment` |
| `plan_issue_assign` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_issue_assign` | write | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `editJiraIssue` |
| `plan_sprint_update` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_sprint_update` | write | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `manageJiraSprint` |
| `plan_version_create` | read | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources` |
| `commit_version_create` | write | optional | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `manageJiraProjectVersion` |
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

| Source | Kind | Reads or output | Method | Category | Private | Operations | Cost |
|---|---|---|---|---|---|---|---|
| `jira.activity` | events | `issue` | `events_list` | work | true | `atlassianUserInfo`, `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` | free |
| `jira.issues` | snapshot | `table` | `issues_read` | work | true | `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` | free |
| `jira.sprints` | snapshot | `table` | `sprints_read` | work | true | `getAccessibleAtlassianResources`, `listJiraBoards`, `listJiraBoardSprints` | free |
| `jira.boards` | snapshot | `table` | `boards_read` | work | true | `getAccessibleAtlassianResources`, `listJiraBoards` | free |
| `jira.versions` | snapshot | `table` | `versions_read` | work | true | `getAccessibleAtlassianResources`, `listJiraProjects`, `getJiraProjectVersions` | free |
| `jira.filters` | snapshot | `list` | `filters_read` | work | true | `getAccessibleAtlassianResources`, `listJiraFilters` | free |

### Actions

| Action | Effects | Preview | Commit |
|---|---|---|---|
| `jira.comment` | notify | `plan_comment` | `commit_comment` |
| `jira.issue-create` | notify | `plan_issue_create` | `commit_issue_create` |
| `jira.issue-update` | notify | `plan_issue_update` | `commit_issue_update` |
| `jira.issue-transition` | notify | `plan_issue_transition` | `commit_issue_transition` |
| `jira.worklog-add` | notify | `plan_worklog_add` | `commit_worklog_add` |
| `jira.issue-link` | notify | `plan_issue_link` | `commit_issue_link` |
| `jira.issue-watch` | local | `plan_issue_watch` | `commit_issue_watch` |
| `jira.issue-delete` | notify, irreversible | `plan_issue_delete` | `commit_issue_delete` |
| `jira.comment-update` | notify | `plan_comment_update` | `commit_comment_update` |
| `jira.issue-assign` | notify | `plan_issue_assign` | `commit_issue_assign` |
| `jira.sprint-update` | notify | `plan_sprint_update` | `commit_sprint_update` |
| `jira.version-create` | notify | `plan_version_create` | `commit_version_create` |
| `jira.revoke` | local | `plan_revoke` | `revoke` |

### Bus events

`rpc.jira.changed`, `rpc.jira.account`
<!-- /generated:capabilities -->

## Notes

### `status`

The plugin's identity, version, exact supported OpenCode release (with `tested` empty until binary proof exists), every
alias's state, the agents whose rules no longer give the generated rules their effect, and one next step. It reads each
alias's MCP server state and the owner a probe last read; it never calls Atlassian for content.

### `accounts_list`

Every connected Jira account alias with its Atlassian account id, display name and `active: true`, from one
`atlassianUserInfo` read per alias; it updates the owner cache status shows. A conflicting, signed-out or unreachable
alias is omitted, and `status` reports its state. It takes no input and answers `{ accounts, trust: "untrusted" }`.

### `probe`

One `atlassianUserInfo` read through the alias's server, and nothing else: the account alias, the owner id
(`atlassian:<account id>`) and the display name as the label. It fills the owner status shows.

### `events_list`

One page of Jira activity for the account, oldest first, with a cursor bound to the plugin, the source, the alias, the
exact signed-in Atlassian account id and the site profile scope. A cursor from another alias, a stale re-sign-in as
another account, or another site profile is refused with `CURSOR_INVALID`. A work item is listed once per read that
finds it updated, not once per change: Jira's search exposes only the latest update. The event carries the key and
summary, the update time, the status, type and priority, the assignee and reporter, and a link on the item's
`*.atlassian.net` site; never a description, comment or field value. A page is at most 64 KB.

The `site` profile field narrows `events_list` to one cloud id. Without it, the read covers every Jira site the sign-in
reaches, up to eight; more than eight is refused with a next step naming the `site` option. A resource that lists
another Atlassian product, or has no Jira product or scope evidence, is ignored; Jira evidence is a Jira product id or
a Jira work or user scope, including the agent-interface scopes. The source has no filter scope and no
snapshot params: its absent filter means whole-source consent within its declared operations, cadence and 64 KB page.
Its `bus` signal is emitted after the plugin's own comment, comment-update, edit, assign, transition, worklog, watch
and delete commits; raw pass-through writes emit no nudge.

### `issues_read` and `jira.issues`

The work items assigned to the signed-in person on the account's own site, in every state, newest update first, as the
contract's `table` output in a snapshot envelope: `{ account, data, asOf, trust }`. The columns are the key, summary,
status, type, priority, assignee, reporter, update time and link, and the link is kept only on the item's
`*.atlassian.net` host. It reads one Jira page of at most 100 work items, and the table stops at 64 KB with
`truncated: true`, so it is a sample, never a total. The read asserts two vendor operations,
`getAccessibleAtlassianResources` and `searchJiraIssuesUsingJql`, and checks that the configured site is a Jira
resource the sign-in reaches before any search. It answers the `jira.issues` source, which declares `kind: snapshot`,
`output: table`, `category: work`, the `bus` signal, `private: true`, `cost: free`, no filter scope or params (whole
source consent) and a 64 KB ceiling.

### `sprints_read` and `jira.sprints`

The sprints of the boards the account can see on its own site, in every state, as the contract's `table` output in the
same snapshot envelope. The columns are the board and its id, the sprint and its id, its state, its start, its end and
its completion time. It reads up to ten boards once each, asking `listJiraBoardSprints` for every state with a bounded
page, and the table stops at 64 KB with `truncated: true`. The read asserts three vendor operations,
`getAccessibleAtlassianResources`, `listJiraBoards` and `listJiraBoardSprints`, and checks the account's own site is a
Jira resource the sign-in reaches before listing boards; boards and sprints stay scoped to that alias and its site. It
answers the `jira.sprints` source, which declares the same shape as `jira.issues`, no filter scope or params (whole
source consent), no signal (pull only) and a 64 KB ceiling.

### `boards_read` and `jira.boards`

The boards visible to the signed-in person on the account's own site, as the contract's `table` output in the same
snapshot envelope. The columns are the board id, name, type and project location. It reads one bounded page of
`listJiraBoards` and asserts `getAccessibleAtlassianResources` and `listJiraBoards`; `truncated` is true when Jira says
another page follows or the table hits its 64 KB ceiling. It answers `jira.boards` (`kind: snapshot`, `output: table`,
`category: work`, `private: true`, `cost: free`, no signal, 64 KB ceiling).

### `versions_read` and `jira.versions`

The versions of the projects the account can see on its own site, up to ten projects read once each, as the contract's
`table` output. The columns are the project, version id, name, released, archived and release date. It asserts
`getAccessibleAtlassianResources`, `listJiraProjects` and `getJiraProjectVersions`, and stops at 64 KB with
`truncated: true`. It answers `jira.versions` with the same source shape as `jira.boards`.

### `filters_read` and `jira.filters`

The saved filters visible on the account's own site as the contract's `list` output in the same snapshot envelope:
`{ items: [{ id, text, note }], editable: false }`, bounded to fifty entries with text and JQL note cut to 200
characters. It asserts `getAccessibleAtlassianResources` and `listJiraFilters`. It answers `jira.filters` (`kind:
snapshot`, `output: list`, `category: work`, `private: true`, `cost: free`, no signal, 64 KB ceiling).

All five snapshots take the account's `site`; none is a discovery read, so a request names one and the read never
guesses. None reads a work item's description or a sprint's content beyond the shown fields. The tables stay inside the
contract's own bounds, at most 500 rows with a string cell cut to 4096 characters, and inside the source's 64 KB answer:
the ceiling counts the whole snapshot envelope, not only the table. A row that carries a secret is dropped for good, as
the activity source drops such an event. The issues link uses the site's real address from
`getAccessibleAtlassianResources`, and the sprints read skips a Kanban board, which holds no sprints, rather than fail
the whole snapshot.

### The actions

Each action is typed fields, previewed and then committed: `plan_<action>` writes nothing and answers the exact call the
commit sends, and `commit_<action>` takes only the `planId` the preview answered. The commit rebuilds the call from the
plan's checked input and refuses `PLAN_INVALID` when the stored call, target or input no longer matches (including a
changed project), then emits `changed` for the sources it writes to, so an app re-reads them.

| Action | Effects | What it changes | Who it reaches |
|---|---|---|---|
| `jira.comment` | `notify` | a work item's comment | everyone who can see the item, and every account the comment mentions |
| `jira.issue-create` | `notify` | a new work item | the whole project, and its assignee, reporter and watchers |
| `jira.issue-update` | `notify` | a work item's fields | everyone who can see the item, and its history keeps the old values |
| `jira.issue-transition` | `notify` | a work item's status | every board and report, and any automation the transition runs |
| `jira.worklog-add` | `notify` | a work item's logged time | the person's own time tracking, and the project's time reports |
| `jira.issue-link` | `notify` | a link between two work items | both work items, and the watchers of both are notified |
| `jira.issue-watch` | `local` | the person's watch state (watch or unwatch via `unwatch: true`) | the person alone; no separate undo action is declared (the contract requires one for `reversible: true`), so `reversible` is false |
| `jira.issue-delete` | `notify`, `irreversible` | a work item | the whole project, and the delete cannot be undone |
| `jira.comment-update` | `notify` | an existing comment's text | everyone who can see the item, and every account the revised comment mentions is emailed again |
| `jira.issue-assign` | `notify` | a work item's assignee (or clears it with `unassign: true`) | everyone who can see the item, and its new assignee is emailed |
| `jira.sprint-update` | `notify` | a sprint's lifecycle (create, addIssues, start, update, close) | every board and report that shows the sprint, and the people working on its issues |
| `jira.version-create` | `notify` | a new project version (release or fix version) | the whole project's release list and filters, and the team who assign work to versions |
| `jira.revoke` | `local` | nothing: the plugin cannot revoke a host-held sign-in and refuses with `UNAVAILABLE` | the work alias alone; no credential or status is changed, so `reversible` is false |

A preview checks the input and that the action's vendor tool is available to the alias before any Jira read, reads
`atlassianUserInfo` and `getAccessibleAtlassianResources`, resolves one concrete site (the `site` input, the alias
profile's site, or the only Jira site the sign-in reaches), binds that membership and the signed-in provider account,
and answers the plan with `site` and `binding`; it never calls a write tool. Several sites and no choice is refused at
the preview with `INPUT_INVALID` and a next step listing them, never guessed. A commit rechecks the profile, signed-in
account and site membership with those same read operations inside its own grant, then asserts its own write tool; a
malformed or missing `site` in the plan is refused with `PLAN_INVALID`, never quietly replaced by the only site. A
changed profile or lost site membership is `PLAN_INVALID`, and a changed signed-in account is `ACCOUNT_MISMATCH`.
Permissions are allow-by-default under `all`; `ask-changes` asks before every commit, `read-only` denies commits, and an
explicit user rule or manifest `effect: "deny"` always applies. If the person declines a change, no commit runs; a
failed or declined provider call reports its refusal once and emits no `changed` nudge. If OpenCode's permission rules
deny a nested vendor call inside a typed commit, the commit answers `PERMISSION_DENIED` once and emits no `changed`
nudge.

Every input is checked again at the commit: a blank or over-long text, a list over its limit, a field entry with no
value, a `parent` that is not a work item key, or an `unwatch` that is not a boolean is refused with `INPUT_INVALID`.

Eight actions declare the sources they write to, `appliesTo.sources: ["jira.activity", "jira.issues"]`, and their
commit emits `changed` for each: a comment, a comment edit, an issue edit, an assign, a transition, a worklog, a watch
change and a delete all appear in both a collector's page and a dashboard's table. The other four typed actions
(`jira.issue-create`, `jira.issue-link`, `jira.sprint-update`, `jira.version-create`) and `jira.revoke` declare no
source or event binding and emit no `changed`, so a dashboard reads them on its own cadence.
The `jira.comment` commit answers Atlassian's own comment id when it names one, and every commit answers the vendor's
own result marked `untrusted`.

Each action states where it fits on a card or why it fits no event:

| Action | Sources | Event kind & mapped input | `promptField` | Notes |
|---|---|---|---|---|
| `jira.comment` | `jira.activity`, `jira.issues` | `issue` (`issue` from `ids.issueKey`, `site` from `ids.site`) | `body` | The person's words become the comment text. |
| `jira.issue-update` | `jira.activity`, `jira.issues` | `issue` (`issue` from `ids.issueKey`, `site` from `ids.site`) | `summary` | Also accepts `assignee` (`{ id }` or `{ name }`) and `fields`. |
| `jira.issue-transition` | `jira.activity`, `jira.issues` | `issue` (`issue` from `ids.issueKey`, `site` from `ids.site`) | `status` | The person's words set destination `status`; `transition` remains an optional alternative when `status` is omitted. |
| `jira.worklog-add` | `jira.activity`, `jira.issues` | `issue` (`issue` from `ids.issueKey`, `site` from `ids.site`) | `comment` | `time_spent` is still required as a structured Jira duration. |
| `jira.comment-update` | `jira.activity`, `jira.issues` | `issue` (`issue` from `ids.issueKey`, `site` from `ids.site`) | `body` | The person's words replace the comment body; `comment_id` names the comment to edit. |
| `jira.issue-assign` | `jira.activity`, `jira.issues` | `issue` (`issue` from `ids.issueKey`, `site` from `ids.site`) | none | Has no string field for a person's words (only `issue`, `assignee`, boolean `unassign`, and `site`). |
| `jira.issue-watch` | `jira.activity`, `jira.issues` | `issue` (`issue` from `ids.issueKey`, `site` from `ids.site`) | none | Has no string field for a person's words (only `issue`, boolean `unwatch`, and `site`); `reversible` stays `false` because the contract requires a separate declared undo action. |
| `jira.issue-delete` | `jira.activity`, `jira.issues` | `issue` (`issue` from `ids.issueKey`, `site` from `ids.site`) | none | Has no string field for a person's words (only `issue` and `site`). Unavailable on the pinned sign-in; requires an adopted entry granting `deleteJiraIssue`. |
| `jira.issue-create` | none | none | none | Creating a new work item requires a project, summary and issue type that no existing issue event supplies. |
| `jira.issue-link` | none | none | none | Linking two work items requires a link type and a second work item key that no single issue event carries. |
| `jira.sprint-update` | none | none | none | A sprint belongs to a board and a site rather than one issue event, and the action targets a sprint id or board id. |
| `jira.version-create` | none | none | none | A project version belongs to a project and a site rather than one issue event. |
| `jira.revoke` | none | none | none | Revoking a sign-in targets an account alias rather than an issue event, and always refuses with `UNAVAILABLE` because OpenCode 2.6.7 exposes no credential revocation to plugins. |

The pinned sign-in does not grant `deleteJiraIssue`. On a plugin-managed entry, `plan_issue_delete` refuses with
`UNAVAILABLE` before any Jira read and names the alias and the missing tool; the action stays declared so an adopted
entry with a wider sign-in of the person's own stays fenced by the same preview, commit, binding and access rules.

The `jira.revoke` action always refuses with `UNAVAILABLE`: OpenCode owns the host sign-in and version 2.6.7 exposes
no credential revocation to plugins. It never marks a connection `needs_auth` or changes a cached owner; sign out or
remove the credential in OpenCode's own connection settings.

### The pass-through MCP tools

The `mcp:<tool>` rows are Atlassian's own tools, one server per alias. This plugin declares their class so access and grants
can treat them correctly, but it registers no tool and no handler for them: the vendor's server owns their schemas and
their calls. The alias selects the server, so a rule or grant for `work` never reaches `personal`'s tools.

- **read:** search and read work items, boards, sprints, dashboards, filters, projects, versions, statuses, users,
  comments, changelogs, worklogs, link types, remote links and attachment metadata. These stay under the read rules.
- **write, send, delete, admin and export:** every raw non-read tool follows its class and the access level. Permissions
  are allow-by-default under `all`; `ask-changes` asks before every mutating call, `read-only` denies them, and an
  explicit user rule or manifest `effect: "deny"` always applies. Attachment upload (`uploadAttachmentToJiraIssue`) is
  `write` and download (`downloadJiraIssueAttachment`) is `export`.

The pinned sign-in scope grants Jira agent-interface read, write and search. Atlassian therefore does not load the three
`manage_jira` reads (`getJiraScreen`, `getJiraWorkflowEditorLink`, `getJiraWorkflows`) or the delete and management
tools; the manifest still declares them, so a wider sign-in of the person's own stays governed by the same rules. Tools
behind `delete:jira:agent-interface` and `manage:jira:agent-interface` appear only on an entry configured with those
scopes; neither version requests them by default. A tool the server does not list answers `UNAVAILABLE` with a next
step.

### The `jira.activity` source

One events source, read by `events_list`. It declares `category: work`, the `atlassian` identity service (the
independent provider namespace for Atlassian account ids), the three vendor operations its read asserts
(`atlassianUserInfo`, `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql`), no filter scope and no params
(whole-source consent), a suggested cadence of five minutes, the `bus` signal, `private: true`, `cost: free`, a 64 KB
page, and links only on `*.atlassian.net`. Owner and actor ids keep the `atlassian:` service prefix and preserve the
provider account id exactly, including case and punctuation. The `bus` nudge comes only from the plugin's own writes described in
`appliesTo`; raw pass-through writes emit no nudge or event.

### The bus events

The plugin emits `account` when an alias's MCP server changes state, with `{ account, state }` where state is `ready`,
`needs_sign_in` or `error`. It emits `changed` after one of its own commits, with `{ capability, account, reason }` and
`reason: "write"`, naming each source the action's `appliesTo` declares: an app that reads `jira.activity` or
`jira.issues` re-reads it after a comment, edit, transition, worklog, watch change or delete. An action with no
`appliesTo` emits no `changed`. Raw pass-through non-read tools emit no nudge or event. `jira.sprints` advertises no
signal and is pull only.
