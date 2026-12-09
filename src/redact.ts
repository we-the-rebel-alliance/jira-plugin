import { redactReason } from "@we-the-rebel-alliance/plugin-contract/accounts"

/** One line: control characters become spaces and runs of whitespace one space. */
export function oneLine(text: string): string {
  let out = ""
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    out += code < 32 || code === 127 ? " " : char
  }
  return out.replace(/\s+/g, " ").trim()
}

/**
 * One line, redacted, for a refusal or a status reason: never a credential, never a second line. The contract's
 * `redactReason` is the one redactor, and it cuts a reason to the contract's own limit (160 characters).
 */
export function safeReason(value: unknown): string {
  return redactReason(value instanceof Error ? value.message : String(value))
}

/** What an MCP transport error says, made safe to show: its first line, redacted and cut. */
export function upstreamText(message: string): string {
  return redactReason(message.split(/\r?\n/, 1)[0] ?? "")
}
