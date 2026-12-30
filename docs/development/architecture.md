# Architecture

## Layers

| Layer | Does |
|---|---|
| `src/index.ts` | the one `Plugin.define` and `setup`: host gate, accounts, provider, handlers and skills, then one `register` call |
| `src/handlers/` | one handler per declared method: `status`, `accounts_list`, `probe`, `events_list`, the five snapshot reads, and the revoke pair, which refuses because OpenCode owns revocation |
| `src/actions.ts` | the twelve typed actions: their checked input, the preview and the commit |
| `src/skills.ts` | reads, checks and registers `skills/` at setup |
| `src/owners.ts`, `src/redact.ts`, `src/errors.ts` | the owner cache for status, one-line redaction and the handler refusal mapping |
| `src/provider/` | the provider client (`atlassian.ts`), Jira's activity walk (`activity.ts`), the snapshots (`snapshots.ts`) and the site rule (`sites.ts`) |
| `src/table.ts` | the contract's `table` output, built within its own byte ceiling |
| `src/values.ts` | the small readers every provider module shares |
| `src/sources.ts` | the six source names a read may take |
| `src/accounts.ts` | the mcp servers, the `site` profile and status signals |
| `src/status.ts`, `src/command.ts` | the status answer assembly and the `/jira` text |
| `src/watch.ts` | the `mcp.status.changed` watcher that emits `account` |
| `src/manifest.ts` | reads `capabilities` from the installed `package.json` |

`src/index.ts` is one `Plugin.define({ id: manifest.plugin.name, setup })` value. Setup calls `assertHost`, finds each
alias's server entry, registers one vendor MCP server per alias through the contract's `accounts` module, builds the
handlers, and makes one `register` call. `register` owns every door: the agent tool, Code Mode and the RPC method. The
plugin never calls `ctx.tool.add`, `ctx.rpc.register` or `ctx.permission.assert` itself.

## The provider client

`src/provider/atlassian.ts` is the only file that names the endpoint
(`https://mcp.atlassian.com/v2/mcp?tools=all`), the six pinned OAuth scopes and the `atlassian` identity service. It
does not call HTTP itself: every
read runs through OpenCode's own executor for an MCP tool, so the vendor's server holds the credential, the transport
and its schema. It owns the one `Read` type and the one server-name derivation that the provider client, the Jira
activity walk and the account wiring all use.

- The alias resolves through the contract's `serverOf`: `jira` for `default`, `jira-<alias>` otherwise.
- The host's tool id resolves through `toolAction(server, tool)`, so a vendor tool such as
  `searchJiraIssuesUsingJql` on `jira-work` is `jira-work_searchJiraIssuesUsingJql`.
- An executor answer may be structured (`output`) or JSON text (`content`); both are read. A vendor failure is
  `RATE_LIMITED` or `UNAVAILABLE`, and a server that is missing, still connecting, disabled or needs a sign-in gives the
  contract's code with a next step. A nested host permission denial is `PERMISSION_DENIED` with the contract's final
  declined next step, never a provider `UNAVAILABLE`.
- A user entry that is not Atlassian's server is a conflict: the provider refuses before it looks up any tool, so it can
  never call another server's tool.

`src/provider/activity.ts` is Jira's domain logic: the JQL window, the per-site page walk, the settlement delay, the
merged oldest-first page, and the cursor bound to the alias, the exact signed-in Atlassian account id and the site
profile scope, holding each site's last position. It reads through the provider and never names the endpoint.

`src/provider/snapshots.ts` holds the five snapshot reads. Each takes the alias's own site, checks it is a Jira
resource the sign-in reaches through `getAccessibleAtlassianResources`, runs bounded Jira reads, builds the contract's
`table` through `src/table.ts` or its `list` for filters, and answers the snapshot envelope. `src/provider/sites.ts` holds the Jira-only site filter, the
profile's site rule and the snapshot's one-site rule.

## The typed actions

`src/actions.ts` declares twelve typed actions in one table. Each row holds the action's id, the vendor tool, the
caller's input schema and a builder that checks the input and answers the one call the commit sends.

- A preview handler (`plan_<action>`) runs the builder, checks the action's vendor tool is available to the alias
  before any Jira read, reads the signed-in account and Jira resources through the provider's read tools, resolves one
  concrete Jira site, and answers the plan the register stores with the site and membership/account binding. It writes
  nothing and declares only read operations. The pinned sign-in excludes the delete tool, so its preview refuses early
  on a plugin-managed entry; an adopted entry is checked against the tool list.
- A commit handler (`commit_<action>`) takes only the `planId`, verifies the stored call still matches the call rebuilt
  from the plan's checked input and site (a changed target or project is `PLAN_INVALID`), and rechecks the site
  membership, current signed-in account and profile before sending it through the provider. It then emits `changed`
  for each source the action declares in `appliesTo`.
- `createHandlers` builds one plan and one commit handler per declared action, so a manifest row and its handler cannot
  drift apart.

## What is cached

- **Per-alias owner.** The last `atlassianUserInfo` owner a `probe`, `accounts_list` or `events_list` page read,
  persisted per alias under `$XDG_STATE_HOME/jira/owners/` (mode `0600`, atomic write, no secrets), for `status`. Status
  never calls Atlassian. A page always reads the owner itself, so the cache can label status but never an event.
- **No content.** Work items, pages and cursors are not cached: the cursor is the consumer's, and every read asks the
  provider.
- **No credential.** The plugin never holds one.

## OpenCode APIs used

| API | Why |
|---|---|
| `ctx.app.version` | the host gate and status |
| `ctx.options` | the `access` and `accounts` options |
| `ctx.mcp.transform`, `ctx.mcp.list` | one server per alias, its state, and adopting or refusing an existing entry |
| `ctx.tool.list` | the vendor tool executors the provider calls |
| `ctx.agent.transform` | the generated access rules (through `register`) |
| `ctx.agent.list` | the agents status checks when the call asks |
| `ctx.event.subscribe` | `mcp.status.changed` for the `account` nudge |
| `ctx.skill.transform` | registering the plugin's skills |
| `ctx.command.transform`, `ctx.session.synthetic` | the `/jira` status message |
| `ctx.permission`, `ctx.rpc`, `ctx.session` | the doors and the permission gate (through `register`) |

No private OpenCode module is imported, and no per-request hook is used.
