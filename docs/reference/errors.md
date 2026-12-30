# Errors

Every refusal has the shape `CODE: What happened. Next step: What to do.` Read the next step first: it names the one
thing to do. `/jira` prints every alias's state and the plugin's next step.

The codes are the plugin contract's, so they mean here what they mean in every plugin of the organisation. The README
carries the same table, generated from this plugin's manifest.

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
| `NOT_FOUND` | the requested item does not exist |
| `SCHEMA_VIOLATION` | an answer does not keep the contract's shape |
| `PERMISSION_DENIED` | the person's grant does not cover the call, or the person declined the change |
| `PLAN_INVALID` | the plan is missing, or belongs to another method |
| `PLAN_USED` | the plan is already in flight or failed after starting |
| `GRANT_INVALID` | the action grant did not verify, or was already spent |
| `HOST_UNTESTED` | OpenCode is outside the plugin's tested range |
| `OPTIONS_INVALID` | the plugin's options do not match their schema |
| `UNAVAILABLE` | the provider could not be reached |

## What the plugin itself answers

The plugin's own methods and its typed actions answer the codes below; permissions are allow-by-default under `all`,
`ask-changes` asks before every change, `read-only` denies changes, and a user rule or manifest `effect: "deny"` always
applies. Every raw pass-through
`mcp:` tool is governed by its class and access rule.

- **The account:** `NEEDS_SIGN_IN`, `ACCOUNT_REQUIRED`, `ACCOUNT_UNKNOWN` and `OPTIONS_INVALID` come from resolving the
  alias, its profile and its server entry.
- **The read:** `CURSOR_INVALID`, `INPUT_INVALID`, `SOURCE_UNKNOWN`, `RATE_LIMITED` and `UNAVAILABLE` come from
  `events_list`, `probe` and the five snapshots.
- **The action:** `PLAN_INVALID` comes from a commit whose stored plan is not its preview's, or whose profile, site or
  input changed; `ACCOUNT_MISMATCH` from a plan made for another account or a changed signed-in account;
  `GRANT_INVALID` from an action grant that did not verify; and `PERMISSION_DENIED` from an access level, an agent's
  rules or a host policy that denies the commit or its nested vendor call.
- **The gate:** `PERMISSION_DENIED` comes from the person's access level and the agent's rules.
- **The host:** `status` reports an OpenCode version other than 2.6.7 as untested without refusing it; only a missing
  host function refuses at setup (naming the missing function), and `SCHEMA_VIOLATION` comes from a skill file that
  does not match its schema.

[Guides: troubleshooting](../guides/troubleshooting.md) has what to do for the ones a person meets.
