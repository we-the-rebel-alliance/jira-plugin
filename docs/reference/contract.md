# Contract

What the Jira plugin is for, where its concerns end, and what a host takes on when it installs it. The README carries
the same five lines; this page says them in full.

## For

A person who works in Jira and wants their OpenCode agent to read and change Jira work items in the same session as
their other work. The agent reaches Jira through Atlassian's own Jira MCP tools, passed through unchanged, under the
plugin's `all`, `ask-changes` or `read-only` access level.

The plugin serves several Jira accounts at once. Each alias has its own MCP server (`jira` or `jira-<alias>`) and its
own sign-in, and an alias's access rule never reaches another alias. It adds its own methods: `events_list` for the work
items that changed for the signed-in person, `issues_read` and `sprints_read` for two table snapshots, a preview and a
commit for each of eight typed actions, `probe` for the signed-in owner, and `status` for the state of each alias.

## Not for

- **Jira itself and its sign-in.** Atlassian runs the Jira MCP server and holds the OAuth grant. OpenCode holds the
  connection and asks the person to sign in; the plugin holds no credential.
- **The plugin contract, conformance and `plugin-kit`.** `we-the-rebel-alliance/plugin-contract` holds the manifest
  schema, the access and account rules, the conformance suite and the kit.
- **Another Atlassian product.** The connector reads Jira only and reaches no Confluence, Bitbucket or other product.
- **A Jira REST client.** Every call runs through OpenCode's MCP transport; the plugin makes no HTTP request itself.

## Publishes

A release is the GitHub Release at tag `v<version>` on a `master` commit whose CI passed. The release at `v0.0.9`
carries:

- `we-the-rebel-alliance-jira-plugin-0.0.9.tgz`, the `npm pack` of the plugin at version 0.0.9, with capabilities
  manifest schema v1. It holds the committed `dist/index.js`, the skills, the assets and the licence files.
- `conformance.json`, the `plugin-kit check --json` report for plugin-contract v0.0.0-beta.
- `SHA256SUMS`, the SHA-256 hashes of the tarball and `conformance.json`.

Nothing is published to npm. A consumer pins the tag `github:we-the-rebel-alliance/jira-plugin#v0.0.9`; the committed
`dist/` is what the tag installs, so an install builds nothing.

## Consumes

- **OpenCode's public plugin API.** `@opencode/plugin` 2.6.4 is the tested host, and the manifest accepts
  `>=2.5.1 <2.7.0`, so every other release in that range starts untested. `@opencode/client` and `@opencode/sdk` 2.6.4
  are development dependencies. Every package is
  pinned in `package-lock.json`.
- **`@we-the-rebel-alliance/plugin-contract`.** The plugin takes the contract's manifest, access, accounts, cursor,
  events and register modules at tag `v0.0.0-beta`, locked in `package-lock.json` to commit
  `06404083bb6a9f201e05c95410afefcbee0ca570`. The runtime modules are bundled into `dist/index.js`; the conformance
  suite and `plugin-kit` are development-only.
- **Atlassian's Jira MCP server.** The one endpoint is `https://mcp.atlassian.com/v2/mcp?tools=all`, reached through
  OpenCode's MCP transport. The `?tools=all` query makes Atlassian publish one named tool per Jira tool, and the six
  pinned OAuth scopes narrow the sign-in to Jira read, write and search. The plugin calls no Jira REST API directly.

## Run by

The OpenCode hosts that install it:

- **the host that serves a team**, which installs the released tag for the people it serves.
- **a person's own OpenCode**, which installs the same tag with `opencode plugin add`.

`deploy` does not run the plugin and pins nothing here. The plugin has no service or server process of its own; the
MCP server that holds the sign-in is Atlassian's.
