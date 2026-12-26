export function fitRows({
  widths,
  more,
  room,
  gap,
  rows,
}: {
  widths: readonly number[]
  more: number
  room: number
  gap: number
  rows: number
}): number {
  const fits = (line: readonly number[]) => {
    let row = 1
    let used = 0
    for (const width of line) {
      const next = used === 0 ? width : used + gap + width
      if (used > 0 && next > room + 0.05) {
        row += 1
        used = width
      } else used = next
    }
    return row <= rows
  }
  if (fits(widths)) return widths.length
  let count = 0
  while (fits([...widths.slice(0, count + 1), more])) count += 1
  return count
}
