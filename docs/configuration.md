# Configuration

The plugin's options, generated from `capabilities.options`.

<!-- generated:configuration -->
| Option | Type | Default | Description |
|---|---|---|---|
| `access` | `all` \| `ask-changes` \| `read-only` | `"all"` | How much the plugin's methods and the account's MCP tools may do. |
| `accounts` | object | none | One profile per account alias. |
| `allowUntestedHost` | boolean | `false` | Accepted and has no effect. The plugin starts on other OpenCode versions, and status reports them as untested. |
| `oauth` | object | none | OAuth client options for external redirect sign-in. |
<!-- /generated:configuration -->

## Example

```json
{
  "plugins": [
    {
      "package": "github:we-the-rebel-alliance/jira-plugin#v0.0.0-beta.7",
      "options": {
        "access": "ask-changes",
        "accounts": { "work": { "site": "2f1c9a3e-4b2d-4c1a-9f7e-8d6b5a4c3e21" }, "personal": {} }
      }
    }
  ]
}
```

An empty profile reads every Jira site the sign-in reaches. With no `accounts` option the plugin serves one `default`
account, the MCP server `jira`.

## Access

`options.access` is the person's ceiling. A method's class decides what the level does, and a method's `effect`
narrows it further:

- every typed action commit and `revoke` declares `effect: "ask"`, so it asks even under `all`; `revoke` still refuses
  with `UNAVAILABLE`, because the plugin cannot revoke a host-held Jira sign-in;
- the eight raw tools a typed action commits (`addOrEditJiraIssueComment`,
  `createJiraIssue`, `editJiraIssue`, `transitionJiraIssue`, `addOrEditJiraIssueWorklog`, `createJiraIssueLink`,
  `watchJiraIssue` and `deleteJiraIssue`) carry `effect: "ask"` so every direct call asks, while a commit's own
  in-flight call runs without a second question; every other
  non-read pass-through tool follows its class;
- previews and read tools have no narrowing effect.

| Class | `all` | `ask-changes` | `read-only` |
|---|---|---|---|
| `read` | allow | allow | allow |
| `write` | allow | ask | deny |
| `send` | ask | ask | deny |
| `share` | ask | ask | deny |
| `delete` | ask | ask | deny |
| `export` | ask | ask | deny |
| `admin` | ask | ask | deny |

The pass-through MCP tools are per alias: a rule for `work` never matches `personal`'s tools. Read pass-through tools
follow the `read` row. The eight raw tools a typed action commits carry `effect: "ask"` under `all` and `ask-changes`,
so every direct call asks; only the commit's own fresh inner call id runs without a second question. `uploadAttachmentToJiraIssue` and
`createJiraIssueRemoteIssueLink` also ask every time, even when a saved rule allows the plugin. Every other non-read pass-through tool follows its class: `write` runs under `all` and asks under
`ask-changes`, while `delete`, `admin` and `export` ask under `all` and `ask-changes`, including attachment download (`export`). `read-only` denies every non-read pass-through tool at the rule level, and
a `read-only` plugin also refuses a non-read method over RPC, even with a confirmation.

A person's own agent rules come after the generated block and still win for one method; status names the agents whose
later rules widen a generated `ask` or `deny`.

### Recipes

A method's action is `jira.<method>` for the plugin's own methods, and `<server>_<tool>` for a pass-through MCP tool: the
`default` account's server is `jira`, so `getJiraIssue` is `jira_getJiraIssue`. A rule after the generated block wins
for one method; put it in the agent that needs it, not at the top level.

For the eight action-backed raw pass-through tools, the vendor's own tool asks every time; the action shows more before
you decide. Every other non-read pass-through tool follows its class; an explicit rule can still narrow one of them,
and a rule on a typed commit removes that action:

```json
{
  "agents": {
    "build": {
      "permissions": [
        { "action": "jira_manageJiraSprint", "resource": "*", "effect": "deny" },
        { "action": "jira_createJiraIssue", "resource": "*", "effect": "deny" },
        { "action": "jira_deleteJiraIssue", "resource": "*", "effect": "deny" }
      ]
    }
  }
}
```

A top-level rule turns one tool off for every agent:

```json
{ "action": "jira_deleteJiraIssue", "resource": "*", "effect": "deny" }
```

A typed action's preview is a `read` and its commit a change, so a rule on `jira_commit_comment` follows the `send`
row and one on `jira_plan_comment` the `read` row. A rule on a commit does not reach its preview, and the preview
writes nothing: deny the commit, or the whole access level.

```json
{ "action": "jira_commit_comment", "resource": "*", "effect": "deny" }
```

`deny` also hides the tool from the model. For the eight changes with typed actions, the vendor's own tool asks every
time; the action shows more before you decide.
