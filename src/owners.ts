import { randomUUID } from "node:crypto"
import { closeSync, constants, fchmodSync, fstatSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, isAbsolute, join, resolve } from "node:path"
import { isAlias } from "@we-the-rebel-alliance/plugin-contract/accounts"
import type { EventsOwner } from "@we-the-rebel-alliance/plugin-contract/events"
import { isRecord } from "./values.ts"

interface OwnerCacheOptions {
  /** Directory holding one JSON file per alias. Defaults to `$XDG_STATE_HOME/jira/owners`. */
  readonly dir?: string
  /** Set to `false` for an in-memory cache that never reads or writes disk. */
  readonly persist?: boolean
}

function defaultOwnersDir(): string {
  const xdg = process.env.XDG_STATE_HOME?.trim()
  const base = xdg !== undefined && xdg !== "" && isAbsolute(xdg) ? xdg : join(homedir(), ".local", "state")
  return join(base, "jira", "owners")
}

function fileForAlias(dir: string, alias: string): string | undefined {
  if (!isAlias(alias)) return undefined
  const root = resolve(dir)
  const target = resolve(root, `${alias}.json`)
  return dirname(target) === root ? target : undefined
}

function normalizeOwner(value: unknown): EventsOwner | undefined {
  if (!isRecord(value)) return undefined
  const id = value.id
  const label = value.label
  if (typeof id !== "string" || id === "" || typeof label !== "string" || label === "") return undefined
  let orgs: { id: string; label: string }[] | undefined
  if (value.orgs !== undefined) {
    if (!Array.isArray(value.orgs)) return undefined
    orgs = []
    for (const entry of value.orgs) {
      if (!isRecord(entry) || typeof entry.id !== "string" || entry.id === "" || typeof entry.label !== "string" || entry.label === "") {
        return undefined
      }
      orgs.push({ id: entry.id, label: entry.label })
    }
  }
  return {
    id,
    label,
    ...(value.verified === false ? { verified: false as const } : {}),
    ...(orgs === undefined ? {} : { orgs }),
  }
}

function readOwnerFile(file: string): EventsOwner | undefined {
  let fd: number | undefined
  try {
    fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    if (!fstatSync(fd).isFile()) return undefined
    return normalizeOwner(JSON.parse(readFileSync(fd, "utf8")) as unknown)
  } catch {
    return undefined
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd)
      } catch {
        // Ignore close failure after reading.
      }
    }
  }
}

function writeOwnerFile(file: string, owner: EventsOwner): void {
  const clean = normalizeOwner(owner)
  if (clean === undefined) return
  const dir = dirname(file)
  const tmp = `${file}.tmp.${process.pid}.${randomUUID()}`
  let fd: number | undefined
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    fd = openSync(tmp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0), 0o600)
    try {
      fchmodSync(fd, 0o600)
    } catch {
      // Ignore on filesystems that do not support fchmod.
    }
    const bytes = Buffer.from(JSON.stringify(clean), "utf8")
    let offset = 0
    while (offset < bytes.length) offset += writeSync(fd, bytes, offset, bytes.length - offset)
    fsyncSync(fd)
    closeSync(fd)
    fd = undefined
    renameSync(tmp, file)
  } catch {
    if (fd !== undefined) {
      try {
        closeSync(fd)
      } catch {
        // Ignore close failure after a write error.
      }
    }
    try {
      rmSync(tmp, { force: true })
    } catch {
      // Ignore temp cleanup failure.
    }
  }
}

/**
 * What each alias's last probe, listing or account read learned about the signed-in owner, for status. Persisted per
 * alias under `$XDG_STATE_HOME/jira/owners/` (mode `0600`, atomic temp and rename, no secrets) so status reports the
 * learned owner immediately after a restart without calling Atlassian. Every page always reads `atlassianUserInfo`
 * itself, so a stale entry can label status but never an event.
 */
export class OwnerCache {
  private readonly owners = new Map<string, EventsOwner>()
  private readonly dir: string | undefined

  constructor(options: OwnerCacheOptions = {}) {
    this.dir = options.persist === false ? undefined : options.dir ?? defaultOwnersDir()
  }

  get(alias: string): EventsOwner | undefined {
    const cached = this.owners.get(alias)
    if (cached !== undefined) return cached
    if (this.dir === undefined) return undefined
    const file = fileForAlias(this.dir, alias)
    if (file === undefined) return undefined
    const loaded = readOwnerFile(file)
    if (loaded !== undefined) this.owners.set(alias, loaded)
    return loaded
  }

  set(alias: string, owner: EventsOwner): void {
    const clean = normalizeOwner(owner)
    if (clean === undefined) return
    this.owners.set(alias, clean)
    if (this.dir === undefined) return
    const file = fileForAlias(this.dir, alias)
    if (file !== undefined) writeOwnerFile(file, clean)
  }

  delete(alias: string): void {
    this.owners.delete(alias)
    if (this.dir === undefined) return
    const file = fileForAlias(this.dir, alias)
    if (file === undefined) return
    try {
      rmSync(file, { force: true })
    } catch {
      // Ignore missing or unwritable state directory.
    }
  }
}
