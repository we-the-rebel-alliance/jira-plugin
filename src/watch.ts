import type { Plugin } from "@opencode/plugin"
import { signalOf } from "./accounts.ts"

/** The state the `account` bus event carries: the contract's three account states. */
type AccountState = "ready" | "needs_sign_in" | "error"

/** How setup emits an account nudge: `registration.bus.emit`, so a lost nudge never throws into the watcher. */
type AccountEmit = (event: "account", data: { readonly account: string; readonly state: AccountState }) => Promise<unknown>

interface WatchOptions {
  readonly names?: ReadonlyMap<string, string>
  /** Live getter for alias-to-server names so dynamically added accounts are watched without restarting. */
  readonly getNames?: () => ReadonlyMap<string, string>
  /** Optional owner cache whose entry is cleared when an alias requires sign-in or is removed. */
  readonly owners?: { delete(alias: string): void }
  /** Optional callback invoked when an alias transitions to a new state (after `owners` cleanup and `emit`). */
  readonly onChange?: (alias: string, state: AccountState) => Promise<void> | void
}

/** How long to wait before subscribing again when the stream ends. */
const RESUBSCRIBE_MS = 1_000

const defaultPause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(done, ms)
    function done() {
      clearTimeout(timer)
      signal.removeEventListener("abort", done)
      resolve()
    }
    signal.addEventListener("abort", done, { once: true })
  })

/**
 * Emits `account` when an alias's MCP server changes state: the server's name is the alias's (contract §3), so the
 * event is the person's sign-in nudge. It never emits `changed`: the typed action commits emit their own `changed`
 * nudges, while a direct call to an action-backed vendor tool asks every time. A repeated state is not emitted again. Returns a cleanup
 * that stops the subscription.
 */
export function watchAccountStatus(ctx: Pick<Plugin.Context, "event" | "mcp">, emit: AccountEmit, options: WatchOptions) {
  const aliasFor = (server: string): string | undefined => {
    const names = options.getNames?.() ?? options.names
    if (names === undefined) return undefined
    for (const [alias, name] of names) {
      if (name === server) return alias
    }
    return undefined
  }
  const last = new Map<string, AccountState>()
  const stopped = new AbortController()

  const run = (async () => {
    while (!stopped.signal.aborted) {
      try {
        for await (const event of ctx.event.subscribe({ types: ["mcp.status.changed"], signal: stopped.signal })) {
          if (stopped.signal.aborted) break
          if (event.type !== "mcp.status.changed") continue
          const alias = aliasFor(event.data.server)
          if (alias === undefined) continue
          let list: Awaited<ReturnType<typeof ctx.mcp.list>>
          try {
            list = await ctx.mcp.list()
          } catch {
            // A list that cannot be read says nothing about the account: no nudge, and never a false sign-out.
            continue
          }
          const entry = list.data.find((server) => server.name === event.data.server)
          if (entry === undefined) continue
          if (entry.status.status === "pending") continue
          const state = signalOf(entry.status).state
          if (last.get(alias) === state) continue
          last.set(alias, state)
          if (state === "needs_sign_in") options.owners?.delete(alias)
          await emit("account", { account: alias, state }).catch(() => undefined)
          await options.onChange?.(alias, state)
        }
      } catch {
        // The stream failed; subscribe again.
      }
      if (!stopped.signal.aborted) await defaultPause(RESUBSCRIBE_MS, stopped.signal)
    }
  })()

  return {
    forget: (alias: string) => {
      last.delete(alias)
      options.owners?.delete(alias)
    },
    stop: async () => {
      stopped.abort()
      await run
    },
  }
}
