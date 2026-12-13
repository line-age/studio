/**
 * The day over a group of changes in History (Figma DayHeading, `8:587`):
 * Today, Yesterday, then a date ("3 Dec 2026").
 */
export function DayHeading({ day }: { /** The day in words. */ day: string }) {
  return <h3 className="pt-2 pb-1 type-micro text-muted-foreground">{day}</h3>
}
