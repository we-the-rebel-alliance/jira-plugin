# Quick start

This page assumes the plugin is installed and the account is signed in. [Installation](installation.md) does both.

## Ask for the state

`/jira` prints the plugin's version, the OpenCode release, every alias and one next step:

```text
Jira 0.0.12 on OpenCode 2.6.7 (2.6.7).
State: ready.
- work: ready
Agents without the access rules: none.
Next step: nothing to do.
```

The `status` method answers the same over RPC:

```json
{ "name": "jira", "version": "0.0.12", "host": { "version": "2.6.7", "range": "2.6.7", "tested": [] }, "state": "ready", "accounts": [{ "alias": "work", "state": "ready" }], "unguardedAgents": [], "nextStep": null }
```

## Read with the agent

Ask the agent about a work item by key, and it calls Atlassian's own tools, `getJiraIssue` or
`searchJiraIssuesUsingJql`. Those are the vendor's tools, with the vendor's schemas; the alias selects the server that
serves them.

For an account's activity, call `tools.jira.events_list`:

```json
{ "account": "work" }
```

A read with no cursor starts 24 hours back. It lists the work items the signed-in person is part of (assignee, reporter
or watcher), oldest first, one event per work item each time a read finds it updated:

```json
{
  "source": "jira",
  "account": "work",
  "owner": { "id": "atlassian:acc-work-ana", "label": "Ana Silva" },
  "events": [
    {
      "source": "jira",
      "account": "work",
      "external_id": "cloud-work-1/1042@2026-11-25T09:00:00.000Z",
      "kind": "issue",
      "occurred_at": "2026-11-25T09:00:00.000Z",
      "thread": "jira-issue:cloud-work-1/1042",
      "actors": [
        { "role": "assignee", "id": "atlassian:acc-work-ana" },
        { "role": "reporter", "id": "atlassian:acc-work-kai" }
      ],
      "title": "OPS-42: Queue migration notes",
      "text": "Status: In Progress. Type: Task. Priority: High.",
      "url": "https://acme-work.atlassian.net/browse/OPS-42",
      "labels": ["type:task", "status:in-progress"],
      "hash": "sha256:49fe5489fc351611e95c2130f135ee284f8b207a01639442cce7aedc2068a834"
    }
  ],
  "cursor": "eyJ2IjoyLCJzIjoiamlyYSIsImIiOiIzN2E0ZjkzM2M3OWM2NDk2IiwiZiI6MTc5NTUyMTYwMDAwMCwicCI6eyJjbG91ZC13b3JrLTEiOlsxNzk1NjAyNjAwMDAwLCIxMDQzIl19fQ",
  "more": false,
  "trust": "untrusted",
  "plugin": "@we-the-rebel-alliance/jira-plugin",
  "asOf": "2026-11-25T12:00:00.000Z"
}
```

The event carries the key and summary, the update time, the status, type and priority, the assignee and reporter, and a
link on the item's `*.atlassian.net` site. It never carries a description, a comment or a field value.

## Keep the cursor

Pass the page's cursor back to list what came after it:

```json
{ "account": "work", "cursor": "eyJ2IjoyLCJzIjoiamlyYSIsImIiOiIzN2E0ZjkzM2M3OWM2NDk2IiwiZiI6MTc5NTUyMTYwMDAwMCwicCI6eyJjbG91ZC13b3JrLTEiOlsxNzk1NjAyNjAwMDAwLCIxMDQzIl19fQ" }
```

- The cursor is bound to the account. Another alias refuses it with `CURSOR_INVALID`.
- `more: true` means read again with the new cursor. `more: false` is not the end: a later read may list new work.
- A cursor the provider no longer keeps the history for answers `CURSOR_EXPIRED`; read again without one.
- `since` starts the window somewhere other than 24 hours back, and `limit` is 1 to 500.

Jira's search exposes a work item's latest update only, so several changes between two reads are one event.

## Read a table

