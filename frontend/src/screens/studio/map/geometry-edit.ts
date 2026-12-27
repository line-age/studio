import { geometryLines } from "@/data/derive"
import type { Geometry, Position } from "@/data/schema"

/*
 * Editing a section's geometry: its points, what is joined to them, and the
 * steps taken. Pure: every function takes an edit and gives a new one, or the
 * same one when nothing changed. So a drag draws `movePoint(edit, ...)` as it
 * goes and costs no step; the release keeps the last of them, which is one.
 *
 * Every point is a place in `places`, and a line is a list of numbers into
 * it. Points that had exactly the same coordinates when the edit opened share
 * a number, so they move together, whichever section or part they are in. Two
 * points that meet later, as by a snap, do not: an end snapped by mistake
 * comes off again alone.
 */

/** A section as the edit needs it: its line and the scan that was traced. */
export interface TracedSection {
  id: string
  geometry: Geometry
  /** The scan its geometry is cited to; null when it names none. */
  scan: string | null
}

type Line = readonly number[]

/** The points and lines of every section that moves, after one step. */
interface Shape {
  places: readonly Position[]
  /** For each section of `moving`, in its order, a line for each part. */
  sections: readonly (readonly Line[])[]
}

export interface GeometryEdit {
  /** As they were: the section being edited, then those that move with it. */
  readonly moving: readonly TracedSection[]
  /** Joined, and traced from another scan: they stay where they are. */
  readonly staying: readonly TracedSection[]
  /** Every section this edit does not move, to snap to. */
  readonly fixed: readonly TracedSection[]
  readonly past: readonly Shape[]
  readonly now: Shape
  readonly future: readonly Shape[]
}

/** One point of the edited section: which part, and which point of it. */
export interface PointRef {
  part: number
  index: number
}

/** A place on one part of the edited section, at a point or between two. */
interface LinePlace {
  part: number
  /** How far along, in points: 2 is the third point, 2.5 halfway to the next. */
  along: number
  at: Position
  /** From the place asked about, in degrees of longitude. */
  distance: number
}

/** Why a point cannot be removed. */
export type KeptBecause =
  /** Another section is joined there. */
  | "section-joined"
  /** Another part of the same section is joined there. */
  | "part-joined"
  /** A line has at least two points. */
  | "two-points"

/** Whether two are the same point of the edited section. */
export const samePoint = (a: PointRef | null | undefined, b: PointRef) =>
  a?.part === b.part && a.index === b.index

const samePlace = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1]

const editedLines = (edit: GeometryEdit) => edit.now.sections[0]

const pointAt = (edit: GeometryEdit, { part, index }: PointRef) =>
  editedLines(edit)[part][index]

const keyOf = (at: Position) => at.join()

/**
 * To the nine decimals store answers with (a tenth of a millimetre), so a
 * line read back is the line that was sent.
 */
const kept = ([lng, lat]: Position): Position => [
  Number(lng.toFixed(9)),
  Number(lat.toFixed(9)),
]

/** The sections with a point exactly where this line has one. */
export function joinedTo<T extends { geometry: Geometry }>(
  line: Geometry,
  others: readonly T[]
): T[] {
  const own = new Set(geometryLines(line).flat().map(keyOf))
  return others.filter((other) =>
    geometryLines(other.geometry)
      .flat()
      .some((at) => own.has(keyOf(at)))
  )
}

/** Opens an edit of `edited`; `others` is the rest of the network. */
export function openGeometryEdit(
  edited: TracedSection & { scan: string },
  others: readonly TracedSection[]
): GeometryEdit {
  const joined = joinedTo(edited.geometry, others)
  const moving = [edited, ...joined.filter((s) => s.scan === edited.scan)]
  const moves = new Set(moving.map((s) => s.id))

  const places: Position[] = []
  const numbers = new Map<string, number>()
  const numberOf = (at: Position) => {
    const known = numbers.get(keyOf(at))
    if (known !== undefined) return known
    numbers.set(keyOf(at), places.length)
    return places.push(at) - 1
  }
  const sections = moving.map((s) =>
    geometryLines(s.geometry).map((line) => line.map(numberOf))
  )
  return {
    moving,
    staying: joined.filter((s) => !moves.has(s.id)),
    fixed: others.filter((s) => !moves.has(s.id)),
    past: [],
    now: { places, sections },
    future: [],
  }
}

/** The points of the section being edited, for each of its parts. */
export const linePoints = (edit: GeometryEdit): Position[][] =>
  editedLines(edit).map((line) => line.map((n) => edit.now.places[n]))

