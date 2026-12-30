# Contract

What the Jira plugin is for, where its concerns end, and what a host takes on when it installs it. The README carries
the same five lines; this page says them in full.

## For

A person who works in Jira and wants their OpenCode agent to read Jira work items and change them through typed actions
in the same session as their other work. The agent reads through Atlassian's own Jira MCP read tools, passed through
unchanged, under the plugin's `all`, `ask-changes` or `read-only` access level. Permissions are allow-by-default under
`all`; `ask-changes` asks before every change, `read-only` denies changes, and a user rule or `effect: "deny"` always
applies.

The plugin serves several Jira accounts at once. Each alias has its own MCP server (`jira` or `jira-<alias>`) and its
own sign-in, and an alias's access rule never reaches another alias. It adds its own methods: `events_list` for the work
items that changed for the signed-in person, `issues_read`, `sprints_read`, `boards_read`, `versions_read` and
`filters_read` for five snapshots, a preview and a commit for each of twelve typed actions, a `plan_revoke` and
`revoke` pair that always refuses because OpenCode owns the sign-in, `probe` and `accounts_list` for the signed-in
owner and connected aliases, and `status` for the state of each alias. Snapshots require the alias's `site` cloud id; action previews resolve one concrete Jira site and bind the
signed-in account, and commits recheck both and the profile.

## Not for

- **Jira itself and its sign-in.** Atlassian runs the Jira MCP server and holds the OAuth grant. OpenCode holds the
  connection and asks the person to sign in; the plugin holds no credential, cannot revoke the host sign-in and refuses
  `revoke` with `UNAVAILABLE`.
- **The plugin contract, conformance and `plugin-kit`.** `we-the-rebel-alliance/plugin-contract` holds the manifest
  schema, the access and account rules, the conformance suite and the kit.
- **Another Atlassian product.** The connector reads Jira only and reaches no Confluence, Bitbucket, Jira Service
  Management or other product. A site the resource read lists for another product is ignored.
- **A Jira REST client.** Every call runs through OpenCode's MCP transport; the plugin makes no HTTP request itself.

## Publishes

A release is the GitHub Release at an annotated tag `v<version>` on a `master` commit whose CI passed.
`v0.0.11` is a release for OpenCode 2.6.7; it carries:

- `we-the-rebel-alliance-jira-plugin-0.0.11.tgz`, the `npm pack` of the plugin at version 0.0.11, with
  capabilities manifest schema v2. It holds the committed `dist/index.js`, the skills, the assets and the licence files.
- `conformance.json`, the `plugin-kit check --json` report for plugin-contract v0.8.3.
- `SHA256SUMS`, the SHA-256 hashes of the tarball and `conformance.json`.

Nothing is published to npm. A consumer pins the tag `github:we-the-rebel-alliance/jira-plugin#v0.0.11`; the
committed `dist/` is what the tag installs, so an install builds nothing.

## Consumes

- **OpenCode's public plugin API.** `@opencode/plugin` 2.6.7 is the supported target (`tested` stays empty until
  binary qualification). Another OpenCode version is not refused: the plugin starts and `status` reports it as untested.
  Only a missing host function refuses, naming it. `@opencode/client` and `@opencode/sdk` 2.6.7
  are development dependencies. Every package is pinned in `package-lock.json`.
- **`@we-the-rebel-alliance/plugin-contract`.** The plugin takes the contract's manifest, access, accounts, cursor,
  events, outputs and register modules at tag `v0.8.3`, locked in `package-lock.json` to commit
  `cccf84a31421717b335bde9f7d06bf86e5a863ec`. The runtime modules are bundled
  into `dist/index.js`; the conformance suite and `plugin-kit` are development-only.
- **Atlassian's Jira MCP server.** The one endpoint is `https://mcp.atlassian.com/v2/mcp?tools=all`, reached through
  OpenCode's MCP transport. The `?tools=all` query makes Atlassian publish one named tool per Jira tool, and the six
  pinned OAuth scopes narrow the sign-in to Jira agent-interface read, write and search. The plugin calls no Jira REST API
  directly.

## Run by

The OpenCode hosts that install it:

- **the host that serves a team**, which installs the released tag for the people it serves.
- **a person's own OpenCode**, which installs the same tag with `opencode plugin add`.

`deploy` does not run the plugin and pins nothing here. The plugin has no service or server process of its own; the
MCP server that holds the sign-in is Atlassian's.
