/**
 * Per-call classification for Jira pass-through tools that reach other people or carry external content.
 *
 * `uploadAttachmentToJiraIssue` uploads external file content to an issue, and `createJiraIssueRemoteIssueLink` adds
 * an external link visible to everyone who can read the issue. Both ask every time, even when a saved rule allows
 * the plugin.
 */
type MethodClass = "read" | "write" | "send" | "share" | "delete" | "admin" | "export"

const FORCED_WRITE_TOOLS: ReadonlySet<string> = new Set([
  "uploadAttachmentToJiraIssue",
  "createJiraIssueRemoteIssueLink",
])

/** Classify one forced raw tool so a rule alone never runs it silently. */
export function classifyMcpCall(toolName: string): { readonly class: MethodClass; readonly forced: true } | undefined {
  return FORCED_WRITE_TOOLS.has(toolName) ? { class: "write", forced: true } : undefined
}
