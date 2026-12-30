import type { HandlerTable, MethodHandler } from "@we-the-rebel-alliance/plugin-contract/register"
import { actionForMethod, commitHandler, planHandler, type TypedAction } from "../actions.ts"
import { accountsListHandler } from "./accounts-list.ts"
import { accountsAddHandler, accountsRemoveHandler } from "./accounts-manage.ts"
import { eventsHandler } from "./events.ts"
import { probeHandler } from "./probe.ts"
import { planRevokeHandler, revokeHandler } from "./revoke.ts"
import { boardsHandler, filtersHandler, issuesHandler, sprintsHandler, versionsHandler } from "./snapshots.ts"
import { statusHandler } from "./status.ts"
import type { HandlerDeps } from "./deps.ts"

/** The plugin's own methods, all required: the register refuses a declared method with no handler. */
interface JiraHandlers extends HandlerTable {
  readonly status: MethodHandler
  readonly accounts_list: MethodHandler
  readonly accounts_add: MethodHandler
  readonly accounts_remove: MethodHandler
  readonly probe: MethodHandler
  readonly events_list: MethodHandler
  readonly issues_read: MethodHandler
  readonly sprints_read: MethodHandler
  readonly boards_read: MethodHandler
  readonly versions_read: MethodHandler
  readonly filters_read: MethodHandler
  readonly plan_revoke: MethodHandler
  readonly revoke: MethodHandler
}

/** The plan and commit methods one typed action declares, with the same names its manifest rows use. */
function actionHandlers(deps: HandlerDeps, actions: readonly TypedAction[]): Record<string, MethodHandler> {
  const handlers: Record<string, MethodHandler> = {}
  for (const action of actions) {
    handlers[`plan_${action.suffix}`] = planHandler(deps, action)
    handlers[`commit_${action.suffix}`] = commitHandler(deps, action)
  }
  return handlers
}

/** The plugin's one handler table. Pass-through MCP tools have no handler. */
export function createHandlers(deps: HandlerDeps): JiraHandlers {
  const actions = deps.manifest.actions.flatMap((entry) => {
    const action = actionForMethod(entry.preview) ?? actionForMethod(entry.commit)
    return action === undefined ? [] : [action]
  })
  return {
    status: statusHandler(deps),
    accounts_list: accountsListHandler(deps),
    accounts_add: accountsAddHandler(deps),
    accounts_remove: accountsRemoveHandler(deps),
    probe: probeHandler(deps),
    events_list: eventsHandler(deps),
    issues_read: issuesHandler(deps),
    sprints_read: sprintsHandler(deps),
    boards_read: boardsHandler(deps),
    versions_read: versionsHandler(deps),
    filters_read: filtersHandler(deps),
    plan_revoke: planRevokeHandler(),
    revoke: revokeHandler(),
    ...actionHandlers(deps, actions),
  } as JiraHandlers
}
