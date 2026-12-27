import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { geometryLines } from "@/data/derive"
import type { Geometry, Position } from "@/data/schema"

import {
  addPoint,
  canRedo,
  canUndo,
  changedSections,
  joinedAt,
  keptBecause,
  movedSections,
  movePoint,
  openGeometryEdit,
  placeOnLine,
  redo,
  removePoint,
  replaceStretch,
  snapEnd,
  undo,
  type GeometryEdit,
  type TracedSection,
} from "./geometry-edit"

/* Invented lines on round coordinates, traced from two invented scans. */
const line = (
  id: string,
  coordinates: Position[],
  scan: string | null = "scan-a"
): TracedSection => ({
  id,
  geometry: { type: "LineString", coordinates },
  scan,
})

const parts = (id: string, coordinates: Position[][]): TracedSection => ({
  id,
  geometry: { type: "MultiLineString", coordinates },
  scan: "scan-a",
})

const open = (edited: TracedSection, others: TracedSection[] = []) =>
  openGeometryEdit({ ...edited, scan: "scan-a" }, others)

const at = (index: number, part = 0) => ({ part, index })

/** The coordinates of one section as the edit has them. */
const shapeOf = (edit: GeometryEdit, id = "main") =>
  movedSections(edit).find((s) => s.id === id)?.geometry.coordinates

/** The sections a save would write, by id. */
const written = (edit: GeometryEdit) =>
  Object.fromEntries(
    changedSections(edit).map((s) => [s.id, s.geometry.coordinates])
  )

/** Four points along the equator's 0, 1, 2 and 3 degrees. */
const main = line("main", [
  [0, 0],
  [1, 0],
  [2, 0],
  [3, 0],
])

describe("moving a point", () => {
  it("changes only the edited section when nothing is joined there", () => {
    const edit = movePoint(
      open(main, [
        line("branch", [
          [2, 0],
          [2, 5],
        ]),
      ]),
      at(1),
      [1.123456789012345, 0.1]
    )
    expect(written(edit)).toEqual({
      main: [
        [0, 0],
        [1.123456789, 0.1],
        [2, 0],
        [3, 0],
      ],
    })
  })

  it("moves the end of a branch that starts at a middle point", () => {
    const edit = open(main, [
      line("branch", [
        [2, 0],
        [2, 5],
      ]),
    ])
    expect(joinedAt(edit, at(2))).toEqual({ moving: ["branch"], staying: [] })
    expect(written(movePoint(edit, at(2), [2.2, 0.3]))).toEqual({
      main: [
        [0, 0],
        [1, 0],
        [2.2, 0.3],
        [3, 0],
      ],
      branch: [
        [2.2, 0.3],
        [2, 5],
      ],
    })
  })

  it("moves an end shared by three sections in all three", () => {
    const edit = movePoint(
      open(main, [
        line("north", [
          [3, 5],
          [3, 0],
        ]),
        line("east", [
          [3, 0],
          [9, 0],
        ]),
      ]),
      at(3),
      [3.5, 1]
    )
    expect(written(edit)).toEqual({
      main: [
        [0, 0],
        [1, 0],
        [2, 0],
        [3.5, 1],
      ],
      north: [
        [3, 5],
        [3.5, 1],
      ],
      east: [
        [3.5, 1],
        [9, 0],
      ],
    })
  })

  it("leaves a joined section of another scan, or of none, and names it as staying", () => {
    const edit = open(main, [
      line("same", [
        [3, 0],
        [3, 5],
      ]),
      line(
        "other",
        [
          [3, 0],
          [9, 0],
        ],
        "scan-b"
      ),
      line(
        "unsaid",
        [
          [3, 0],
          [9, 9],
        ],
        null
      ),
    ])
    expect(joinedAt(edit, at(3))).toEqual({
      moving: ["same"],
      staying: ["other", "unsaid"],
    })
    const moved = movePoint(edit, at(3), [3.5, 1])
    expect(Object.keys(written(moved))).toEqual(["main", "same"])
    // Pulled off, they are no longer joined there.
    expect(joinedAt(moved, at(3))).toEqual({ moving: ["same"], staying: [] })
  })

  it("moves whatever of a joined section was at the place: a middle point, or both ends", () => {
    const edit = movePoint(
      open(main, [
        line("trunk", [
          [3, -5],
          [3, 0],
          [3, 5],
        ]),
        line("loop", [
          [3, 0],
          [4, 1],
          [4, -1],
          [3, 0],
        ]),
      ]),
      at(3),
      [3.1, 0]
    )
    expect(shapeOf(edit, "trunk")).toEqual([
      [3, -5],
      [3.1, 0],
      [3, 5],
    ])
    expect(shapeOf(edit, "loop")).toEqual([
      [3.1, 0],
      [4, 1],
      [4, -1],
      [3.1, 0],
    ])
  })

  it("keeps the parts of one section joined where they share an end", () => {
    const edit = movePoint(
      open(
        parts("main", [
          [
            [0, 0],
            [1, 0],
          ],
          [
            [1, 0],
            [2, 0],
          ],
        ])
      ),
      at(0, 1),
      [1, 1]
    )
    expect(changedSections(edit)).toEqual([
      {
        id: "main",
        geometry: {
          type: "MultiLineString",
          coordinates: [
            [
              [0, 0],
              [1, 1],
            ],
            [
              [1, 1],
              [2, 0],
            ],
          ],
        },
      },
    ])
  })

  it("does not tie a point to one it only met during the edit", () => {
    const met = movePoint(
      open(main, [
        line("near", [
          [3.1, 0],
          [3.1, 5],
        ]),
      ]),
      at(3),
      [3.1, 0]
    )
    expect(Object.keys(written(movePoint(met, at(3), [3, 1])))).toEqual([
      "main",
    ])
  })

  it("is no step when the point is let go where it was", () => {
    const edit = open(main)
    expect(movePoint(edit, at(1), [1, 0])).toBe(edit)
  })

  it("writes no section that was put back exactly", () => {
    const away = movePoint(open(main), at(1), [1, 1])
    const back = movePoint(away, at(1), [1, 0])
    expect(changedSections(back)).toEqual([])
    expect(canUndo(back)).toBe(true)
  })
})

