// The real OpenCode 2.6.7 host, through the kit's harness: the committed dist/ loads, the plugin's own methods are tools and
// RPC methods, and the two-account refusals and status answer hold on the real host.
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { createHost } from "@we-the-rebel-alliance/plugin-contract/kit"
import { describe, expect, test } from "vitest"

const root = fileURLToPath(new URL("../..", import.meta.url))

/** The actions' eight suffixes, from one table so a new action is added once. */
const SUFFIXES = ["comment", "comment_update", "issue_create", "issue_update", "issue_assign", "issue_transition", "worklog_add", "issue_link", "issue_watch", "issue_delete", "sprint_update", "version_create"]

/** Every tool the plugin registers: its own methods, named in the host's namespace. */
const OWN_TOOLS = [
  "jira_accounts_add",
  "jira_accounts_list",
  "jira_accounts_remove",
  "jira_events_list",
  "jira_issues_read",
  "jira_sprints_read",
  "jira_boards_read",
  "jira_versions_read",
  "jira_filters_read",
  "jira_plan_revoke",
  "jira_revoke",
  "jira_probe",
  "jira_status",
  ...SUFFIXES.flatMap((suffix) => [`jira_plan_${suffix}`, `jira_commit_${suffix}`]),
].sort()

/** The same methods, as the one RPC registration carries them. */
const RPC_METHODS = OWN_TOOLS.map((tool) => tool.slice("jira_".length)).sort()

describe("the built plugin on OpenCode 2.6.7", () => {
  test(
    "loads, refuses a missing and an unknown account, and answers a valid status",
    { timeout: 120_000 },
    async () => {
      const stateHome = mkdtempSync(join(tmpdir(), "jira-host-state-"))
      const previousStateHome = process.env.XDG_STATE_HOME
      process.env.XDG_STATE_HOME = stateHome
      try {
        const run = await createHost({
          directory: root,
          version: "2.6.7",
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

          const accountCases: readonly (readonly [string, Readonly<Record<string, unknown>>])[] = [
            ["events_list", {}],
            ["probe", {}],
            ["issues_read", {}],
            ["sprints_read", {}],
            ["boards_read", {}],
            ["versions_read", {}],
            ["filters_read", {}],
            ["plan_comment", { issue: "OPS-42", body: "The migration is ready for review." }],
          ]
          for (const [method, input] of accountCases) {
            const missing = await run.call(method, input)
            expect(missing, `${method} without an account`).toMatchObject({ ok: false, code: "ACCOUNT_REQUIRED" })
            const unknown = await run.call(method, { ...input, account: "nobodyhere" })
            expect(unknown, `${method} with an unknown account`).toMatchObject({ ok: false, code: "ACCOUNT_UNKNOWN" })
          }

          const answer = await run.call("status", {})
          expect(answer.ok).toBe(true)
          if (!answer.ok) return
          expect(answer.output).toMatchObject({
            name: "jira",
            version: "0.0.12",
            host: {
              version: "2.6.7",
              range: "2.6.7",
              tested: [],
              note: "OpenCode 2.6.7 is the supported target for jira, and has not been recorded as tested yet.",
            },
            unguardedAgents: [],
          })
          expect((answer.output as { accounts: { alias: string }[] }).accounts.map((account) => account.alias)).toEqual(["work", "personal"])
        } finally {
          await run.close()
        }
      } finally {
        if (previousStateHome === undefined) delete process.env.XDG_STATE_HOME
        else process.env.XDG_STATE_HOME = previousStateHome
        rmSync(stateHome, { recursive: true, force: true })
      }
    },
  )
})