/** A section and its line, in the type it had. */
export interface MovedSection {
  id: string
  geometry: Geometry
}

/** The section being edited, then those that move with it, as they are now. */
export const movedSections = (edit: GeometryEdit): MovedSection[] =>
  edit.moving.map(({ id, geometry: { type } }, i) => {
    const lines = edit.now.sections[i].map((line) =>
      line.map((n) => edit.now.places[n])
    )
    return {
      id,
      geometry:
        type === "LineString"
          ? { type, coordinates: lines[0] }
          : { type, coordinates: lines },
    }
  })

/** Whether two lines have the same points, in the same parts. */
export const sameLine = (a: Geometry, b: Geometry) => {
  const theirs = geometryLines(b)
  const ours = geometryLines(a)
  return (
    ours.length === theirs.length &&
    ours.every(
      (line, part) =>
        line.length === theirs[part].length &&
        line.every((at, i) => samePlace(at, theirs[part][i]))
    )
  )
}

/**
 * The sections whose lines are not as they were, with their new lines. One
 * put back exactly where it was is not among them; with none, nothing changed.
 */
export const changedSections = (edit: GeometryEdit): MovedSection[] =>
  movedSections(edit).filter(
    ({ geometry }, i) => !sameLine(edit.moving[i].geometry, geometry)
  )

/**
 * The sections that would no longer meet the edited line if it were saved
 * and they were left as `saved` has them: someone else moved a shared point.
 */
export function comeApart(
  edit: GeometryEdit,
  saved: ReadonlyMap<string, Geometry>
): string[] {
  const own = new Set(editedLines(edit).flat())
  return edit.moving.slice(1).flatMap(({ id }, i) => {
    const line = saved.get(id)
    if (!line) return []
    const there = new Set(geometryLines(line).flat().map(keyOf))
    const parts = edit.now.sections[i + 1]
      .flat()
      .some((n) => own.has(n) && !there.has(keyOf(edit.now.places[n])))
    return parts ? [id] : []
  })
}

/** The sections joined at a point: those that move with it, those that stay. */
export function joinedAt(
  edit: GeometryEdit,
  point: PointRef
): { moving: string[]; staying: string[] } {
  const n = pointAt(edit, point)
  const at = edit.now.places[n]
  return {
    moving: edit.moving
      .filter(
        (_, i) => i > 0 && edit.now.sections[i].some((line) => line.includes(n))
      )
      .map((s) => s.id),
    staying: edit.staying
      .filter((s) =>
        geometryLines(s.geometry)
          .flat()
          .some((p) => samePlace(p, at))
      )
      .map((s) => s.id),
  }
}

const step = (edit: GeometryEdit, now: Shape): GeometryEdit => ({
  ...edit,
  past: [...edit.past, edit.now],
  now,
  future: [],
})

const withLine = (edit: GeometryEdit, part: number, line: Line) =>
  edit.now.sections.with(0, editedLines(edit).with(part, line))

/** Moves a point, and with it every point that had its coordinates. */
export function movePoint(
  edit: GeometryEdit,
  point: PointRef,
  to: Position
): GeometryEdit {
  const n = pointAt(edit, point)
  const place = kept(to)
  if (samePlace(edit.now.places[n], place)) return edit
  return step(edit, { ...edit.now, places: edit.now.places.with(n, place) })
}

/** Adds a point between `after` and the point that follows it. */
export function addPoint(
  edit: GeometryEdit,
  after: PointRef,
  at: Position
): GeometryEdit {
  const { places } = edit.now
  const line = editedLines(edit)[after.part]
  return step(edit, {
    places: [...places, kept(at)],
    sections: withLine(
      edit,
      after.part,
      line.toSpliced(after.index + 1, 0, places.length)
    ),
  })
}

/** Why this point cannot be removed; null when it can. */
export function keptBecause(
  edit: GeometryEdit,
  point: PointRef
): KeptBecause | null {
  const { moving, staying } = joinedAt(edit, point)
  if (moving.length + staying.length > 0) return "section-joined"
  const n = pointAt(edit, point)
  if (editedLines(edit).filter((line) => line.includes(n)).length > 1)
    return "part-joined"
  return editedLines(edit)[point.part].length === 2 ? "two-points" : null
}

