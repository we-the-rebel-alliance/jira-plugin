# Troubleshooting

Start with `/jira`. It prints every alias's state and the one next step, and it calls Atlassian for nothing. The
[errors reference](../reference/errors.md) lists every code with its meaning.

## The alias is not signed in

`NEEDS_SIGN_IN`: open `/mcps`, choose that alias's server (`jira` or `jira-<alias>`) and sign in, or run `opencode mcp auth <server>`, then `/jira` and follow its next step. Each alias has its
own sign-in, so signing in for `work` does not sign in `personal`.

## A Jira sign-in cannot be revoked by the plugin

`UNAVAILABLE` from `plan_revoke` or `revoke`: OpenCode holds the MCP sign-in and version 2.6.7 exposes no credential
revocation to plugins. The plugin never marks a connection `needs_auth` as a revocation. Sign out or remove that Jira
credential in OpenCode's own connection settings, then reload OpenCode.

## A call does not name an account

`ACCOUNT_REQUIRED` or `ACCOUNT_UNKNOWN`: pass `account` as one of the aliases `/jira` lists (`work`, `personal`, and so
on). An account-scoped call with two aliases and none named is refused; so is an alias the plugin does not serve.

## OpenCode already has a `jira` server entry

`UNAVAILABLE`, with a `jira` or `jira-<alias>` entry: OpenCode already has an MCP server at that name that is not
Atlassian's endpoint, so the plugin adds nothing for that alias and calls nothing. Remove the entry, or set it to
`https://mcp.atlassian.com/v2/mcp?tools=all`, then reload OpenCode.

An entry at that address is adopted unchanged, with no header read. An entry with another query, such as a plain
`/v2/mcp`, is the meta-tool server, whose tools this plugin does not describe.

## The cursor is refused

`CURSOR_INVALID`: the cursor belongs to another source, alias, Atlassian sign-in or site scope, or it is malformed.
After a re-sign-in as another account, or a changed site profile, read again without a cursor or with `since`, and keep
the new cursor with its alias.

## The site profile is wrong

`OPTIONS_INVALID`: the `accounts` option does not match its schema, or a `site` names a cloud id the sign-in does not
reach. The message names the field. [Configuration](../configuration.md) has the shape, and
`getAccessibleAtlassianResources` through the alias's server lists the cloud ids the sign-in reaches.

## Atlassian is rate-limiting

`RATE_LIMITED`: wait a minute, then read again with the same cursor. The refusal names the tool that was limited.

## A change is refused

`PERMISSION_DENIED`: the person's access level, the agent's rules or a host policy do not cover the call.
[Configuration](../configuration.md#access) has the class table. Permissions are allow-by-default under `all`;
`read-only` refuses every change and `ask-changes` asks before each one. An explicit user rule or a manifest
`effect: "deny"` always applies. Every raw pass-through tool follows its class. A typed commit whose nested vendor call
is denied answers `PERMISSION_DENIED` and is final: do not retry or look for another tool for the same change.

## A plan cannot be committed

`PLAN_INVALID` means the stored plan is not the one the preview answered, it expired after fifteen minutes, or the
alias `site` profile changed or the planned site is no longer a Jira site the sign-in reaches: plan again, then commit
the new `planId`. `PLAN_USED` means the plan is already in flight or failed after it started: plan again.
`ACCOUNT_MISMATCH` means the plan was made for another account or the signed-in Atlassian account changed: plan again
with the account you mean to change. `GRANT_INVALID` means the action grant did not verify, or was already spent: ask
the person for the change again.

## A delete preview is refused

`UNAVAILABLE` from `plan_issue_delete` on a plugin-managed server: the pinned six scopes do not grant `deleteJiraIssue`,
so the preview refuses before reading Jira. Use your own adopted `mcp.servers.jira` or `mcp.servers.jira-<alias>` entry
with a sign-in that grants the tool, then reload OpenCode, or do not delete work items with this connector.

## A snapshot names no site

`OPTIONS_INVALID` from `issues_read`, `sprints_read`, `boards_read`, `versions_read` or `filters_read`: a snapshot read
is not a discovery read, so the account needs a `site`. Set `options.accounts.<alias>.site` to a cloud id
`getAccessibleAtlassianResources` lists, then read it again.
A typed action's preview resolves the profile's site or the only site the sign-in reaches, and refuses with
`INPUT_INVALID` when several sites are reached and none is named; that refusal lists the cloud ids to pass as `site`.

## OpenCode is outside the tested range

Another OpenCode version than 2.6.7 is not refused: the plugin starts and `status` reports it as untested. Only a
missing host function refuses, naming the missing function. `allowUntestedHost` is accepted and has no effect; `tested`
stays empty until binary verification of 2.6.7 exists.

## Status and a call disagree

`/jira` and the `status` method keep no state of their own: they read each alias's server state and the owner a `probe`
last read, and call Atlassian for nothing. When the answer disagrees with what a call does, read the call's own
refusal, then `/jira` again.
