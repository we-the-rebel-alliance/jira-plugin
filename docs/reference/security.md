# Security

## What leaves the machine

- Every Jira call goes to Atlassian's MCP server at `https://mcp.atlassian.com/v2/mcp?tools=all`, through OpenCode's
  own MCP transport. The plugin sends the vendor tool's own input for a permitted read or a typed action: a JQL query,
  an issue key, a comment, a field value, a worklog, a link or a watch state, and nothing else.
- The connector is Jira only. A resource `getAccessibleAtlassianResources` lists for another Atlassian product, or one
  with no Jira product or scope evidence, is ignored and never read. A resource is Jira when a Jira product id
  (`jira`, `jira-software` or `jira-core`) or a Jira work or user scope, including the agent-interface scopes, is
  present.
- The plugin itself makes no HTTP request, reads no local file for a call, and uploads nothing. `events_list`, `probe`,
  the snapshots and the typed actions read through the same MCP tools as any other call.
- Attachment upload (`uploadAttachmentToJiraIssue`) and download (`downloadJiraIssueAttachment`) are raw pass-through
  tools: upload and `createJiraIssueRemoteIssueLink` are `write`, and download is `export`. They follow their class:
  allowed by default under `all` unless a user rule denies or asks, asked under `ask-changes`, and denied under
  `read-only`. Attachment metadata stays readable through the vendor's read tools.
- A page's links point only at `*.atlassian.net` hosts. A link elsewhere is dropped from the event.

## Scopes

The sign-in pins six scopes:

```
read:me read:account offline_access read:jira:agent-interface write:jira:agent-interface search:jira:agent-interface
```

Atlassian's 401 names no scope, and its protected-resource metadata lists every scope the account may hold, including
delete and management groups. Without the pin OpenCode would request all of them, and the grant itself would cover
deletes and project settings. Pinned, Atlassian does not load the delete or management tools, and the generated
access rules are the second lock. Tools behind `delete:jira:agent-interface` and `manage:jira:agent-interface` appear
only on an entry configured with those scopes; neither version requests them by default. Because `deleteJiraIssue` is
absent, `plan_issue_delete` refuses with `UNAVAILABLE` before any Jira read on a plugin-managed entry and names the
alias and the missing tool.

The plugin does not change the scopes on an MCP server entry the person configured themselves. If that entry requests
more, its own grant covers it; the access rules still apply. The same preview, commit, binding and access rules fence
the delete action there, and the preview checks that the vendor tool is listed before it reads Jira.

## Sign-in and revocation

OpenCode holds the Jira MCP sign-in and owns its removal. OpenCode 2.6.7 exposes no credential revocation to plugins, so
this plugin neither clears a credential nor marks a connection `needs_auth` as a revocation. `plan_revoke` and `revoke`
refuse with `UNAVAILABLE` and say so; use OpenCode's own sign-out or credential removal, then reload OpenCode.

## Redaction

- A refusal and a status reason are one line, at most 200 characters for a status reason and 300 for an upstream error
  message, with URL query values, `Bearer`/`Basic` credentials, JWTs and token-shaped words replaced by the contract's
  redactor.
- The plugin never reads an MCP entry's headers, so a token there is never copied, logged or shown.
- A server address in status is its origin and path only; any query other than the known `?tools=all` is dropped
  because a query can hold a signature.
- An event that holds a credential is refused for good and listed in the page's `refused[]`; the cursor moves past it.
  `screenEvents` does the screening before the page is answered.
- Status and logs carry no Jira content. `probe` reads the owner and no content. Event text is marked
  `trust: "untrusted"`.

## Typed actions and the pass-through tools

The plugin declares twelve typed actions plus `jira.revoke`, each with a preview and a commit. Every other change would
be a raw pass-through tool of Atlassian's own server, and those non-read tools follow their class. The two differ in what the
plugin can see:

- **A typed action** is the plugin's own method. Its preview checks the input and that the action's vendor tool is
  available to the alias before any Jira read, reads `atlassianUserInfo` and `getAccessibleAtlassianResources`, resolves
  one concrete Jira site, binds the signed-in account, and answers the exact call, writing nothing. Its commit takes
  only the `planId` the preview answered, refuses a plan whose call, target or input changed after the preview, rechecks
  the profile, signed-in account and site membership, rebuilds the call from the plan's checked input and site, and
  emits `changed` for the sources it writes to. If OpenCode's permission rules deny a nested vendor tool call inside a
  typed commit, the commit answers `PERMISSION_DENIED` and emits no `changed` nudge.
  Its effects are the action's combined `effects`: `notify` when the change reaches other people, `local` when it
  reaches only the person's own state, and `irreversible` when it cannot be undone. `reversible` is true only with a
  separate tested undo action; none is claimed here.
- **A pass-through `mcp:` tool** is the vendor's own call: its schema and its call belong to that server, and the plugin
  cannot plan it, preview it or nudge an app after it. Read pass-through tools stay available under the read rules.
  Non-read pass-through tools follow their class and the access rules, including the action-backed raw tools and the
  attachment tools.

What the plugin controls, for both, is the classification and the access rules:

- permissions are allow-by-default under `all`: every non-denied method and tool runs without a forced prompt;
- an explicit user OpenCode rule (`ask` or `deny`) and a manifest `effect: "deny"` always apply;
- `ask-changes` asks before every mutating method and pass-through tool, per alias;
- `read-only` denies every mutating call, and a non-read RPC method is refused even with a confirmation;
- `revoke` refuses with `UNAVAILABLE` because OpenCode holds the sign-in;
- a rule for one alias never reaches another alias's tools.

The snapshot sources read bounded samples capped at 64 KB: the work items assigned to the person, the boards' sprints,
boards and project versions as tables, and saved filters as a list. None reads an issue description, a comment or a
sprint's content beyond the bounded fields shown.

The write workflow is the skill's: plan the change, say what it reaches, commit it only when the person asked for it.

## Stored plans

Each preview and its result is kept in `opencode/plugin-data/jira/execution.sqlite` inside the person's data folder
(`$XDG_DATA_HOME`, otherwise `~/.local/share`), readable only by that person's account. It holds the whole preview, with
message text and names and whatever the question shortens, and no sign-in token or key. A plan can be committed for 15
minutes, including after a restart, and the commit follows the access rules as always; a preview's content is deleted
when its commit ends, or at the next preview or start after its 15 minutes if nobody commits it; its ids and times and
the answer of a successful commit stay for at least seven days, and a commit with an unknown outcome stays on record
without the content, so nothing is sent twice.