/** Removes a point; the edit stays as it is where `keptBecause` says why. */
export function removePoint(edit: GeometryEdit, point: PointRef): GeometryEdit {
  if (keptBecause(edit, point)) return edit
  const line = editedLines(edit)[point.part]
  return step(edit, {
    ...edit.now,
    sections: withLine(edit, point.part, line.toSpliced(point.index, 1)),
  })
}

/*
 * What is close, as the map draws it. The map is in Web Mercator, where a
 * line between two points is straight; `flat` gives that plane in degrees of
 * longitude, so one distance is the same length on the screen everywhere.
 */
const DEGREE = Math.PI / 180

const flat = ([lng, lat]: Position): Position => [
  lng,
  Math.asinh(Math.tan(lat * DEGREE)) / DEGREE,
]

const unflat = ([x, y]: Position): Position => [
  x,
  Math.atan(Math.sinh(y * DEGREE)) / DEGREE,
]

/** Pixels of the map at a zoom, on that plane: Mapbox's tiles are 512 wide. */
export const pixelsInDegrees = (pixels: number, zoom: number) =>
  (pixels * 360) / (512 * 2 ** zoom)

const distance = (a: Position, b: Position) => {
  const [ax, ay] = flat(a)
  const [bx, by] = flat(b)
  return Math.hypot(ax - bx, ay - by)
}

/**
 * The places halfway between two points of the edited section, as the map
 * draws the line, and how far apart the two are, in degrees of longitude.
 */
export const halfways = (
  edit: GeometryEdit
): { after: PointRef; at: Position; apart: number }[] =>
  linePoints(edit).flatMap((points, part) =>
    points.slice(1).map((next, index) => {
      const [ax, ay] = flat(points[index])
      const [bx, by] = flat(next)
      return {
        after: { part, index },
        at: unflat([(ax + bx) / 2, (ay + by) / 2]),
        apart: distance(points[index], next),
      }
    })
  )

type OnPath = Omit<LinePlace, "part">

/** The place on one stretch nearest to `to`; its own end where that is it. */
function nearestOnStretch(
  to: Position,
  start: Position,
  end: Position,
  index: number
): OnPath {
  const [px, py] = flat(to)
  const [ax, ay] = flat(start)
  const [bx, by] = flat(end)
  const dx = bx - ax
  const dy = by - ay
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / length
  if (t <= 0) return { along: index, at: start, distance: distance(to, start) }
  if (t >= 1) return { along: index + 1, at: end, distance: distance(to, end) }
  const at = unflat([ax + t * dx, ay + t * dy])
  return { along: index + t, at, distance: distance(to, at) }
}

const nearer = <T extends { distance: number }>(a: T, b: T) =>
  b.distance < a.distance ? b : a

const nearestOnPath = (to: Position, path: readonly Position[]): OnPath =>
  path
    .slice(1)
    .map((end, i) => nearestOnStretch(to, path[i], end, i))
    .reduce(nearer)

/** The place on the edited section nearest to `to`. */
export const placeOnLine = (edit: GeometryEdit, to: Position): LinePlace =>
  editedLines(edit)
    .map((line, part) => ({
      part,
      ...nearestOnPath(
        to,
        line.map((n) => edit.now.places[n])
      ),
    }))
    .reduce(nearer)

/** A line without the point `n` and the stretches that run to it. */
function runsWithout(line: Line, n: number): Line[] {
  const runs: number[][] = [[]]
  for (const m of line) {
    if (m === n) runs.push([])
    else runs[runs.length - 1].push(m)
  }
  return runs
}

/**
 * Whether the stretch from `a` to `b` may come within `within` of `to`: its
 * box does. A drag asks it of every stretch in the network at each move, so
 * it only compares numbers.
 */
function nearBox(to: Position, within: number) {
  const reach = within * 1.001
  const [x, y] = flat(to)
  const [west, south] = unflat([x - reach, y - reach])
  const [east, north] = unflat([x + reach, y + reach])
  return (a: Position, b: Position) =>
    Math.max(a[0], b[0]) >= west &&
    Math.min(a[0], b[0]) <= east &&
    Math.max(a[1], b[1]) >= south &&
    Math.min(a[1], b[1]) <= north
}

/** The stretches of these lines that may be that close, each as a line. */
function stretchesNear(
  lines: readonly (readonly Position[])[],
  near: ReturnType<typeof nearBox>
): Position[][] {
  const found: Position[][] = []
  for (const line of lines)
    for (let i = 1; i < line.length; i++)
      if (near(line[i - 1], line[i])) found.push([line[i - 1], line[i]])
  return found
}

