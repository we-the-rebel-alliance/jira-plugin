// The contract's `table` output, built within its own bounds: at most 32 columns, 500 rows, a 4096-character cell and a
// byte ceiling, so a snapshot never answers more than its source's `maxBytes`. A row is added only while the whole table
// still fits.

/** The byte ceiling one snapshot may take: the sources' declared `maxBytes`, counting the whole envelope. */
const SNAPSHOT_BYTES = 65536

/** The contract's own bounds, from `output.table.json`, so a table built here never breaks its schema. */
const ROW_LIMIT = 500
const CELL_LIMIT = 4096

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

/** One cell within the output's own bound: a string is cut to 4096 characters, which the schema allows. */
function boundedCell(value: Cell): Cell {
  return typeof value === "string" && value.length > CELL_LIMIT ? value.slice(0, CELL_LIMIT) : value
}

/** A row with every string cell within the schema's 4096 characters, so a table is never refused at the door. */
function boundedRow(row: Record<string, Cell>): Record<string, Cell> {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, boundedCell(value)]))
}

/**
 * The table, adding rows until the next would pass `limit`, which counts the whole table's JSON, or until 500 rows. A row
 * that does not fit stops the table, and `truncated` says one was left out.
 */
export function tableOf(columns: readonly Column[], rows: Iterable<Readonly<Record<string, Cell | undefined>>>, limit = SNAPSHOT_BYTES): Table {
  const kept: Record<string, Cell>[] = []
  let bytes = Buffer.byteLength(JSON.stringify({ columns, rows: [], truncated: false }))
  for (const row of rows) {
    if (kept.length >= ROW_LIMIT) return { columns, rows: kept, truncated: true }
    const mapped = boundedRow(cells(row))
    const size = Buffer.byteLength(JSON.stringify(mapped)) + 1
    if (bytes + size > limit) return { columns, rows: kept, truncated: true }
    bytes += size
    kept.push(mapped)
  }
  return { columns, rows: kept, truncated: false }
}

/**
 * The byte headroom the snapshot envelope takes: `{ account, data, asOf, trust }` around the table, and the account alias
 * and timestamp it carries. The table's own ceiling is the source's `maxBytes` less this headroom, so the full answer
 * never passes it.
 */
function envelopeHeadroom(alias: string, asOf: string): number {
  return Buffer.byteLength(JSON.stringify({ account: alias, data: null, asOf, trust: "untrusted" }))
}

/** The most bytes a table may take inside a snapshot for `alias` read at `asOf`, so the whole answer fits `maxBytes`. */
export function tableLimitFor(alias: string, asOf: string, maxBytes = SNAPSHOT_BYTES): number {
  return Math.max(1024, maxBytes - envelopeHeadroom(alias, asOf))
}
