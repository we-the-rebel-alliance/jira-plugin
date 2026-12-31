/** Check the package as a host sees it, without executing the plugin or contacting a provider. */
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { indexPresentation } from "@we-the-rebel-alliance/plugin-contract/kit"
import { connectionCard, connectionPage, connectionView } from "@we-the-rebel-alliance/plugin-contract/presentation"

const out = mkdtempSync(join(realpathSync(tmpdir()), "plugin-presentation-"))
try {
  const packed = execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", out], { encoding: "utf8" })
  const [{ filename }] = JSON.parse(packed)
  execFileSync("tar", ["-xzf", join(out, filename), "-C", out])
  const dir = join(out, "package")
  const { name, presentation, artwork } = indexPresentation(dir)
  const resolve = createRequire(join(dir, "package.json")).resolve
  for (const file of ["package.json", "presentation.v1.json"]) {
    assert.equal(resolve(name + "/" + file), join(dir, file))
  }
  for (const file of ["icon.svg", "icon-128.png", "icon-256.png"]) {
    const path = resolve(name + "/" + file)
    assert.equal(path, join(dir, "assets", file))
    assert.ok(artwork.some(icon => join(dir, icon.src) === path))
  }
  const bytes = readFileSync(resolve(name + "/icon-128.png"))
  const providerIcon = "data:image/png;base64," + bytes.toString("base64")
  const stage = presentation.connection ? "review" : "ready"
  const input = { presentation, providerIcon, stage }
  const plain = connectionPage(input)
  const branded = connectionPage({ ...input, brand: { name: "Sample host", accent: "#3454bc" } })
  assert.ok(plain.includes(providerIcon) && branded.includes(providerIcon))
  assert.ok(!plain.includes("Sample host") && branded.includes("Sample host"))
  assert.equal(connectionView(input).stage, stage)
  if (presentation.connection) {
    assert.equal(connectionView({ ...input, stage: "connected" }).stage, "verifying")

    const scopes = Object.keys(presentation.connection.scopeDescriptions)
    const account = "Ana Silva"
    const target = {
      host: "alpha-work.atlassian.net",
      subject: "acc-work-ana",
      workspace: "11111111-1111-4111-8111-111111111201",
      provider: "jira",
      alias: "work",
      attempt: "example-attempt-1",
    }
    const variants = [
      { label: "neutral", brand: undefined },
      { label: "branded", brand: { name: "Sample host", accent: "#3454bc" } },
    ]
    const ready = { target, state: "ready", grantedScopes: scopes }

    for (const { label, brand } of variants) {
      const base = { presentation, providerIcon, target, account, ...(brand === undefined ? {} : { brand }) }

      // The connected screen shows the intended account and access for the matching target.
      const connectedInput = { ...base, stage: "connected", observation: ready }
      const connected = connectionView(connectedInput)
      assert.equal(connected.stage, "connected", label)
      assert.equal(connected.accountLabel, presentation.connection.accountLabel, label)
      assert.equal(connected.account, account, label)
      assert.equal(connected.access.length, scopes.length, label)
      const connectedPage = connectionPage(connectedInput)
      const connectedCard = connectionCard(connectedInput, "Continue")
      for (const surface of [connectedPage, connectedCard]) {
        assert.ok(surface.includes(presentation.connection.accountLabel), label)
        assert.ok(surface.includes(account), label)
        assert.equal(surface.includes("Sample host"), brand !== undefined, label)
        assert.ok(surface.includes('data-stage="connected"'), label)
      }
      assert.ok(connectedPage.includes("Continue") === false, label)
      assert.ok(connectedCard.includes("Continue"), label)

      // A wrong account with the same display name fails closed on both browser surfaces.
      const wrongAccountInput = { ...base, stage: "connected", observation: { ...ready, target: { ...target, subject: "acc-other-ana" } } }
      const wrongAccount = connectionView(wrongAccountInput)
      assert.equal(wrongAccount.stage, "failed", label)
      assert.equal(wrongAccount.account, undefined, label)
      assert.deepEqual(wrongAccount.access, [], label)
      const wrongAccountPage = connectionPage(wrongAccountInput)
      const wrongAccountCard = connectionCard(wrongAccountInput, "Try again")
      for (const surface of [wrongAccountPage, wrongAccountCard]) {
        assert.ok(surface.includes('data-stage="failed"'), label)
        assert.ok(surface.includes("Connection failed"), label)
        assert.ok(surface.includes("review the account and try again"), label)
        assert.ok(!surface.includes(account), label)
        assert.ok(!surface.includes("Continue"), label)
        assert.ok(!surface.includes("Try again"), label)
        assert.equal(surface.includes("Sample host"), brand !== undefined, label)
      }

      // The same account name and subject on another site's workspace or host fails closed as well.
      for (const observationTarget of [
        { ...target, workspace: "11111111-1111-4111-8111-111111111202" },
        { ...target, host: "beta-work.atlassian.net" },
      ]) {
        const otherSiteInput = { ...base, stage: "connected", observation: { ...ready, target: observationTarget } }
        const otherSite = connectionView(otherSiteInput)
        assert.equal(otherSite.stage, "failed", label)
        assert.equal(otherSite.account, undefined, label)
        assert.deepEqual(otherSite.access, [], label)
        for (const surface of [connectionPage(otherSiteInput), connectionCard(otherSiteInput, "Try again")]) {
          assert.ok(surface.includes('data-stage="failed"'), label)
          assert.ok(surface.includes("review the account and try again"), label)
          assert.ok(!surface.includes(account), label)
          assert.ok(!surface.includes("Try again"), label)
          assert.equal(surface.includes("Sample host"), brand !== undefined, label)
        }
      }

      // An expired request keeps the intended account visible and asks for a fresh start on both surfaces.
      const expiredInput = { ...base, stage: "expired" }
      const expired = connectionView(expiredInput)
      assert.equal(expired.stage, "expired", label)
      assert.equal(expired.title, "This request expired", label)
      assert.equal(expired.account, account, label)
      assert.deepEqual(expired.access, [], label)
      const expiredPage = connectionPage(expiredInput)
      const expiredCard = connectionCard(expiredInput, "Try again")
      for (const surface of [expiredPage, expiredCard]) {
        assert.ok(surface.includes('data-stage="expired"'), label)
        assert.ok(surface.includes("This request expired"), label)
        assert.ok(surface.includes("start a new request"), label)
        assert.ok(surface.includes(account), label)
        assert.equal(surface.includes("Sample host"), brand !== undefined, label)
      }
      assert.ok(!expiredPage.includes("Try again"), label)
      assert.ok(expiredCard.includes("Try again"), label)
    }
  } else {
    assert.throws(() => connectionView({ ...input, stage: "review" }))
  }
} finally {
  rmSync(out, { recursive: true, force: true })
}
