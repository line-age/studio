/**
 * The table's footer (Figma TableFooter, `6:410`): one summary per column,
 * under it (unique values, how many Unknown, a range of years, a sum).
 */
export function TableFooter({
  sums,
}: {
  /** One per shown column, in order: its id and its summary in words. */
  sums: readonly { id: string; text: string }[]
}) {
  return (
    <tfoot className="sticky bottom-0 z-10 bg-background">
      <tr>
        {/* The row number's column has no summary. */}
        <td className="h-6 border-t border-r border-t-border border-r-border-subtle" />
        {sums.map((sum) => (
          <td
            key={sum.id}
            className="h-6 max-w-0 truncate border-t border-r border-t-border border-r-border-subtle px-2 type-micro text-muted-foreground"
          >
            {sum.text}
          </td>
        ))}
      </tr>
    </tfoot>
  )
}
