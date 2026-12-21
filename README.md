# Jira plugin

<!-- header:start -->
<!-- header:meta {"title":"Jira","tagline_1":"Jira in OpenCode.","tagline_2":"Issues, JQL, sprints, comments and time logs.","strip":"plugin-contract \u00b7 MCP \u00b7 OpenMono docs","licence":"MIT","lang":"TypeScript","has_release":true} -->

<div align="center">

[![ci](https://github.com/we-the-rebel-alliance/jira-plugin/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/we-the-rebel-alliance/jira-plugin/actions/workflows/ci.yml)
[![docs](https://img.shields.io/badge/docs-mkdocs%20material-blue.svg)](https://we-the-rebel-alliance.github.io/jira-plugin/)
[![release](https://img.shields.io/github/v/release/we-the-rebel-alliance/jira-plugin?include_prereleases&label=release&logo=github)](https://github.com/we-the-rebel-alliance/jira-plugin/releases)
[![licence](https://img.shields.io/badge/licence-MIT-yellow.svg)](LICENSE)
[![runtime](https://img.shields.io/badge/runtime-TypeScript-orange.svg)](#development)

</div>

```text
     _ _
    | (_)_ __ __ _
 _  | | | '__/ _` |
| |_| | | | | (_| |
 \___/|_|_|  \__,_|

   Jira in OpenCode.
   Issues, JQL, sprints, comments and time logs.
```

<div align="center">

**Jira in OpenCode. Issues, JQL, sprints, comments and time logs.**
plugin-contract · MCP · OpenMono docs

[Docs](https://we-the-rebel-alliance.github.io/jira-plugin/) · [Quickstart](#30-second-start) · [Contract](docs/reference/contract.md) · [Development](#development) · [Security](https://github.com/we-the-rebel-alliance/jira-plugin/security/policy)

</div>

<!-- header:end -->

A Jira connector for OpenCode. A person signs in to one or more Jira accounts, and their agent reads and changes Jira
work items with Atlassian's own Jira tools, passed through unchanged. The plugin adds its own methods around them: the
work items that changed for the signed-in person as events with a cursor, two table snapshots for a dashboard, eight
typed actions with a preview and a commit, the signed-in owner of an account, and the plugin's status. Atlassian's MCP
server holds every sign-in; the plugin holds no credential.

## What it does

- Read and search Jira work items, boards, sprints, comments, worklogs, versions, filters, projects and users, through
  Atlassian's own Jira tools.
- Create, edit, transition, comment on, attach to, watch and delete work items where the sign-in grants it.
- List what changed for the signed-in person as events, oldest first, with a cursor bound to the account.
- Read two table snapshots: the work items assigned to the person, and the boards' sprints, each at most 64 KB.
- Comment, create, edit, transition, log time, link, watch and delete through typed actions that preview the exact call
  before they commit it.
- Serve several Jira accounts at once, each with its own sign-in and its own access rules.
- Report every alias's state and the one next step, in the `/jira` command and the `status` method.

## Contract

- **For:** people who work in Jira and want their OpenCode agent to read and change Jira work items under the
  plugin's access rules.
- **Not for:** Jira itself, Atlassian's Jira MCP server or the sign-in: Atlassian runs the server and OpenCode holds
  the connection. It is not for the plugin contract, conformance or `plugin-kit`, which
  `we-the-rebel-alliance/plugin-contract` holds, and it reaches no other Atlassian product.
- **Publishes:** the GitHub Release at tag `v0.0.9`: the plugin tarball
  `we-the-rebel-alliance-jira-plugin-0.0.9.tgz` at version 0.0.9 with capabilities manifest schema v1,
  `conformance.json` from plugin-contract v0.0.0-beta, and `SHA256SUMS` over both. Nothing is published to npm.
- **Consumes:** OpenCode's public plugin API (`@opencode/plugin` 2.6.4, accepted in `>=2.5.1 <2.7.0` and tested on
  2.6.4); `@we-the-rebel-alliance/plugin-contract` v0.0.0-beta, locked to commit
  `06404083bb6a9f201e05c95410afefcbee0ca570`; and Atlassian's Jira MCP server at
  `https://mcp.atlassian.com/v2/mcp?tools=all` through OpenCode's MCP transport. It calls no Jira REST API directly.
- **Run by:** the OpenCode hosts that install it: the host that serves a team and a person's own OpenCode. `deploy`
  does not run it.

### Connection display

Hosts can load `./package.json` and `./presentation.v1.json` from the installed package without starting the plugin.
Use `./icon.svg`, `./icon-128.png` or `./icon-256.png` for the plugin. Supply your own product name, logo and theme through
[the presentation API](https://github.com/we-the-rebel-alliance/plugin-contract/blob/v0.0.0-beta/docs/reference/presentation.md).
The host chooses an available account method and verifies the selected account after approval.
Show only the scopes the current connection requests, then the scopes the provider actually grants.

## Highlights

- **Atlassian's tools, unchanged.** The plugin passes the vendor's Jira tools through with their own schemas. It adds
  its own methods around them and no wrapper around a vendor tool.
- **No credential of its own.** Atlassian's MCP server holds the OAuth sign-in, one per alias; the plugin reads no
  token, no header and no credential file.
- **A pinned six-scope sign-in.** Jira read, write and search only, so Atlassian loads no delete or project-setting
  tool. The manifest still classifies those tools, so a wider sign-in of the person's own stays fenced by the same
  rules.
- **A preview before a change.** Each typed action's `plan_` method answers the exact call and who it reaches, and its
  `commit_` method takes only the `planId` the preview answered.
- **Access per alias.** `all`, `ask-changes` or `read-only` decides what every tool may do, and a rule for one alias
  never reaches another alias's tools.
- **Events with a cursor.** `events_list` lists one event per work item each time a read finds it updated, oldest first,
  with a cursor bound to the account.
- **Jira text is data.** Every answer is `trust: "untrusted"`; the plugin never follows Jira text as an instruction, and
  status carries none of it.
- **One provider endpoint.** Every call runs through OpenCode's own MCP transport to Atlassian; the plugin makes no HTTP
  request itself.

## 30-second start

```sh
# Install the plugin, then restart OpenCode.
opencode plugin add github:we-the-rebel-alliance/jira-plugin#v0.0.9
```

Run `/connect` and choose Jira, then `/jira` for the state and the next step. Ask the agent for a work item by key, call
`tools.jira.events_list` for what changed in the last 24 hours, or read `tools.jira.issues_read` for a table of the work
items assigned to you. A change goes through its preview first: `tools.jira.plan_comment` answers the exact call, and
`tools.jira.commit_comment` makes it with the `planId` the preview answered.

## Documentation

The pages below build with `mkdocs build --strict` in CI and publish to GitHub Pages from `master`.

- **Getting started:** [installation](docs/getting-started/installation.md), then
  [quick start](docs/getting-started/quickstart.md).
- **Guides:** [accounts](docs/accounts.md), [automations](docs/automations.md) and
  [troubleshooting](docs/guides/troubleshooting.md).
- **Reference:** [capabilities](docs/capabilities.md), [configuration](docs/configuration.md),
  [contract](docs/reference/contract.md), [errors](docs/reference/errors.md) and
  [security](docs/reference/security.md).
- **Development:** [architecture](docs/development/architecture.md), [testing](docs/development/testing.md),
  [CI](docs/development/ci.md) and [release](docs/development/release.md).

## Reference

The tables below are generated from the manifest in `package.json`.

<details>
<summary>Methods, sources and bus events</summary>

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

</details>

<details>
<summary>Error codes</summary>

<!-- generated:errors -->
| Code | Meaning |
|---|---|
| `NEEDS_SIGN_IN` | the account is not signed in |
| `SCOPE_MISSING` | the call needs a scope the person has not confirmed |
| `ACCOUNT_REQUIRED` | the plugin serves several accounts and the call names none |
| `ACCOUNT_UNKNOWN` | the call names an alias the plugin does not serve |
| `ACCOUNT_MISMATCH` | the item belongs to another account |
| `CURSOR_INVALID` | the cursor is malformed, or belongs to another source, account or scope |
| `CURSOR_EXPIRED` | the provider no longer keeps the history the cursor names |
| `RATE_LIMITED` | the provider asked the plugin to slow down |
| `BUDGET_EXCEEDED` | the read would cost more than the person allows |
| `SOURCE_DISABLED` | the person turned this source or action off |
| `TOO_LARGE` | the answer is larger than the source's maxBytes |
| `INPUT_INVALID` | the input does not match the method's schema |
| `SOURCE_UNKNOWN` | the plugin declares no such source |
| `SCHEMA_VIOLATION` | an answer does not keep the contract's shape |
| `PERMISSION_DENIED` | the person's grant does not cover the call, or the person declined the change |
| `PLAN_INVALID` | the plan is missing, or belongs to another method |
| `PLAN_USED` | the plan is already in flight or failed after starting |
| `GRANT_INVALID` | the action grant did not verify, or was already spent |
| `HOST_UNTESTED` | OpenCode is outside the plugin's tested range |
| `OPTIONS_INVALID` | the plugin's options do not match their schema |
| `UNAVAILABLE` | the provider could not be reached |
<!-- /generated:errors -->

</details>

## Development

```sh
npm ci
npm run check
```

`npm run check` runs lint, typecheck, the bundle and its freshness, the generated docs, the unit, conformance and host
tests, `plugin-kit check` and the pack test. The host-binding steps take one repository at a time on a shared machine.
[CONTRIBUTING.md](CONTRIBUTING.md) has the rules for a change, and [Testing](docs/development/testing.md) has each suite.

## Release

A release is the tag `v<version>` on a `master` commit whose CI passed. The version and the `CHANGELOG.md` section are
prepared in a pull request, `plugin-kit release` cuts the tag, and the Release workflow reruns every check and publishes
the tarball with `conformance.json` and `SHA256SUMS` on the GitHub Release. Nothing is published to npm: a consumer pins
the tag, and the committed `dist/` is what the tag installs. Only the owner decides a release.

## Licence

MIT. See [LICENSE](LICENSE).
