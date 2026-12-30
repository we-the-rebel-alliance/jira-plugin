---
name: jira-write
description: "Before a Jira change: preview and commit one of the twelve typed actions. Use for Jira writes, not Linear, GitHub or Notion; revoke is refused."
---
# Changes in Jira

Thirteen actions are declared: the twelve typed actions `jira.comment`, `jira.comment-update`,
`jira.issue-create`, `jira.issue-update`, `jira.issue-assign`, `jira.issue-transition`, `jira.worklog-add`,
`jira.issue-link`, `jira.issue-watch`, `jira.issue-delete`, `jira.sprint-update` and `jira.version-create`, plus
`jira.revoke`, which always refuses because OpenCode owns the sign-in. The twelve typed actions are the
preview-and-commit path for these changes: `tools.jira.plan_comment`, `tools.jira.plan_comment_update`,
`tools.jira.plan_issue_create`, `tools.jira.plan_issue_update`, `tools.jira.plan_issue_assign`,
`tools.jira.plan_issue_transition`, `tools.jira.plan_worklog_add`, `tools.jira.plan_issue_link`,
`tools.jira.plan_issue_watch`, `tools.jira.plan_issue_delete`, `tools.jira.plan_sprint_update` and
`tools.jira.plan_version_create`, each committed by the `commit_` method its preview names with only the `planId` the
preview answered. A preview writes nothing, so plan first and read its `changes`, the resolved site, the call and who
it reaches before you commit.

Permissions are allow-by-default under `all`: every non-denied method runs without forcing a prompt unless a user
rule or `effect: "deny"` applies. `ask-changes` asks before every mutating call and `read-only` denies them. Every raw
pass-through tool follows its class; attachment upload is `write` and attachment download is `export`. Prefer the typed
actions for the twelve covered changes. A preview refuses with `UNAVAILABLE` before reading Jira when
the pinned sign-in does not grant the action's tool, such as `deleteJiraIssue` for `plan_issue_delete`; do not look for
a workaround.

## Before the call

Make a change only when the person asked for it. Plan a typed action, read the site, the call and who it reaches from
its preview, then commit it. The preview checks the action's tool is available, reads `atlassianUserInfo` and
`getAccessibleAtlassianResources` to check the concrete Jira site, bind the signed-in account and name the `site` and
`binding`; it never writes. The commit takes only `{ planId }` and never `account`; it rechecks the profile, signed-in
account and site membership before it writes, then emits `changed` for each source the action declares, if any. If
anything changed since the preview, the commit refuses and you plan again. If the host denies the nested Jira call, the
commit answers `PERMISSION_DENIED` and makes no change; stop and tell the person.

If the person declines a change, do not commit it and do not look for another route. Plan again only if they ask for a
different change.

A plan belongs to one account and expires after fifteen minutes: plan again rather than reuse a `planId`. Several
reachable sites and none named is refused at the preview with `INPUT_INVALID` and a next step listing them; plan again
with `site`. A changed plan, target, project or input needs a fresh preview.

Jira emails people. A project's notification scheme decides, and the safe assumption is that watchers, the assignee, the
reporter and every account the text mentions are emailed. Say who, before the call. An item is a permanent record: an
edit keeps the old value in its history.

Ask in chat first only when something must be chosen: the site (while the `jira` skill has not settled it), the item
when a search matches more than one, or the transition when an item has several.

## What each change reaches

- **create:** a new item the whole project sees, and its notifications email the assignee, reporter and watchers.
- **edit:** fields change for everyone who can see the item, the old values stay in its history, and a mention emails
  that person. Changing a work item's project changes its key and who can see it: do that only when the person names
  the destination project and confirms the change.
- **transition:** a status change every board and report shows; it may set the sprint or the backlog, and a project
  automation may run.
- **comment:** everyone on the item sees it, and **every account it mentions is emailed**; an edit notifies again.
- **worklog:** logged time changes time-tracking totals and reports, and the project sees the hours and the comment.
- **comment-update:** edits an existing comment in place; everyone on the item sees the revised text and mentions are
  emailed again.
- **issue-assign:** sets or clears the assignee; the assignee is emailed and boards and reports show the change.
- **sprint-update:** creates, starts, updates, closes or adds issues to a sprint; boards, reports and assigned people
  see it. Update rewrites the whole sprint, so resend every field to keep.
- **version-create:** adds a project version (release or fix version) visible across the project's release lists and
  filters.
- **link:** a link visible on both items, and the watchers of both are notified.
- **watch:** changes only the person's own notification state; pass `unwatch: true` to stop watching.
- **delete:** permanent and not offered by the pinned sign-in: its preview refuses with `UNAVAILABLE` before any Jira
  read unless an adopted entry's wider sign-in grants `deleteJiraIssue`. Say the sign-in does not grant it; do not look
  for a workaround.
- **revoke:** always refuses with `UNAVAILABLE`; OpenCode owns the Jira sign-in, so no credential or status changes.
  Tell the person to remove the credential in OpenCode itself.

## Access

Permissions are allow-by-default under `all`; `ask-changes` asks for every change, `read-only` denies every commit,
and an explicit user rule or manifest `effect: "deny"` always applies. The rule is per alias: a rule for one
account never reaches another's tools. A typed action's preview is a read and its commit is a change.

The pinned sign-in does not grant `deleteJiraIssue`, nor the project and screen administration tools; a wider adopted
sign-in follows those tools' classes. If one is absent, say the sign-in does not grant it, and do not look for a
workaround. This plugin cannot revoke a Jira sign-in: OpenCode owns the connection, so `tools.jira.plan_revoke` and
`tools.jira.revoke` refuse; tell the person to remove the credential in OpenCode itself.
