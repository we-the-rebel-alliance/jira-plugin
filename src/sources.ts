// The names this plugin's own reads take: the activity feed's `jira`, and the snapshots' `issues`, `sprints`,
// `boards`, `versions` and `filters`. The name is what a source's `input.source` holds, what a cursor binds, and what
// `probe` echoes.

/** The activity source's name, as `events_list` takes it and as a cursor binds it. */
export const ACTIVITY_SOURCE = "jira"
/** The issues snapshot's name. */
export const ISSUES_SOURCE = "issues"
/** The sprints snapshot's name. */
export const SPRINTS_SOURCE = "sprints"
/** The boards snapshot's name. */
export const BOARDS_SOURCE = "boards"
/** The project versions snapshot's name. */
export const VERSIONS_SOURCE = "versions"
/** The saved filters snapshot's name. */
export const FILTERS_SOURCE = "filters"
/** Every name a read of this plugin may name, so `probe` refuses only another plugin's source. */
export const SOURCE_NAMES: readonly string[] = [ACTIVITY_SOURCE, ISSUES_SOURCE, SPRINTS_SOURCE, BOARDS_SOURCE, VERSIONS_SOURCE, FILTERS_SOURCE]
