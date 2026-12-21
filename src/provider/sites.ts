// The Jira site a read names, from `getAccessibleAtlassianResources`. Activity reads every site its sign-in reaches; a
// snapshot declares no site read, so it takes the alias's own `site` and refuses rather than guess.
import { ProviderError } from "./atlassian.ts"
import { record, text, unwrap } from "../values.ts"

/** The Jira sites the identity read names, and the one call that lists them. */
export const SITES_TOOL = "getAccessibleAtlassianResources"

/** A Jira site's cloud id: letters, digits and hyphens, as Atlassian writes it. */
export const CLOUD_ID = /^[A-Za-z0-9-]{1,64}$/

/** A Jira site the sign-in reaches: its cloud id, and its address for links. */
export interface Site {
  readonly cloudId: string
  readonly url?: string
}

/** The Jira sites from `getAccessibleAtlassianResources`, by cloud id; a site with no Jira product is left out. */
export function sitesOf(answer: unknown): Site[] {
  const data = unwrap(answer)
  const list = Array.isArray(answer) ? answer : Array.isArray(data.resources) ? data.resources : Array.isArray(data.sites) ? data.sites : undefined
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
    const products = Array.isArray(entry.products) ? entry.products.map((product) => (text(record(product).id) ?? text(product) ?? "").toLowerCase()) : undefined
    const scopes = Array.isArray(entry.scopes) ? entry.scopes.map((scope) => String(scope).toLowerCase()) : undefined
    if (products !== undefined && !products.some((product) => product.includes("jira"))) continue
    if (products === undefined && scopes !== undefined && !scopes.some((scope) => scope.includes("jira"))) continue
    const url = text(entry.url)?.replace(/\/+$/, "")
    sites.set(cloudId, { cloudId, ...(url === undefined ? {} : { url }) })
  }
  return [...sites.values()].sort((a, b) => (a.cloudId < b.cloudId ? -1 : a.cloudId > b.cloudId ? 1 : 0))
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
