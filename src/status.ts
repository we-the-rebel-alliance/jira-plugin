import { accountStatuses, statusAnswer, type AccountTelemetryTrace, type StatusAnswer } from "@we-the-rebel-alliance/plugin-contract/accounts"
import type { UnguardedAgentsResult } from "@we-the-rebel-alliance/plugin-contract/access"
import { accountSignals } from "./accounts.ts"
import type { HandlerDeps } from "./handlers/deps.ts"
import { safeReason } from "./redact.ts"

/**
 * The one assembly of the `status` answer: each alias's server signal, the owner a probe last read, the account problems
 * and what `call.unguardedAgents()` answered. The handler passes that answer straight through; `statusAnswer` appends a
 * failed agent list to `problems` and writes an empty list. Nothing here calls the provider for content.
 *
 * Every list goes to the one recorder in `deps`, so an account that changes state writes its one `account.*` event and a
 * status that changes nothing writes none. The call's trace, when it carries one, rides along on the event a change
 * writes.
 */
export async function buildStatus(
  deps: HandlerDeps,
  unguardedAgents: UnguardedAgentsResult,
  trace?: AccountTelemetryTrace,
): Promise<StatusAnswer> {
  const { signals, problem } = await accountSignals(deps.mcp, deps.aliases, deps.names, deps.servers, deps.owners)
  const problems = [...deps.problems(), ...(problem === undefined ? [] : [problem])].map((entry) => safeReason(entry, 200))
  const accounts = accountStatuses(deps.profiles, signals)
  const isConnecting = (account: (typeof accounts)[number]): boolean => account.state === "error" && account.reason === "the server is still connecting"
  // A server that is connecting says nothing about the account, so the recorder keeps the state it last saw.
  deps.accountEvents.record(accounts.filter((account) => !isConnecting(account)), trace)
  const answer = statusAnswer({
    manifest: deps.manifest,
    version: deps.version,
    hostVersion: deps.hostVersion,
    accounts,
    problems,
    unguardedAgents,
  })
  if (accounts.some(isConnecting) && problems.length === 0 && unguardedAgents.ok) {
    return { ...answer, state: "error", nextStep: "Ask again in a few seconds." }
  }
  return answer
}
