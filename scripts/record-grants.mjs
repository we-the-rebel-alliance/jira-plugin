// Writes the grants section of `fixtures/conformance.json`: one valid grant and the four refusals #40 names, signed for
// one recorded action of this plugin.
//
//   node scripts/record-grants.mjs
//
// The key is this script's own and is never written anywhere: the fixture carries the public key and the signed cases
// only. A grant binds one action, account, plugin and the manifest's canonical hash, and its input's digest, so the
// verifier's five outcomes settle on the fixture's own values. Run this once after adding an action with a non-local
// effect, then commit the fixture it writes.
import { readFileSync, writeFileSync } from "node:fs"
import { generateKeyPairSync } from "node:crypto"
import { signGrant } from "@we-the-rebel-alliance/plugin-contract/grant"
import { manifest } from "../src/manifest.ts"

/** The plugin's package name, as the grant's audience names it. */
const packageName = "@we-the-rebel-alliance/jira-plugin"

/** The action the recording binds: the first non-local one the manifest declares. */
const action = manifest.actions.find((entry) => !entry.effects.includes("local"))
if (action === undefined) throw new Error("the manifest declares no action with a non-local effect")

/** The input the grant binds, and the same action's preview input: one comment, as a person would confirm it. */
const input = { issue: "OPS-42", body: "The migration is ready for review." }
const other = { issue: "OPS-42", body: "Another comment, which this grant does not cover." }

const { privateKey, publicKey } = generateKeyPairSync("ed25519")
const publicPem = publicKey.export({ type: "spki", format: "pem" })
const audience = packageName
const consumer = "consumer:jira"
const manifestHash = `sha256:${"a".repeat(64)}`
const now = 1800000000
const kid = "host_2026_12"
const base = { key: privateKey, kid, audience, consumer, capability: action.commit, account: "work", act: action.id, manifest: manifestHash, cfm: true }
const request = {
  act: action.id,
  actions: { [action.id]: "required" },
  audience,
  consumer,
  capability: action.commit,
  account: "work",
  scope: {},
  manifest: manifestHash,
  now,
}

const valid = signGrant({ ...base, input, iat: now - 5, exp: now + 55, jti: "jira_comment_valid_1" })
const grants = {
  publicKey: publicPem,
  cases: [
    { name: "valid", token: valid, input, request, store: { used: [] }, expect: { ok: true } },
    {
      name: "wrong audience",
      token: signGrant({ ...base, audience: "@we-the-rebel-alliance/other-plugin", input, iat: now - 5, exp: now + 55, jti: "jira_comment_wrong_aud_1" }),
      input,
      request,
      store: { used: [] },
      expect: { ok: false, code: "GRANT_AUDIENCE_MISMATCH" },
    },
    { name: "replayed", token: valid, input, request, store: { used: ["jira_comment_valid_1"] }, expect: { ok: false, code: "GRANT_REPLAYED" } },
    {
      name: "expired",
      token: signGrant({ ...base, input, iat: 1799999000, exp: 1799999060, jti: "jira_comment_expired_1" }),
      input,
      request,
      store: { used: [] },
      expect: { ok: false, code: "GRANT_EXPIRED" },
    },
    {
      name: "digest mismatch",
      token: signGrant({ ...base, input: other, iat: now - 5, exp: now + 55, jti: "jira_comment_digest_1" }),
      input,
      request,
      store: { used: [] },
      expect: { ok: false, code: "GRANT_DIGEST_MISMATCH" },
    },
  ],
}

const path = new URL("../fixtures/conformance.json", import.meta.url)
const fixture = JSON.parse(readFileSync(path, "utf8"))
writeFileSync(path, `${JSON.stringify({ ...fixture, grants }, null, 2)}\n`)
console.log(`recorded grants for ${action.id} and ${action.commit}`)
