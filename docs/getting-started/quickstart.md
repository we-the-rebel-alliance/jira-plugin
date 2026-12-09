# Quick start

This page assumes the plugin is installed and the account is signed in. [Installation](installation.md) does both.

## Ask for the state

`/jira` prints the plugin's version, the OpenCode release, every alias and one next step:

```text
Jira 0.0.5 on OpenCode 2.4.5 (>=2.4.1 <2.5.0).
State: ready.
- work: ready
Agents without the access rules: none.
Next step: nothing to do.
```

The `status` method answers the same over RPC:

```json
{ "name": "jira", "version": "0.0.5", "host": { "version": "2.4.5", "range": ">=2.4.1 <2.5.0", "tested": ["2.4.5"] }, "state": "ready", "accounts": [{ "alias": "work", "state": "ready" }], "unguardedAgents": [], "nextStep": null }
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
- A cursor does not expire. It holds each site's last position, and a long-unused cursor lists everything after that
  position, so a read after a pause names a wide window.
- `since` starts the window somewhere other than 24 hours back, and `limit` is 1 to 500.

Jira's search exposes a work item's latest update only, so several changes between two reads are one event.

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