describe("adding a point", () => {
  it("puts it between the two it was dragged from, in the part it is in", () => {
    const edit = addPoint(
      open(
        parts("main", [
          [
            [0, 0],
            [1, 0],
          ],
          [
            [5, 0],
            [6, 0],
            [7, 0],
          ],
        ])
      ),
      at(1, 1),
      [6.5, 0.2]
    )
    expect(shapeOf(edit)).toEqual([
      [
        [0, 0],
        [1, 0],
      ],
      [
        [5, 0],
        [6, 0],
        [6.5, 0.2],
        [7, 0],
      ],
    ])
    expect(canUndo(edit)).toBe(true)
  })
})

describe("removing a point", () => {
  it("takes a middle point or an end that nothing is joined to", () => {
    expect(shapeOf(removePoint(open(main), at(1)))).toEqual([
      [0, 0],
      [2, 0],
      [3, 0],
    ])
    expect(shapeOf(removePoint(open(main), at(0)))).toEqual([
      [1, 0],
      [2, 0],
      [3, 0],
    ])
  })

  it.each([
    [
      "a section that would move with it is joined there",
      "section-joined",
      open(main, [
        line("branch", [
          [1, 0],
          [1, 5],
        ]),
      ]),
    ],
    [
      "a section of another scan is joined there",
      "section-joined",
      open(main, [
        line(
          "branch",
          [
            [1, 0],
            [1, 5],
          ],
          "scan-b"
        ),
      ]),
    ],
    [
      "another part of the section is joined there",
      "part-joined",
      open(
        parts("main", [
          [
            [0, 0],
            [1, 0],
            [2, 0],
          ],
          [
            [1, 0],
            [1, 5],
          ],
        ])
      ),
    ],
    [
      "the line has two points",
      "two-points",
      open(
        line("main", [
          [0, 0],
          [1, 0],
        ])
      ),
    ],
  ] as const)("is refused where %s", (_, why, edit) => {
    expect(keptBecause(edit, at(1))).toBe(why)
    expect(removePoint(edit, at(1))).toBe(edit)
  })
})

