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
      "package": "github:we-the-rebel-alliance/jira-plugin#v0.0.11",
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

`options.access` is the person's ceiling. Permissions are allow-by-default under `all`: every non-denied method and
pass-through tool runs without forcing a prompt, while explicit user OpenCode rules (`ask` or `deny`), `effect: "deny"`
in the manifest, and the stricter access levels always apply.

| Class | `all` | `ask-changes` | `read-only` |
|---|---|---|---|
| `read` | allow | allow | allow |
| `write` | allow | ask | deny |
| `send` | allow | ask | deny |
| `share` | allow | ask | deny |
| `delete` | allow | ask | deny |
| `export` | allow | ask | deny |
| `admin` | allow | ask | deny |

Under `all`, a declared method or pass-through tool runs without a forced question unless the person adds a rule, an
operator policy denies it, or the manifest marks it `effect: "deny"`. Under `ask-changes`, every mutating method or
tool asks first, including each typed action commit and each non-read pass-through tool. Under `read-only`, every
mutating method or tool is denied, and a non-read RPC call is refused even with a confirmation. A person's own agent
rules come after the generated block and win for one method; status names the agents whose later rules widen a
generated `deny` or `ask`.

The pass-through MCP tools are per alias: a rule for `work` never matches `personal`'s tools. Every raw pass-through
tool follows its declared class, including the action-backed raw tools and the attachment tools
(`uploadAttachmentToJiraIssue` is `write` and `downloadJiraIssueAttachment` is `export`). A typed action's preview
writes nothing and stays a `read`; its commit is the change and follows its class.

### Recipes

A method's action is `jira.<method>` for the plugin's own methods, and `<server>_<tool>` for a pass-through MCP tool: the
`default` account's server is `jira`, so `getJiraIssue` is `jira_getJiraIssue`. A rule after the generated block wins
for one method; put it in the agent that needs it, not at the top level.

An explicit rule narrows one tool, and a rule on a typed commit removes that action:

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

`deny` also hides the tool from the model. An `ask-changes` level, or an explicit `ask` rule, shows the confirmation
before any mutating call runs; a typed action shows more in its preview before you commit.
