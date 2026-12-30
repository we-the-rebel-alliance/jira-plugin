# Installation

## Before you start

- OpenCode 2.6.7, the release this plugin supports. Another OpenCode version is not refused: the plugin starts and
  `status` reports it as untested. Only a missing host function refuses, naming it. `allowUntestedHost` is accepted and
  has no effect. `tested` stays empty until binary verification of 2.6.7 exists.
- A Jira Cloud site, and a person who can sign in to it.

## Add the plugin

```sh
opencode plugin add github:we-the-rebel-alliance/jira-plugin#v0.0.12
```

Or name it in the OpenCode configuration:

```json
{
  "plugins": [{ "package": "github:we-the-rebel-alliance/jira-plugin#v0.0.12" }]
}
```

Pin the tag. A consumer installs the committed `dist/`, so a tag needs no build on the person's machine.

## Sign in

With no `accounts` option the plugin serves one account, the `default` alias, whose MCP server is `jira`. Open
`/mcps`, choose `jira` and sign in, or run `opencode mcp auth jira`, then `/jira` for the state and the next step.

The sign-in asks for six scopes, Jira agent-interface read, write and search:

```text
read:me read:account offline_access read:jira:agent-interface write:jira:agent-interface search:jira:agent-interface
```

Atlassian then loads no delete or management tool. Tools behind `delete:jira:agent-interface` and
`manage:jira:agent-interface` appear only on an entry configured with those scopes; neither version requests them by
default. The plugin still declares those tools, with their classes and
effects, so a wider sign-in of the person's own stays governed by the same access rules; every raw pass-through tool
follows its class under allow-by-default permissions, and attachment upload and download follow their `write` and
`export` classes. On a plugin-managed server the
`plan_issue_delete` preview refuses with `UNAVAILABLE` before any Jira read, because the pinned scopes do not grant
`deleteJiraIssue`.

## Several accounts

Name each account alias in `options.accounts`:

```json
{
  "plugins": [
    {
      "package": "github:we-the-rebel-alliance/jira-plugin#v0.0.12",
      "options": {
        "access": "ask-changes",
        "accounts": {
          "work": { "site": "2f1c9a3e-4b2d-4c1a-9f7e-8d6b5a4c3e21" },
          "personal": {}
        }
      }
    }
  ]
}
```

The alias `work` is the MCP server `jira-work`, and `personal` is `jira-personal`. Each has its own sign-in: open
`/mcps`, choose that server and sign in (or run `opencode mcp auth <server>`) once per alias. The `site` field is optional and is a Jira site's cloud id; it narrows `events_list` and
typed action previews and commits, every snapshot requires it, and a typed action preview or commit checks the site
against the Jira resources the sign-in reaches. [Accounts](../accounts.md) has the rules for aliases, sites and an
entry the person already has.

## Access

`options.access` is `all` (the default), `ask-changes` or `read-only`, and it decides what every read, preview and
typed commit may do. Permissions are allow-by-default under `all`; `ask-changes` asks before every change, `read-only`
refuses changes, and an explicit user rule or manifest `effect: "deny"` always applies. [Configuration](../configuration.md#access)
has the class table and the per-alias recipes.

## Check the install

Run `/jira` in a session. It prints the plugin's version, the OpenCode release, every alias's state and one next step.
The `status` method gives the same answer over RPC.

- `ready`: the alias's server is signed in and its tools are loaded.
- `needs_sign_in`: open `/mcps`, choose that alias's server (`jira` or `jira-<alias>`) and sign in, or run `opencode mcp auth <server>`.
- `error`: the reason names the address the plugin found; see [Troubleshooting](../guides/troubleshooting.md).