describe("undo and redo", () => {
  it("go back and forward over exactly the same coordinates, joined sections too", () => {
    const start = open(main, [
      line("branch", [
        [3, 0],
        [3, 5],
      ]),
    ])
    expect([canUndo(start), canRedo(start)]).toEqual([false, false])
    const moved = movePoint(start, at(3), [3.1, 0.7])
    const added = addPoint(moved, at(0), [0.5, 0.1])

    const once = undo(added)
    expect(movedSections(once)).toEqual(movedSections(moved))
    const twice = undo(once)
    expect(movedSections(twice)).toEqual(movedSections(start))
    expect([canUndo(twice), canRedo(twice)]).toEqual([false, true])
    expect(movedSections(redo(redo(twice)))).toEqual(movedSections(added))
  })

  it("do nothing with no step to take", () => {
    const edit = open(main)
    expect(undo(edit)).toBe(edit)
    expect(redo(edit)).toBe(edit)
  })

  it("forget what was undone once a new change is made", () => {
    const undone = undo(movePoint(open(main), at(1), [1, 1]))
    expect(canRedo(movePoint(undone, at(2), [2, 1]))).toBe(false)
  })

  it("give the original geometry back after any run of steps", () => {
    // A small grid, so that lines often share points.
    const place = fc.tuple(fc.integer({ min: 0, max: 4 }), fc.nat(4))
    const path = fc.array(place, { minLength: 2, maxLength: 6 })
    const others = fc.array(
      fc.record({
        id: fc.uuid(),
        geometry: path.map((coordinates): Geometry => ({
          type: "LineString",
          coordinates,
        })),
        scan: fc.constantFrom("scan-a", "scan-b", null),
      }),
      { maxLength: 4 }
    )
    const pick = fc.nat(1000)
    const taken = fc.record({
      kind: fc.constantFrom("move", "add", "remove", "replace"),
      part: pick,
      index: pick,
      to: fc.tuple(
        fc.double({ min: -1, max: 5, noNaN: true }),
        fc.double({ min: -1, max: 5, noNaN: true })
      ),
      then: place,
      path: fc.array(place, { maxLength: 4 }),
    })
    fc.assert(
      fc.property(
        fc.array(path, { minLength: 1, maxLength: 3 }),
        others,
        fc.array(taken, { minLength: 1, maxLength: 8 }),
        (coordinates, rest, steps) => {
          const start = open(parts("main", coordinates), rest)
          let edit = start
          for (const s of steps) {
            const lines = geometryLines(movedSections(edit)[0].geometry)
            const part = s.part % lines.length
            const point = { part, index: s.index % lines[part].length }
            if (s.kind === "move") edit = movePoint(edit, point, s.to)
            else if (s.kind === "add")
              edit = addPoint(
                edit,
                { part, index: s.index % (lines[part].length - 1) },
                s.to
              )
            else if (s.kind === "remove") edit = removePoint(edit, point)
            else
              edit = replaceStretch(
                edit,
                placeOnLine(edit, s.to),
                placeOnLine(edit, s.then),
                s.path
              )
            // Whatever was done, every line is still a line.
            for (const { geometry } of movedSections(edit))
              for (const l of geometryLines(geometry))
                expect(l.length).toBeGreaterThan(1)
          }
          while (canUndo(edit)) edit = undo(edit)
          expect(movedSections(edit)).toEqual(
            start.moving.map(({ id, geometry }) => ({ id, geometry }))
          )
          expect(changedSections(edit)).toEqual([])
        }
      )
    )
  })
})

