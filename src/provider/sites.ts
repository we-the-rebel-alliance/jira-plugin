// The Jira site a read names, from `getAccessibleAtlassianResources`. Activity reads every site its sign-in reaches; a
// snapshot declares no site read, so it takes the alias's own `site` and refuses rather than guess; a typed action
// resolves one concrete site from its input, the profile or the only site reached.
import { ProviderError } from "./atlassian.ts"
import { record, text } from "../values.ts"

/** The Jira sites the identity read names, and the one call that lists them. */
export const SITES_TOOL = "getAccessibleAtlassianResources"

/** A Jira site's cloud id: letters, digits and hyphens, as Atlassian writes it. */
export const CLOUD_ID = /^[A-Za-z0-9-]{1,64}$/

/** A Jira site's cloud id in canonical UUID format, as required for account profiles. */
export const CLOUD_ID_UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

/** The Jira product ids this Jira-only connector may read; other Atlassian products are refused. */
const JIRA_PRODUCTS = new Set(["jira", "jira-software", "jira-core"])

/** The Jira scopes that show a resource belongs to Jira: actual Jira work and user scopes, and the older agent ones. */
const JIRA_SCOPE = /^(?:(?:read|write):jira-(?:work|user)|(?:read|write|search):jira(?::agent-interface)?)$/

/** A Jira site the sign-in reaches: its cloud id, and its address for links. */
export interface Site {
  readonly cloudId: string
  readonly url?: string
}

/** Whether a resource says it is Jira by product or scope; another product or no evidence is never read. */
function jiraResource(entry: Record<string, unknown>): boolean {
  if (entry.products !== undefined) {
    if (!Array.isArray(entry.products)) return false
    const products = entry.products.map((product) => (text(record(product).id) ?? text(product) ?? "").toLowerCase())
    if (products.some((product) => JIRA_PRODUCTS.has(product))) return true
  }
  if (entry.scopes !== undefined) {
    if (!Array.isArray(entry.scopes)) return false
    if (entry.scopes.some((scope) => typeof scope === "string" && JIRA_SCOPE.test(scope.toLowerCase()))) return true
  }
  return false
}

/** The Jira sites from `getAccessibleAtlassianResources`, by cloud id; another product or an ambiguous site is left out. */
export function sitesOf(answer: unknown): Site[] {
  const root = record(answer)
  const nested = record(root.data)
  const list = Array.isArray(answer)
    ? answer
    : Array.isArray(root.resources)
      ? root.resources
      : Array.isArray(root.sites)
        ? root.sites
        : Array.isArray(root.data)
          ? root.data
          : Array.isArray(nested.resources)
            ? nested.resources
            : Array.isArray(nested.sites)
              ? nested.sites
              : undefined
  if (list === undefined) {
    throw new ProviderError(
      "UNAVAILABLE",
      `Atlassian's ${SITES_TOOL} answered in a shape this plugin does not read`,
      `Call ${SITES_TOOL} directly to see Atlassian's answer, and run /jira.`,
    )
  }
  const sites = new Map<string, Site>()
  for (const item of list) {
    const entry = record(item)
    const cloudId = text(entry.cloudId) ?? text(entry.id)
    if (cloudId === undefined || !CLOUD_ID.test(cloudId)) continue
    if (!jiraResource(entry)) continue
    const url = text(entry.url)?.replace(/\/+$/, "")
    sites.set(cloudId, { cloudId, ...(url === undefined ? {} : { url }) })
  }
  return [...sites.values()].sort((a, b) => (a.cloudId < b.cloudId ? -1 : a.cloudId > b.cloudId ? 1 : 0))
}

/**
 * The one concrete Jira site a typed action resolves at preview or rechecks at commit: the explicitly requested site,
 * then the alias profile's site, then the only Jira site the sign-in reaches.
 */
export function actionSite(alias: string, requested: string | undefined, profile: string | undefined, sites: readonly Site[]): Site {
  const named = requested ?? profile
  if (named !== undefined) {
    const found = sites.find((entry) => entry.cloudId === named)
    if (found !== undefined) return found
    if (requested !== undefined) {
      throw new ProviderError(
        "INPUT_INVALID",
        `The site ${JSON.stringify(named)} is not a Jira site this sign-in reaches`,
        sites.length === 0 ? "Sign in again with a Jira site, then plan the change again." : `Pass site as one of ${sites.map((entry) => entry.cloudId).join(", ")}.`,
      )
    }
    throw new ProviderError(
      "OPTIONS_INVALID",
      `The ${alias} account's site ${JSON.stringify(named)} is not a Jira site this sign-in reaches`,
      `Correct options.accounts.${alias}.site, or remove it to use the only Jira site the sign-in reaches.`,
    )
  }
  const only = sites.length === 1 ? sites[0] : undefined
  if (only !== undefined) return only
  throw new ProviderError(
    sites.length === 0 ? "OPTIONS_INVALID" : "INPUT_INVALID",
    sites.length === 0
      ? `The Atlassian sign-in reaches no Jira site, so the ${alias} account cannot write`
      : `The Atlassian sign-in reaches ${sites.length} Jira sites, so the write needs one named`,
    sites.length === 0
      ? "Sign in again with a Jira site, then run /jira."
      : `Plan the change again with site as one of ${sites.map((entry) => entry.cloudId).join(", ")}.`,
  )
}

/** The sites this call reads: the alias profile's one site, or all of them. A configured site must be reachable. */
export function readSites(answer: unknown, alias: string, site: string | undefined): Site[] {
  const sites = sitesOf(answer)
  if (site === undefined) return sites
  const found = sites.find((entry) => entry.cloudId === site)
  if (found === undefined) {
    throw new ProviderError(
      "OPTIONS_INVALID",
      `The ${alias} account's site ${JSON.stringify(site)} is not a Jira site this sign-in reaches`,
      `Correct options.accounts.${alias}.site, or remove it to read every Jira site.`,
    )
  }
  return [found]
}

/**
 * The one cloud id a snapshot names: the alias's `site`. A read with none is refused, because the sign-in may reach
 * several sites and a guess would read the wrong one.
 */
export function snapshotSite(alias: string, profile: string | undefined): string {
  if (profile === undefined) {
    throw new ProviderError(
      "OPTIONS_INVALID",
      `The ${alias} account names no Jira site, so the snapshot cannot read one`,
      `Set options.accounts.${alias}.site to the cloud id getAccessibleAtlassianResources lists.`,
    )
  }
  if (!CLOUD_ID.test(profile)) {
    throw new ProviderError(
      "OPTIONS_INVALID",
      `The ${alias} account's site ${JSON.stringify(profile)} is not a Jira cloud id`,
      `Correct options.accounts.${alias}.site to the cloud id getAccessibleAtlassianResources lists.`,
    )
  }
  return profile
}
