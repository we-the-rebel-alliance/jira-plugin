// The contract's `table` output, built within its own bounds: at most 32 columns, 500 rows and a byte ceiling, so a
// snapshot never answers more than its source's `maxBytes`. A row is added only while the whole table still fits.

/** The byte ceiling one snapshot may take: the sources' declared `maxBytes`. */
const SNAPSHOT_BYTES = 65536

/** One column: its row key, and the label a person reads. */
export interface Column {
  readonly key: string
  readonly label: string
}

/** A cell the `table` output accepts. */
type Cell = string | number | boolean | null

/** What the table holds: its columns, its rows, and whether a row was left out. */
export interface Table {
  readonly columns: readonly Column[]
  readonly rows: Readonly<Record<string, Cell>>[]
  readonly truncated: boolean
}

/** A row as a cell map, with a cell that is undefined read as null: the output has no room for a missing key. */
function cells(row: Readonly<Record<string, Cell | undefined>>): Record<string, Cell> {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value === undefined ? null : value]))
}

/**
 * The table, adding rows one at a time until the next would pass `limit`, which counts the whole table's JSON. A row
 * that does not fit stops the table, and `truncated` says one was left out.
 */
export function tableOf(columns: readonly Column[], rows: Iterable<Readonly<Record<string, Cell | undefined>>>, limit = SNAPSHOT_BYTES): Table {
  const kept: Record<string, Cell>[] = []
  let bytes = Buffer.byteLength(JSON.stringify({ columns, rows: [], truncated: false }))
  for (const row of rows) {
    const mapped = cells(row)
    const size = Buffer.byteLength(JSON.stringify(mapped)) + 1
    if (bytes + size > limit) return { columns, rows: kept, truncated: true }
    bytes += size
    kept.push(mapped)
  }
  return { columns, rows: kept, truncated: false }
}
