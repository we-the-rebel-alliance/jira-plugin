import type { HandlerTable, MethodHandler } from "@we-the-rebel-alliance/plugin-contract/register"
import { accountsListHandler } from "./accounts-list.ts"
import { eventsHandler } from "./events.ts"
import { probeHandler } from "./probe.ts"
import { planRevokeHandler, revokeHandler } from "./revoke.ts"
import { statusHandler } from "./status.ts"
import type { HandlerDeps } from "./deps.ts"

/** The plugin's own methods, all required: the register refuses a declared method with no handler. */
interface JiraHandlers extends HandlerTable {
  readonly status: MethodHandler
  readonly accounts_list: MethodHandler
  readonly probe: MethodHandler
  readonly events_list: MethodHandler
  readonly plan_revoke: MethodHandler
  readonly revoke: MethodHandler
}

/** The plugin's one handler table. Pass-through MCP tools have no handler. */
export function createHandlers(deps: HandlerDeps): JiraHandlers {
  return {
    status: statusHandler(deps),
    accounts_list: accountsListHandler(deps),
    probe: probeHandler(deps),
    events_list: eventsHandler(deps),
    plan_revoke: planRevokeHandler(),
    revoke: revokeHandler(deps),
  }
}