describe("snapping a dragged end", () => {
  const near = line("near", [
    [3.2, 0.1],
    [3.2, 5],
  ])

  it("takes an end close by before a line that is closer", () => {
    const across = line("across", [
      [2, 0.05],
      [5, 0.05],
    ])
    const edit = open(main, [across, near])
    expect(snapEnd(edit, at(3), [3.15, 0.05], 0.2)).toEqual([3.2, 0.1])
  })

  it("else takes the nearest place on a line, exactly on it as the map draws it", () => {
    const edit = open(main, [
      line("slope", [
        [2, 40],
        [4, 60],
      ]),
      line("far", [
        [2, 80],
        [4, 80],
      ]),
    ])
    const [lng, lat] = snapEnd(edit, at(3), [3, 51], 0.5)
    // Straight on the map, a line runs north of the middle of its latitudes.
    const height = (degrees: number) =>
      Math.asinh(Math.tan((degrees * Math.PI) / 180))
    expect((height(lat) - height(40)) / (height(60) - height(40))).toBeCloseTo(
      (lng - 2) / 2,
      12
    )
    expect(lat).not.toBe(51)
  })

  it("else stays where it was dragged to, as does a point that is not an end", () => {
    const edit = open(main, [near])
    expect(snapEnd(edit, at(3), [3, 0.1], 0.1)).toEqual([3, 0.1])
    expect(snapEnd(edit, at(1), [3.19, 0.1], 0.1)).toEqual([3.19, 0.1])
    expect(snapEnd(open(main), at(0), [0.1, 0], 1)).toEqual([0.1, 0])
  })

  it("does not take what moves with it: its own place, or the stretch that runs to it", () => {
    const edit = open(main, [
      line("joined", [
        [3, 0],
        [3, 1],
        [4, 1],
        [5, 1],
      ]),
    ])
    expect(snapEnd(edit, at(3), [3.05, 0], 0.2)).toEqual([3.05, 0])
    expect(snapEnd(edit, at(3), [3.01, 0.4], 0.2)).toEqual([3.01, 0.4])
    // The rest of that section stays put, so it can be taken.
    const [lng, lat] = snapEnd(edit, at(3), [4, 1.1], 0.2)
    expect(lng).toBeCloseTo(4, 12)
    expect(lat).toBeCloseTo(1, 12)
    expect(snapEnd(edit, at(3), [5.1, 1], 0.2)).toEqual([5, 1])
  })
})

it("does not snap a shared end to the other end of a two-point section", () => {
  const edit = open(main, [
    line("stub", [
      [3, 0],
      [3.1, 0],
    ]),
  ])
  expect(snapEnd(edit, at(3), [3.09, 0], 0.2)).toEqual([3.09, 0])
})

it("keeps the nine decimals a line is read back with", () => {
  const edit = open(main)
  const moved = movePoint(edit, at(1), [1.0123456789123, 0.9876543219876])
  expect(moved.now.places[1]).toEqual([1.012345679, 0.987654322])
  expect(movePoint(moved, at(1), [1.0123456789, 0.98765432199])).toBe(moved)
})

