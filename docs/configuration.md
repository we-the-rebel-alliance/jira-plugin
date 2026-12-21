# Configuration

The plugin's options, generated from `capabilities.options`.

<!-- generated:configuration -->
| Option | Type | Default | Description |
|---|---|---|---|
| `access` | `all` \| `ask-changes` \| `read-only` | `"all"` | How much the plugin's methods and the account's MCP tools may do. |
| `accounts` | object | none | One profile per account alias. |
| `allowUntestedHost` | boolean | `false` | Start outside the tested OpenCode range. |
<!-- /generated:configuration -->

## Example

```json
{
  "plugins": [
    {
      "package": "github:we-the-rebel-alliance/jira-plugin#v0.0.8",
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

`options.access` is the person's ceiling. A method's class decides what the level does; the plugin declares no `effect`
on any method, so nothing narrows the table further.

| Class | `all` | `ask-changes` | `read-only` |
|---|---|---|---|
| `read` | allow | allow | allow |
| `write` | allow | ask | deny |
| `send` | allow | ask | deny |
| `share` | allow | ask | deny |
| `delete` | allow | ask | deny |
| `export` | allow | ask | deny |
| `admin` | allow | ask | deny |

The pass-through MCP tools follow the same table, per alias: a rule for `work` never matches `personal`'s tools. A
`read-only` plugin also refuses a non-read method over RPC, even with a confirmation.

A person's own agent rules come after the generated block and still win for one method; status names the agents whose
later rules widen a generated `ask` or `deny`.

### Recipes

A method's action is `jira.<method>` for the plugin's own methods, and `<server>_<tool>` for a pass-through MCP tool: the
`default` account's server is `jira`, so `getJiraIssue` is `jira_getJiraIssue`. A rule after the generated block wins
for one method; put it in the agent that needs it, not at the top level.

One agent may read but not close a sprint or create work items:

```json
{
  "agents": {
    "build": {
      "permissions": [
        { "action": "jira_manageJiraSprint", "resource": "*", "effect": "deny" },
        { "action": "jira_createJiraIssue", "resource": "*", "effect": "deny" }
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
row and one on `jira_plan_comment` the `read` row. A rule on a commitment's commit does not reach its preview, and the
preview writes nothing: deny the commit, or the whole access level.

```json
{ "action": "jira_commit_comment", "resource": "*", "effect": "deny" }
```

`deny` also hides the tool from the model. A rule cannot see which operation a multi-operation tool makes
(`manageJiraSprint`, `manageJiraProjectVersion`), so the skill names the operation before the call.
