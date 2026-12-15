/** A number as a table cell says it, with an optional unit: "1,040", "212 km". */
const AMOUNT = /^(-?[\d,]+(?:\.\d+)?)(?: ([A-Za-z]+))?$/
/** A column whose head names an amount: a count or a length, so it sums. */
// words: a count of the network's named lines is an amount too, as the Agent heads it
const AMOUNT_HEAD =
  /^(sections|pipelines|lines|km|mi|miles|length|(km|miles) as drawn)$/i

const n = (v: number) => v.toLocaleString("en-GB")

/**
 * What a widget's table says about its columns (Figma `119:22`): each
 * column's type badge, "123" when every value it holds is a number (with or
 * without its unit), and the summary line under it, as the screen's Table
 * says it: under the key column how many groups, under any column how many
 * are Unknown, and under an amount (a count or a length) its sum. A year is a
 * number but never summed. Read from the rows shown, so the line says what
 * the person reads.
 */
export function tableSums(
  columns: readonly string[],
  rows: readonly (readonly (string | null)[])[],
  /** The numbers behind a chart: rows are groups, and every column after the first an amount. */
  groups: boolean
): { types: ("text" | "number")[]; sums: string[] } {
  const types = columns.map((_, c) => {
    const held = rows.map((r) => r[c]).filter((v) => v != null)
    return held.length > 0 && held.every((v) => AMOUNT.test(v))
      ? "number"
      : "text"
  })
  const sums = columns.map((column, c) => {
    const values = rows.map((r) => r[c] ?? null)
    const unknown = values.filter((v) => v === null).length
    if (c === 0 && groups) {
      return `${n(rows.length)} group${rows.length === 1 ? "" : "s"}`
    }
    if (unknown > 0) return `Unknown: ${n(unknown)}`
    if (c === 0 || types[c] !== "number") return ""
    if (!groups && !AMOUNT_HEAD.test(column)) return ""
    const parsed = values.map((v) => AMOUNT.exec(v ?? ""))
    const units = new Set(parsed.map((m) => m?.[2] ?? ""))
    if (units.size !== 1) return ""
    const sum = parsed.reduce(
      (all, m) => all + Number((m?.[1] ?? "0").replaceAll(",", "")),
      0
    )
    const [unit] = units
    return `Sum: ${n(Math.round(sum))}${unit ? ` ${unit}` : ""}`
  })
  return { types, sums }
}
