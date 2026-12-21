// The real OpenCode 2.6.4 host, through the kit's harness: the committed dist/ loads, the plugin's own methods are tools and
// RPC methods, and the two-account refusals and status answer hold on the real host.
import { fileURLToPath } from "node:url"
import { createHost } from "@we-the-rebel-alliance/plugin-contract/kit"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../..", import.meta.url))

/** The actions' eight suffixes, from one table so a new action is added once. */
const SUFFIXES = ["comment", "issue_create", "issue_update", "issue_transition", "worklog_add", "issue_link", "issue_watch", "issue_delete"]

/** Every tool the plugin registers: its own methods, named in the host's namespace. */
const OWN_TOOLS = [
  "jira_accounts_list",
  "jira_events_list",
  "jira_issues_read",
  "jira_sprints_read",
  "jira_plan_revoke",
  "jira_revoke",
  "jira_probe",
  "jira_status",
  ...SUFFIXES.flatMap((suffix) => [`jira_plan_${suffix}`, `jira_commit_${suffix}`]),
].sort()

/** The same methods, as the one RPC registration carries them. */
const RPC_METHODS = OWN_TOOLS.map((tool) => tool.slice("jira_".length)).sort()

describe("the built plugin on OpenCode 2.6.4", () => {
  test(
    "loads, refuses a missing and an unknown account, and answers a valid status",
    { timeout: 120_000 },
    async () => {
      const run = await createHost({
        directory: root,
        version: "2.6.4",
        pluginId: "jira",
        options: { access: "all", accounts: { work: {}, personal: {} } },
      })
      try {
        expect(run.failure).toBeUndefined()
        expect(run.refusal).toBeUndefined()
        expect(run.definition?.id).toBe("jira")
        expect(run.tools.map((tool) => tool.id).sort()).toEqual(OWN_TOOLS)
        expect([...(run.rpc?.methods ?? [])].sort()).toEqual(RPC_METHODS)
        expect(run.rpc?.events).toEqual(["changed", "account"])

        const missing = await run.call("events_list", {})
        expect(missing).toMatchObject({ ok: false, code: "ACCOUNT_REQUIRED" })

        const unknown = await run.call("events_list", { account: "nobodyhere" })
        expect(unknown).toMatchObject({ ok: false, code: "ACCOUNT_UNKNOWN" })

        const answer = await run.call("status", {})
        expect(answer.ok).toBe(true)
        if (!answer.ok) return
        expect(answer.output).toMatchObject({
          name: "jira",
          version: "0.0.9",
          host: { version: "2.6.4", range: ">=2.5.1 <2.7.0", tested: ["2.6.4", "2.5.1"] },
          unguardedAgents: [],
        })
        expect((answer.output as { accounts: { alias: string }[] }).accounts.map((account) => account.alias)).toEqual(["work", "personal"])
      } finally {
        await run.close()
      }
    },
  )
})
