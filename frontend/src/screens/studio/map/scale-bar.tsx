import type { LengthUnit } from "@/data/length-unit"

/**
 * The ground length of one step of the bar: the smallest 1, 2 or 5 of a
 * power of ten at least `metres` long, so a step is never drawn narrower
 * than asked.
 */
function niceStep(length: number): number {
  const power = 10 ** Math.floor(Math.log10(length))
  const lead = length / power
  return (lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * power
}

const METRES_PER_FOOT = 0.3048
const FEET_PER_MILE = 5280
/** Past this a step is said in miles: two steps of it stay under a mile. */
const MOST_FEET = 2000

/**
 * One step of the bar, at least `metres` long and round in the unit it is
 * said in: m then km, or ft then mi.
 */
function stepOf(metres: number, unit: LengthUnit) {
  if (unit === "km") {
    const step = niceStep(metres)
    return {
      metres: step,
      words: (steps: number) =>
        step * steps >= 1000
          ? `${(step * steps) / 1000} km`
          : `${step * steps} m`,
    }
  }
  const feet = metres / METRES_PER_FOOT
  if (feet <= MOST_FEET) {
    const step = niceStep(feet)
    return {
      metres: step * METRES_PER_FOOT,
      words: (steps: number) => `${step * steps} ft`,
    }
  }
  const step = niceStep(feet / FEET_PER_MILE)
  return {
    metres: step * FEET_PER_MILE * METRES_PER_FOOT,
    words: (steps: number) => `${step * steps} mi`,
  }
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
  unit = "km",
}: {
  /** What one pixel covers on the ground at the map's centre. */
  metresPerPixel: number
  /** The unit the distance is said in: km (and m), or mi (and ft). */
  unit?: LengthUnit
}) {
  const step = stepOf(metresPerPixel * STEP_PX, unit)
  const width = step.metres / metresPerPixel
  return (
    <div
      role="img"
      aria-label={`Scale: ${step.words(1)} for each step`}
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
        <span className="absolute right-0">{step.words(2)}</span>
      </div>
    </div>
  )
}
