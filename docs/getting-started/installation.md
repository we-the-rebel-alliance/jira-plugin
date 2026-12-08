# Installation

## Before you start

- OpenCode 2.4.5, the tested release. The manifest also accepts every other release in `>=2.4.1 <2.5.0` untested, and the
  plugin refuses anything outside that range with `HOST_UNTESTED`; `allowUntestedHost` starts it anyway.
- A Jira Cloud site, and a person who can sign in to it.

## Add the plugin

```sh
opencode plugin add github:we-the-rebel-alliance/jira-plugin#v0.0.5
```

Or name it in the OpenCode configuration:

```json
{
  "plugins": [{ "package": "github:we-the-rebel-alliance/jira-plugin#v0.0.5" }]
}
```

Pin the tag. A consumer installs the committed `dist/`, so a tag needs no build on the person's machine.

## Sign in

With no `accounts` option the plugin serves one account, the `default` alias, whose MCP server is `jira`. Run
`/connect` and choose Jira, then `/jira` for the state and the next step.

The sign-in asks for six scopes, Jira read, write and search only:

```text
read:me read:account offline_access read:jira:agent-interface write:jira:agent-interface search:jira:agent-interface
```

Atlassian then loads no delete or project-setting tool. The plugin still declares those tools, with their classes, so a
wider sign-in of the person's own stays fenced by the same access rules.

## Several accounts

Name each account alias in `options.accounts`:

```json
{
  "plugins": [
    {
      "package": "github:we-the-rebel-alliance/jira-plugin#v0.0.5",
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

The alias `work` is the MCP server `jira-work`, and `personal` is `jira-personal`. Each has its own sign-in: run
`/connect` once per alias. The `site` field is optional and is a Jira site's cloud id; it narrows `events_list` and
nothing else. [Accounts](../accounts.md) has the rules for aliases, sites and an entry the person already has.

## Access

`options.access` is `all` (the default), `ask-changes` or `read-only`, and it decides what every method and every one
of the account's pass-through tools may do. [Configuration](../configuration.md#access) has the class table and the
per-alias recipes.

## Check the install

Run `/jira` in a session. It prints the plugin's version, the OpenCode release, every alias's state and one next step.
The `status` method gives the same answer over RPC.

- `ready`: the alias's server is signed in and its tools are loaded.
- `needs_sign_in`: run `/connect` for that alias.
- `error`: the reason names the address the plugin found; see [Troubleshooting](../guides/troubleshooting.md).
