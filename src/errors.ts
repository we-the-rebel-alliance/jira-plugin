import { errorCodeOf, SourceError } from "@we-the-rebel-alliance/plugin-contract/events"
import { refusal, RegisterError } from "@we-the-rebel-alliance/plugin-contract/register"
import { ProviderError } from "./provider/atlassian.ts"
import { safeReason } from "./redact.ts"

/**
 * A handler's failure as the contract's refusal. The provider's own code passes through (a sign-in, a rate limit, an
 * option). A `SourceError` with `retryAfterSec` is returned directly for in-process callers; note that
 * `plugin-contract` v0.0.0-beta.3 carries `retryAfterSec` over RPC in `events_list` `failed[]` entries, while top-level
 * RPC refusals convey the wait in `next`. Anything else is `UNAVAILABLE` with one redacted line.
 */
export function refusalFor(error: unknown, method: string, next: string): RegisterError | SourceError {
  if (error instanceof RegisterError) return error
  if (error instanceof ProviderError) {
    if (error.retryAfterSec !== undefined) return error
    return new RegisterError(refusal(error.code, error.what, error.next))
  }
  if (error instanceof SourceError) {
    const code = errorCodeOf(error.code) ?? "UNAVAILABLE"
    if (error.retryAfterSec !== undefined) {
      return code === error.code
        ? error
        : new SourceError({ code, what: error.what, next: error.next, retryAfterSec: error.retryAfterSec, ...(error.gap === undefined ? {} : { gap: error.gap }) })
    }
    return new RegisterError(refusal(code, error.what, error.next))
  }
  return new RegisterError(refusal("UNAVAILABLE", `${method} failed: ${safeReason(error)}`, next))
}
