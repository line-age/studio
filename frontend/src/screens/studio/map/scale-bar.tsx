/**
 * The ground length of one step of the bar: the smallest 1, 2 or 5 of a
 * power of ten at least `metres` long, so a step is never drawn narrower
 * than asked.
 */
function niceStep(metres: number): number {
  const power = 10 ** Math.floor(Math.log10(metres))
  const lead = metres / power
  return (lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * power
}

function words(metres: number): string {
  return metres >= 1000 ? `${metres / 1000} km` : `${metres} m`
}

/** The least width of one of the bar's two steps, in pixels: 40 to 100. */
const STEP_PX = 40

/**
 * The scale bar at the bottom left of the map (Figma ScaleBar, `14:1488`):
 * two steps, dark then white, with 0 under the start and the whole
 * distance ending at the bar's end. Figma also labels the middle; at a
 * round step that label ran into the last one (the owner, 2026-12-13), so
 * only the two ends are said. The steps are a round distance, so their
 * width follows the map's scale.
 */
export function ScaleBar({
  metresPerPixel,
}: {
  /** What one pixel covers on the ground at the map's centre. */
  metresPerPixel: number
}) {
  const step = niceStep(metresPerPixel * STEP_PX)
  const width = step / metresPerPixel
  return (
    <div
      role="img"
      aria-label={`Scale: ${words(step)} for each step`}
      className="flex flex-col items-start gap-0.75"
    >
      <div className="flex">
        <div className="h-0.75 bg-dark" style={{ width }} />
        <div
          className="h-0.75 border border-dark bg-background"
          style={{ width }}
        />
      </div>
      <div
        aria-hidden="true"
        className="relative h-3.25 type-micro whitespace-nowrap text-foreground"
        style={{ width: width * 2 }}
      >
        <span className="absolute left-0">0</span>
        <span className="absolute right-0">{words(step * 2)}</span>
      </div>
    </div>
  )
}