/**
 * Where a dragged end lands: on another section's end within `within`
 * (degrees of longitude), else on another section's line that close, else
 * where it was dragged to. What moves with the end is not snapped to, and a
 * point that is not an end does not snap.
 */
export function snapEnd(
  edit: GeometryEdit,
  point: PointRef,
  to: Position,
  within: number
): Position {
  const line = editedLines(edit)[point.part]
  if (point.index !== 0 && point.index !== line.length - 1) return to
  const n = pointAt(edit, point)
  const moving = edit.now.sections.slice(1).flat()
  const put = (m: number) => edit.now.places[m]
  const fixed = edit.fixed.flatMap((s) => geometryLines(s.geometry))
  const near = nearBox(to, within)
  const ends = [
    ...fixed
      .flatMap((l) => [l[0], l[l.length - 1]])
      .filter((at) => near(at, at)),
    ...moving
      // A line of two points would have both in one place.
      .filter((l) => l.length > 2 || !l.includes(n))
      .flatMap((l) => [l[0], l[l.length - 1]])
      .filter((m) => m !== n)
      .map(put),
  ]
  const paths = [
    ...stretchesNear(fixed, near),
    ...moving
      .flatMap((l) => runsWithout(l, n))
      .filter((run) => run.length > 1)
      .map((run) => run.map(put)),
  ]
  const nowhere = { at: to, distance: Infinity }
  const end = ends
    .map((at) => ({ at, distance: distance(to, at) }))
    .reduce(nearer, nowhere)
  if (end.distance <= within) return end.at
  const place = paths
    .map((path) => nearestOnPath(to, path))
    .reduce<{ at: Position; distance: number }>(nearer, nowhere)
  return place.distance <= within ? place.at : to
}

/**
 * Replaces the stretch between two places of the same part by a path drawn
 * from the first to the second, as one step. A point in the stretch that
 * something is joined to moves to the nearest place on the new path, which
 * gets a point there. Two places on different parts, or one place twice,
 * leave no stretch to replace, and the edit stays as it is.
 */
export function replaceStretch(
  edit: GeometryEdit,
  first: LinePlace,
  second: LinePlace,
  path: readonly Position[]
): GeometryEdit {
  const { part } = first
  if (part !== second.part || first.along === second.along) return edit
  const forward = first.along < second.along
  const [from, to] = forward ? [first, second] : [second, first]
  const drawn = forward ? path : path.toReversed()

  const places = [...edit.now.places]
  const put = (at: Position) => places.push(at) - 1
  const line = editedLines(edit)[part]
  // A place at a point is that point; one between two becomes a point.
  const pointOf = ({ along, at }: LinePlace) =>
    Number.isInteger(along) ? line[along] : put(at)
  let stretch = [pointOf(from), ...drawn.map(put), pointOf(to)]
  const head = line.slice(0, Math.ceil(from.along))
  const tail = line.slice(Math.floor(to.along) + 1)
  const replaced = new Set(
    line.slice(Math.floor(from.along) + 1, Math.ceil(to.along))
  )

  let sections = withLine(edit, part, [])
  for (const n of replaced) {
    const joined = sections.flat().some((other) => other.includes(n))
    if (!joined) continue
    const { along, at } = nearestOnPath(
      places[n],
      stretch.map((m) => places[m])
    )
    if (Number.isInteger(along)) {
      // The nearest place is a point already: what was joined joins that one.
      const there = stretch[along]
      sections = sections.map((lines) =>
        lines.map((other) => other.map((m) => (m === n ? there : m)))
      )
    } else {
      places[n] = at
      stretch = stretch.toSpliced(Math.ceil(along), 0, n)
    }
  }
  const edited = sections[0].with(part, [...head, ...stretch, ...tail])
  return step(edit, { places, sections: sections.with(0, edited) })
}

export const canUndo = (edit: GeometryEdit) => edit.past.length > 0

export const canRedo = (edit: GeometryEdit) => edit.future.length > 0

/** Takes the last step back. */
export function undo(edit: GeometryEdit): GeometryEdit {
  const before = edit.past.at(-1)
  if (!before) return edit
  return {
    ...edit,
    past: edit.past.slice(0, -1),
    now: before,
    future: [edit.now, ...edit.future],
  }
}

/** Takes the next step again. */
export function redo(edit: GeometryEdit): GeometryEdit {
  const [next, ...future] = edit.future
  if (!next) return edit
  return { ...edit, past: [...edit.past, edit.now], now: next, future }
}
