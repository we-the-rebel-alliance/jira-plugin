// Independent effect and state-transition checks for the programmatic synthetic provider fixture tests.
// The helpers mirror the contract's own before/after transition semantics without reading the expected table.
import type { SyntheticEffectInput, SyntheticExpectedEffect } from "@we-the-rebel-alliance/plugin-contract/conformance"

type Json = unknown

const canonicalJson = (value: Json): string => {
  if (value === null) return "null"
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`
  if (typeof value === "object") {
    const record = value as Record<string, Json>
    return `{${Object.keys(record)
      .sort()
      .filter((key) => record[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`
  }
  return JSON.stringify(value)
}

export const sameJson = (left: Json, right: Json): boolean => canonicalJson(left) === canonicalJson(right)

export function atPath(root: Json, path: readonly string[]): { readonly present: boolean; readonly value: Json } {
  let current: Json = root
  for (const key of path) {
    if (typeof current !== "object" || current === null || Array.isArray(current) || !Object.hasOwn(current, key)) {
      return { present: false, value: undefined }
    }
    current = (current as Record<string, Json>)[key]
  }
  return { present: true, value: current }
}

function withoutPath(value: Json, path: readonly string[]): Json {
  if (path.length === 0) return null
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value
  const record = value as Record<string, Json>
  const [head, ...rest] = path
  if (head === undefined || !Object.hasOwn(record, head)) return value
  const copy: Record<string, Json> = { ...record }
  if (rest.length === 0) delete copy[head]
  else copy[head] = withoutPath(record[head], rest)
  return copy
}

function locate(
  container: Json,
  identity: Readonly<Record<string, Json>>,
): { readonly matches: Json[]; readonly indices: number[]; readonly remainder: Json } {
  const matchesIdentity = (item: Json) =>
    typeof item === "object" && item !== null && !Array.isArray(item) && Object.entries(identity).every(([key, value]) => sameJson((item as Record<string, Json>)[key], value))
  if (Array.isArray(container)) {
    const matches: Json[] = []
    const indices: number[] = []
    const remainder: Json[] = []
    for (const [index, item] of container.entries()) {
      if (matchesIdentity(item)) {
        matches.push(item)
        indices.push(index)
      } else remainder.push(item)
    }
    return { matches, indices, remainder }
  }
  if (typeof container === "object" && container !== null) {
    const record = container as Record<string, Json>
    const matches = Object.values(record).filter(matchesIdentity)
    const remainder = Object.fromEntries(Object.entries(record).filter(([, item]) => !matchesIdentity(item)))
    return { matches, indices: [], remainder }
  }
  return { matches: [], indices: [], remainder: container }
}

export function stateProblems(before: Json, after: Json, expected: SyntheticExpectedEffect | undefined): string[] {
  if (expected === undefined) return ["no expected effect was declared"]
  const problems: string[] = []
  if (sameJson(before, after)) problems.push("state was unchanged")
  const transition = expected.state
  if (!sameJson(withoutPath(before, transition.path), withoutPath(after, transition.path))) {
    problems.push(`state changed outside ${JSON.stringify(transition.path)}`)
  }
  const beforeAt = atPath(before, transition.path)
  const afterAt = atPath(after, transition.path)
  if (!beforeAt.present || !afterAt.present) {
    problems.push(`state path ${JSON.stringify(transition.path)} is missing`)
    return problems
  }
  if (transition.identity === undefined) {
    if ("before" in transition && !sameJson(beforeAt.value, transition.before)) problems.push("before state differs")
    if ("after" in transition && !sameJson(afterAt.value, transition.after)) problems.push("after state differs")
    return problems
  }
  const beforeSide = locate(beforeAt.value, transition.identity)
  const afterSide = locate(afterAt.value, transition.identity)
  if (!sameJson(beforeSide.remainder, afterSide.remainder)) problems.push("unrelated entries changed")
  if ("before" in transition) {
    if (beforeSide.matches.length !== 1 || !sameJson(beforeSide.matches[0], transition.before)) problems.push("before entity differs")
  } else if (beforeSide.matches.length !== 0) problems.push("before entity was present")
  if ("after" in transition) {
    if (afterSide.matches.length !== 1 || !sameJson(afterSide.matches[0], transition.after)) problems.push("after entity differs")
    if ("before" in transition) {
      if (beforeSide.indices.length === 1 && afterSide.indices.length === 1 && beforeSide.indices[0] !== afterSide.indices[0]) {
        problems.push("target entity changed position")
      }
    } else if (Array.isArray(afterAt.value) && afterSide.indices[0] !== afterAt.value.length - 1) {
      problems.push("created target entity is not at the end of the ordered collection")
    }
  } else if (afterSide.matches.length !== 0) problems.push("after entity was present")
  return problems
}

export function effectProblems(
  effects: readonly SyntheticEffectInput[],
  before: Json,
  after: Json,
  expected: SyntheticExpectedEffect | undefined,
): string[] {
  if (expected === undefined) return ["no expected effect was declared"]
  if (effects.length !== 1) return [`recorded ${effects.length} provider effects, not exactly one`]
  const [actual] = effects
  if (actual === undefined) return ["no provider effect was recorded"]
  const problems: string[] = []
  if (actual.operation !== expected.operation) problems.push(`operation ${actual.operation} != ${expected.operation}`)
  if (actual.account !== expected.account) problems.push(`account ${String(actual.account)} != ${expected.account}`)
  if (actual.target !== expected.target) problems.push(`target ${actual.target} != ${expected.target}`)
  const expectedDetail = {
    tool: expected.operation.startsWith("jira.") ? expected.operation.slice("jira.".length) : expected.operation,
    collection: expected.state.path[expected.state.path.length - 1],
  }
  if (!sameJson(actual.detail, expectedDetail)) problems.push(`detail ${JSON.stringify(actual.detail)} != ${JSON.stringify(expectedDetail)}`)
  problems.push(...stateProblems(before, after, expected))
  return problems
}