describe("replacing a stretch by a path", () => {
  const six = line("main", [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [5, 0],
  ])
  const drawn: Position[] = [
    [1.5, 1],
    [2.5, 2],
    [3.5, 1],
  ]
  const replaced = [
    [0, 0],
    [1, 0],
    [1.5, 0],
    [1.5, 1],
    [2.5, 2],
    [3.5, 1],
    [3.5, 0],
    [4, 0],
    [5, 0],
  ]

  it("changes only what is between the two places, and one undo brings it back", () => {
    const edit = open(six)
    const next = replaceStretch(
      edit,
      placeOnLine(edit, [1.5, 0]),
      placeOnLine(edit, [3.5, 0]),
      drawn
    )
    expect(shapeOf(next)).toEqual(replaced)
    expect(shapeOf(undo(next))).toEqual(six.geometry.coordinates)
    expect(canUndo(undo(next))).toBe(false)
  })

  it("gives the same line drawn from the far place back", () => {
    const edit = open(six)
    expect(
      shapeOf(
        replaceStretch(
          edit,
          placeOnLine(edit, [3.5, 0]),
          placeOnLine(edit, [1.5, 0]),
          drawn.toReversed()
        )
      )
    ).toEqual(replaced)
  })

  it("adds no second point where a place is a point of the line, its ends included", () => {
    const edit = open(six, [
      line("branch", [
        [5, 0],
        [5, 5],
      ]),
    ])
    const next = replaceStretch(
      edit,
      placeOnLine(edit, [-1, 0]),
      placeOnLine(edit, [6, 0]),
      [[2, 2]]
    )
    expect(shapeOf(next)).toEqual([
      [0, 0],
      [2, 2],
      [5, 0],
    ])
    // The end is still the point the branch is joined to.
    expect(joinedAt(next, at(2)).moving).toEqual(["branch"])
  })

  it("moves a branch in the stretch to the nearest place on the path, which gets a point there", () => {
    const edit = open(six, [
      line("branch", [
        [3, 0],
        [3, -5],
      ]),
      line(
        "other scan",
        [
          [2, 0],
          [2, -5],
        ],
        "scan-b"
      ),
    ])
    const next = replaceStretch(
      edit,
      placeOnLine(edit, [1, 0]),
      placeOnLine(edit, [4, 0]),
      [
        [1, 0.5],
        [4, 0.5],
      ]
    )
    const [end, far] = shapeOf(next, "branch") as Position[]
    expect(end[0]).toBeCloseTo(3, 12)
    expect(end[1]).toBeCloseTo(0.5, 12)
    expect(far).toEqual([3, -5])
    // The path has that very point, and nothing for the one that stays.
    expect(shapeOf(next)).toEqual([
      [0, 0],
      [1, 0],
      [1, 0.5],
      end,
      [4, 0.5],
      [4, 0],
      [5, 0],
    ])
    // They go on moving together.
    const pulled = movePoint(next, at(3), [3, 2])
    expect(shapeOf(pulled, "branch")?.[0]).toEqual([3, 2])
  })

  it("joins a branch to a point of the path where that is the nearest place", () => {
    const edit = open(six, [
      line("branch", [
        [3, 0],
        [3, -5],
      ]),
    ])
    // The path runs down to a corner over the branch, and up again.
    const corner = replaceStretch(
      edit,
      placeOnLine(edit, [1, 0]),
      placeOnLine(edit, [5, 0]),
      [
        [1, 3],
        [3, 1],
        [5, 3],
      ]
    )
    expect(shapeOf(corner, "branch")).toEqual([
      [3, 1],
      [3, -5],
    ])
    expect(shapeOf(corner)).toEqual([
      [0, 0],
      [1, 0],
      [1, 3],
      [3, 1],
      [5, 3],
      [5, 0],
    ])
    expect(joinedAt(corner, at(3)).moving).toEqual(["branch"])
  })

  it("keeps another part of the section joined", () => {
    const edit = open(
      parts("main", [
        [
          [0, 0],
          [1, 0],
          [2, 0],
        ],
        [
          [1, 0],
          [1, -5],
        ],
      ])
    )
    const next = replaceStretch(
      edit,
      placeOnLine(edit, [0, 0]),
      placeOnLine(edit, [2, 0]),
      [
        [0, 0.5],
        [2, 0.5],
      ]
    )
    const [first, second] = geometryLines(movedSections(next)[0].geometry)
    expect(first).toHaveLength(5)
    expect(second[0]).toEqual(first[2])
    expect(second[0][1]).toBeCloseTo(0.5, 12)
  })

  it("leaves the edit as it is between two parts, or from a place to itself", () => {
    const edit = open(
      parts("main", [
        [
          [0, 0],
          [1, 0],
        ],
        [
          [5, 0],
          [6, 0],
        ],
      ])
    )
    const here = placeOnLine(edit, [0.5, 0])
    const there = placeOnLine(edit, [5.5, 0])
    expect([here.part, there.part]).toEqual([0, 1])
    expect(replaceStretch(edit, here, there, drawn)).toBe(edit)
    expect(replaceStretch(edit, here, here, drawn)).toBe(edit)
  })
})

describe("the nearest place on the line", () => {
  it("is measured alike north and east, as the map shows it, and stands on two points at one place", () => {
    const edit = open(
      line("main", [
        [0, 60],
        [0, 60],
        [2, 60],
      ])
    )
    const place = placeOnLine(edit, [1, 60.05])
    expect(place.part).toBe(0)
    expect(place.along).toBeCloseTo(1.5, 12)
    // At 60 degrees north the map draws a degree of latitude twice as long.
    expect(place.distance).toBeCloseTo(0.1, 3)
  })
})
