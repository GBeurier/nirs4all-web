// Lightweight delimited-text parsing with delimiter/decimal detection. This is
// the CSV fast-path; arbitrary vendor formats go through the nirs4all-formats +
// nirs4all-io WASM hooks (see src/data/wasm-io.ts, wired separately).

export interface ParsedCsv {
  header: string[]
  /** numeric cells (NaN where non-numeric) */
  rows: number[][]
  /** raw string cells (for id/label columns) */
  raw: string[][]
  delimiter: string
  hasHeader: boolean
}

const CANDIDATES = [';', ',', '\t', /\s+/] as const

// Cells that mean "no value", matched case-insensitively. This is the NA set of
// nirs4all-io's CSV loader (pandas defaults), plus the "-" and "?" placeholders.
const MISSING_TOKENS = new Set([
  '', 'na', 'n/a', 'nan', 'null', 'none', '-', '?', '#n/a', '#n/a n/a', '#na', '<na>',
  '-nan', '1.#ind', '-1.#ind', '1.#qnan', '-1.#qnan',
])

/** True when a raw cell is a missing-value token (empty, NA, N/A, NaN, null, None, -, ?, #N/A, ...). */
export function isMissingToken(cell: string): boolean {
  return MISSING_TOKENS.has(cell.trim().toLowerCase())
}

export function detectDelimiter(text: string): string {
  const line = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? ''
  let best = ','
  let bestCount = 0
  for (const d of [';', ',', '\t']) {
    const count = line.split(d).length
    if (count > bestCount) (bestCount = count), (best = d)
  }
  // fall back to whitespace-delimited if no common delimiter found
  if (bestCount <= 1 && line.trim().split(/\s+/).length > 1) return ' '
  return best
}

function splitLine(line: string, delimiter: string): string[] {
  if (delimiter === ' ') return line.trim().split(/\s+/)
  return line.split(delimiter).map((c) => c.trim())
}

/** Parse a number, tolerating comma decimals when not used as the delimiter. */
function toNum(cell: string, commaDecimal: boolean): number {
  if (cell === '' || cell == null) return NaN
  const s = commaDecimal ? cell.replace(',', '.') : cell
  const v = Number(s)
  return Number.isNaN(v) ? NaN : v
}

export function parseCsv(text: string, opts: { delimiter?: string } = {}): ParsedCsv {
  const delimiter = opts.delimiter ?? detectDelimiter(text)
  const commaDecimal = delimiter !== ','
  const isBlank = (l: string) => l.trim().length === 0
  const allLines = text.split(/\r?\n/)
  // newlines that end the file are not rows
  while (allLines.length > 0 && isBlank(allLines[allLines.length - 1])) allLines.pop()
  if (allLines.length === 0) return { header: [], rows: [], raw: [], delimiter, hasHeader: false }
  // In a single-column file a blank line is a missing value and must keep its row,
  // otherwise every following value shifts onto the wrong sample. Blank lines of
  // a multi-column file are not rows.
  const singleColumn = splitLine(allLines.find((l) => !isBlank(l)) ?? '', delimiter).length === 1
  const lines = singleColumn ? allLines : allLines.filter((l) => !isBlank(l))

  const first = splitLine(lines[0], delimiter)
  // header if the first row has any non-numeric cell while a later row is numeric;
  // missing-value cells (NA, blank, ...) are data, so they neither make a header nor hide one
  const firstNumeric = first.every((c) => isMissingToken(c) || !Number.isNaN(toNum(c, commaDecimal)))
  const next = lines.slice(1).find((l) => splitLine(l, delimiter).some((c) => !isMissingToken(c)))
  const secondNumeric = next !== undefined && splitLine(next, delimiter).some((c) => !Number.isNaN(toNum(c, commaDecimal)))
  const hasHeader = !firstNumeric && secondNumeric

  const header = hasHeader ? first : first.map((_, i) => String(i))
  const body = hasHeader ? lines.slice(1) : lines
  const raw: string[][] = []
  const rows: number[][] = []
  for (const line of body) {
    const cells = splitLine(line, delimiter)
    raw.push(cells)
    rows.push(cells.map((c) => toNum(c, commaDecimal)))
  }
  return { header, rows, raw, delimiter, hasHeader }
}
