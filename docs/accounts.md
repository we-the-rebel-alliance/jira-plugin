# Accounts

Jira accounts are held by the **mcp** mechanism: Atlassian's MCP server keeps the OAuth credential, and OpenCode keys
it per server. The plugin holds no token and adds no header.

<!-- generated:accounts -->
Accounts are held by the **mcp** mechanism: the vendor's MCP server holds them.

| Field | Type | Required |
|---|---|---|
| `site` | string | no |
<!-- /generated:accounts -->

## One server per alias

| Alias | MCP server | Sign-in |
|---|---|---|
| `default` | `jira` | `/mcps`, `jira` |
| `work` | `jira-work` | `/mcps`, `jira-work` |
| `personal` | `jira-personal` | `/mcps`, `jira-personal` |

The derivation is the contract's: `<name>` for `default`, `<name>-<alias>` otherwise. Every alias is a separate OAuth
sign-in; one alias's token never reads another's sites or reaches another's pass-through tools.

## The `site` profile

`site` is optional in static configuration (`options.accounts.<alias>.site`) and is a Jira site's UUID cloud id (8-4-4-4-12 hexadecimal characters), as `getAccessibleAtlassianResources` names it. URLs, hosts, paths and other arbitrary strings are refused. Dynamically added accounts use an empty closed `dynamicProfile` and cannot set `site`; site selection stays in static configuration. A stored dynamic account with a `site` field is not loaded and is not deleted; `status` reports the problem. When it is set,
`events_list` reads that site only; the read fails with `OPTIONS_INVALID` if the sign-in does not reach it. When it is
unset, `events_list` reads every Jira site the sign-in reaches, up to eight.

`issues_read` and `sprints_read` take the alias's `site` and require one: neither is a discovery read, so an alias with
no `site` is refused with `OPTIONS_INVALID` and a next step naming the option. They check the configured cloud id against
the Jira resources `getAccessibleAtlassianResources` lists, so a site for another product or one the sign-in does not
reach is refused with `OPTIONS_INVALID` before a Jira read.

A typed action's preview resolves one concrete site: the `site` input, or the alias profile's site, or the only Jira
site the sign-in reaches. It checks the action's vendor tool is available to the alias, then reads `atlassianUserInfo`
and `getAccessibleAtlassianResources` to check that the site is a Jira resource the current account reaches and to bind
the signed-in account, then answers that site and binding with nothing written. On a plugin-managed entry the pinned
sign-in excludes `deleteJiraIssue`, so `plan_issue_delete` refuses with `UNAVAILABLE` before the Jira reads. Several
reachable sites and no chosen site is refused at the preview with `INPUT_INVALID`, never guessed. The commit rechecks
the profile, the signed-in account and site membership before it writes; a change to any of them refuses the stale plan
with `PLAN_INVALID` or `ACCOUNT_MISMATCH`.

Pass-through read tools are not narrowed by `site`: their own `cloudId` input decides what they read. Raw non-read
pass-through tools a typed action commits ask on every direct call; other
pass-through tools follow their class, and changes covered by a typed action go through it.

## Sign-in and revocation

OpenCode holds each alias's Jira sign-in. The plugin holds no credential and cannot revoke one through the host's 2.6.7
plugin API: `plan_revoke` and `revoke` refuse with `UNAVAILABLE` and never mark a connection `needs_auth`. Sign out or
remove that Jira credential in OpenCode's own connection settings, then reload OpenCode.

## Picking an account

Pass `account` as the alias on the account-scoped methods: `events_list`, `probe`, both snapshots and every typed
action preview (`plan_*`, including `plan_revoke`). A typed action commit (`commit_*` and `revoke`) takes only
`{ planId }`; passing `account` is refused with `PLAN_INVALID`. With two aliases and none named, an account-scoped call
is refused with `ACCOUNT_REQUIRED`; an alias the plugin does not serve is `ACCOUNT_UNKNOWN`. `status` takes no account
and lists every alias; `accounts_list` takes no account and lists every connected alias with its owner. A cursor is
bound to the alias, the exact signed-in Atlassian account id and the site profile scope: a cursor issued for another
alias, before a re-sign-in as a different account, or under another site profile is refused with `CURSOR_INVALID`.

The pass-through MCP read tools take no `account`: the alias is the server. A call to `work`'s server cannot reach
`personal`'s tools, and the access rules are generated per alias.

## A server entry the person already has

If `mcp.servers` already holds an entry named `jira` or `jira-<alias>`:

- at Atlassian's endpoint (`https://mcp.atlassian.com/v2/mcp?tools=all`, a trailing slash still matches), the plugin
  adopts it unchanged and adds nothing;
- any other address, a local command, or a different query (a plain `/v2/mcp` entry is the meta-tool server, whose tools
  this plugin does not describe) is a conflict: the plugin adds nothing for that alias, and status says `error` with the
  address it found.

The plugin reads only the entry's type and URL, never its headers, so a token in a header is never copied, logged or
shown.
