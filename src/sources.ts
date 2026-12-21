// The three names this plugin's own reads take: the activity feed's `jira`, and the snapshots' `issues` and `sprints`.
// The name is what a source's `input.source` holds, what a cursor binds, and what `probe` echoes.

/** The activity source's name, as `events_list` takes it and as a cursor binds it. */
export const ACTIVITY_SOURCE = "jira"
/** The issues snapshot's name. */
export const ISSUES_SOURCE = "issues"
/** The sprints snapshot's name. */
export const SPRINTS_SOURCE = "sprints"
/** Every name a read of this plugin may name, so `probe` refuses only another plugin's source. */
export const SOURCE_NAMES: readonly string[] = [ACTIVITY_SOURCE, ISSUES_SOURCE, SPRINTS_SOURCE]
