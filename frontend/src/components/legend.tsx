/**
 * Under a done line that coloured the map (Figma Legend, `8:881`): each
 * colour with its word. Colour only: dash and weight keep their meaning.
 */
export function Legend({
  keys,
}: {
  /** Each colour and what it stands for; the colour is a CSS colour value. */
  keys: readonly { colour: string; label: string }[]
}) {
  return (
    <ul className="flex flex-wrap items-center gap-x-1.75 gap-y-1 pl-6.5">
      {keys.map((key) => (
        <li key={key.label} className="flex items-center gap-1">
          <span
            aria-hidden
            className="h-0.75 w-3.5 shrink-0 rounded-sm"
            style={{ backgroundColor: key.colour }}
          />
          <span className="type-label whitespace-nowrap text-muted-foreground">
            {key.label}
          </span>
        </li>
      ))}
    </ul>
  )
}
