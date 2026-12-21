# Troubleshooting

Start with `/jira`. It prints every alias's state and the one next step, and it calls Atlassian for nothing. The
[errors reference](../reference/errors.md) lists every code with its meaning.

## The alias is not signed in

`NEEDS_SIGN_IN`: run `/connect`, choose Jira for that alias, then `/jira` and follow its next step. Each alias has its
own sign-in, so signing in for `work` does not sign in `personal`.

## A call does not name an account

`ACCOUNT_REQUIRED` or `ACCOUNT_UNKNOWN`: pass `account` as one of the aliases `/jira` lists (`work`, `personal`, and so
on). A call with two aliases and none named is refused; so is an alias the plugin does not serve.

## OpenCode already has a `jira` server entry

`UNAVAILABLE`, with a `jira` or `jira-<alias>` entry: OpenCode already has an MCP server at that name whose URL is not
Atlassian's, so the plugin adds nothing for that alias and calls nothing. Remove the entry, or set it to
`https://mcp.atlassian.com/v2/mcp?tools=all`, then reload OpenCode.

An entry at that address is adopted unchanged, with no header read. An entry with another query, such as a plain
`/v2/mcp`, is the meta-tool server, whose tools this plugin does not describe.

## The cursor is refused

`CURSOR_INVALID`: the cursor belongs to another source, alias or scope, or it is malformed. Read again without a
cursor, or with `since`, and keep the new cursor with its alias.

## The site profile is wrong

`OPTIONS_INVALID`: the `accounts` option does not match its schema, or a `site` names a cloud id the sign-in does not
reach. The message names the field. [Configuration](../configuration.md) has the shape, and
`getAccessibleAtlassianResources` through the alias's server lists the cloud ids the sign-in reaches.

## Atlassian is rate-limiting

`RATE_LIMITED`: wait a minute, then read again with the same cursor. The refusal names the tool that was limited.

## A change is refused

`PERMISSION_DENIED`: the person's access level or the agent's rules do not cover the call.
[Configuration](../configuration.md#access) has the class table. `read-only` refuses every change, and `ask-changes`
asks before each one.

## A plan cannot be committed

`PLAN_INVALID` means the stored plan is not the one the preview answered, or it expired after fifteen minutes: plan
again, then commit the new `planId`. `PLAN_USED` means the plan is already in flight or failed after it started:
plan again. `ACCOUNT_MISMATCH` means the plan was made for another account: plan again with the account you mean to
change. `GRANT_INVALID` means the action grant did not verify, or was already spent: ask the person for the change
again.

## A snapshot names no site

`OPTIONS_INVALID` from `issues_read` or `sprints_read`: a table read is not a discovery read, so the account needs a
`site`. Set `options.accounts.<alias>.site` to a cloud id `getAccessibleAtlassianResources` lists, then read it again.
An action's commit takes the only site the sign-in reaches, and refuses a write with several sites and none named.

## OpenCode is outside the tested range

`HOST_UNTESTED`: the OpenCode release is outside `>=2.5.1 <2.7.0`. Use OpenCode 2.6.4, the tested release, or set
`allowUntestedHost` to start anyway.

## Status and a call disagree

`/jira` and the `status` method keep no state of their own: they read each alias's server state and the owner a `probe`
last read, and call Atlassian for nothing. When the answer disagrees with what a call does, read the call's own
refusal, then `/jira` again.
