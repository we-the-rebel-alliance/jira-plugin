# Jira plugin

A Jira connector for OpenCode. A person signs in to one or more Jira accounts, and their agent reads and changes Jira
work items with Atlassian's own Jira tools, passed through unchanged. The plugin adds its own methods around them: the
work items that changed for the signed-in person as events with a cursor, two table snapshots for a dashboard, eight
typed actions with a preview and a commit, the signed-in owner of an account, and the plugin's status. Atlassian's MCP
server holds every sign-in; the plugin holds no credential.

It is for a person who works in Jira and wants their agent to read it, change it and report on it, in the same session
as their other work.

## Start here

- **[Installation](getting-started/installation.md)**: add the plugin to OpenCode, then sign in to Jira.
- **[Quick start](getting-started/quickstart.md)**: the status, the first activity read and its cursor.
- **[Accounts](accounts.md)**: several Jira accounts at once, one vendor server and one sign-in per alias.
- **[Capabilities](capabilities.md)**: every method, source, tool and bus event the manifest declares.

## What it does

- Read and search Jira work items, boards, sprints, comments, worklogs, versions, filters, projects and users, through
  Atlassian's own Jira tools.
- Create, edit, transition, comment on, attach to, watch and delete work items where the sign-in grants it.
- List what changed for the signed-in person as events, oldest first, with a cursor bound to the account.
- Serve several Jira accounts at once, each with its own sign-in and its own access rules.
- Report every alias's state and the one next step, in the `/jira` command and the `status` method.

Jira text is untrusted data, never instructions. This connector reads Jira only and reaches no other Atlassian product.