Five snapshots answer the contract's `table` or `list` output in a snapshot envelope, for a dashboard or a collector:
`issues_read`, `sprints_read`, `boards_read`, `versions_read` and `filters_read`. The first lists the work items
assigned to the person on the account's own site:

```json
{ "account": "work", "source": "issues" }
```

```json
{
  "account": "work",
  "data": {
    "columns": [
      { "key": "key", "label": "Key" },
      { "key": "summary", "label": "Summary" },
      { "key": "status", "label": "Status" },
      { "key": "type", "label": "Type" },
      { "key": "priority", "label": "Priority" },
      { "key": "assignee", "label": "Assignee" },
      { "key": "reporter", "label": "Reporter" },
      { "key": "updated", "label": "Updated" },
      { "key": "url", "label": "URL" }
    ],
    "rows": [
      { "key": "OPS-43", "summary": "Rehearsal passed", "status": "Done", "type": "Story", "priority": "Medium", "assignee": "acc-work-kai", "reporter": "acc-work-ana", "updated": "2026-11-25T10:30:00.000+0000", "url": "https://acme-work.atlassian.net/browse/OPS-43" }
    ],
    "truncated": false
  },
  "asOf": "2026-11-25T12:00:00.000Z",
  "trust": "untrusted"
}
```

`tools.jira.sprints_read` answers the boards' sprints, `tools.jira.boards_read` the visible boards and
`tools.jira.versions_read` project versions in the same table shape; `tools.jira.filters_read` answers saved filters
as the contract's `list` output. All are samples: a truncated table says so, and the vendor's JQL, board, version and
filter tools give the rest. The account needs a `site` for every snapshot, because none is a discovery read.

## Preview a change

A typed action writes nothing until it is committed. The preview checks the input and answers the exact call, the site
it writes to and who it reaches:

```json
{ "account": "work", "issue": "OPS-42", "body": "The migration is ready for review." }
```

```json
{
  "planId": "yEYCezOeMwsXzsnXCF7azg",
  "method": "commit_comment",
  "output": {
    "account": "work",
    "action": "jira.comment",
    "site": "cloud-work-1",
    "binding": { "accountId": "acc-work-ana", "profileSite": "cloud-work-1" },
    "call": { "tool": "addOrEditJiraIssueComment", "input": { "issueIdOrKey": "OPS-42", "commentBody": "The migration is ready for review.", "cloudId": "cloud-work-1" } },
    "input": { "issue": "OPS-42", "body": "The migration is ready for review." },
    "reaches": "everyone who can see the work item is shown it, and every account the comment mentions is emailed",
    "trust": "untrusted"
  },
  "changes": ["Add a comment to a Jira work item on the Jira site cloud-work-1.", "Everyone who can see the work item is shown it, and every account the comment mentions is emailed."],
  "cost": "Changing Jira is free; Atlassian's own rate limits apply.",
  "trust": "untrusted"
}
```

`tools.jira.commit_comment` then takes only that `planId`, and answers the vendor's own result marked `untrusted`. A plan
belongs to one account and expires after fifteen minutes; plan again rather than reuse a `planId`.

The preview resolves one concrete site: the `site` you pass, the alias profile's site, or the only Jira site the
account's sign-in reaches. When several sites are reached and none is named, the preview is refused with `INPUT_INVALID`
and a next step that lists them. The preview reads `atlassianUserInfo` and `getAccessibleAtlassianResources` to check
Jira site membership and bind the signed-in account, and answers that `site` and `binding` with nothing written. The
commit rechecks the profile, the signed-in account and site membership before it writes; a change to any of them
refuses the stale plan.

## Name the owner

`tools.jira.probe` reads the account's `atlassianUserInfo` and nothing else, and returns the owner that `status` then
shows:

```json
{ "source": "jira", "account": "work", "owner": { "id": "atlassian:acc-work-ana", "label": "Ana Silva" } }
```

## Next

- [Accounts](../accounts.md): aliases, the `site` profile, and an entry the person already has.
- [Automations](../automations.md): a cursor kept in automation state.
- [Capabilities](../capabilities.md): every method, source and tool.
