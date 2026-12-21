// Small readers over a vendor answer: an object, a record within it, a trimmed string, and the `{ data }` wrapper some
// hosts add. Every provider module reads JSON it did not write, so the checks live here once.

/** A JSON object, as a vendor answer carries one. */
export type Data = Record<string, unknown>

export const isRecord = (value: unknown): value is Data => typeof value === "object" && value !== null && !Array.isArray(value)

/** The value as a record, or an empty one: a field that is absent and one that is not an object read the same. */
export const record = (value: unknown): Data => (isRecord(value) ? value : {})

/** A text with space around it removed, or undefined for a value that is not a non-empty string. */
export const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() !== "" ? value.trim() : undefined)

/** Atlassian's answers come as `{ data: … }` through some hosts, and bare through others. */
export const unwrap = (answer: unknown): Data => {
  const data = record(answer)
  return isRecord(data.data) ? (data.data as Data) : data
}
