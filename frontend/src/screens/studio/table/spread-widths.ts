/**
 * Columns spread to fill `room`: each column's width is its least, and
 * spare room is shared out in proportion to those widths, so a column a
 * person made wide stays at least that wide and the table reaches the
 * drawer's right edge. With no spare room (or none measured) the widths
 * stay as they are and the drawer scrolls. Whole pixels; the last column
 * takes what rounding leaves.
 */
export function spreadWidths<C extends { width: number }>(
  columns: readonly C[],
  room: number
): C[] {
  const sum = columns.reduce((total, c) => total + c.width, 0)
  const spare = room - sum
  if (spare <= 0 || sum === 0) return [...columns]
  let given = 0
  return columns.map((c, i) => {
    const more =
      i === columns.length - 1
        ? spare - given
        : Math.floor((spare * c.width) / sum)
    given += more
    return { ...c, width: c.width + more }
  })
}
