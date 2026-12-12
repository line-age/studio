/*
 * Writes public/fixtures/sample-electric.json: a small, invented electricity
 * network in the fixture format (docs/fixtures.md), the second network of
 * the sample. Every name, place, company, source and coordinate here is made
 * up. Nothing is taken from a real map, trace or spreadsheet. Run with
 * `pnpm fixtures:sample`; the output is committed.
 *
 * It is here to show Studio on a network that is not natural gas: its lines
 * are lines, and a section's size is its Voltage. Voltage is in every state:
 * cited, Unknown, proposed, and two accepted claims that disagree.
 */
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"

// Invented places, in another part of the map from the gas sample.
const places = {
  Northgate: [-89.62, 40.72],
  Ferris: [-89.3, 40.55],
  Halden: [-88.95, 40.7],
  Marlow: [-88.7, 40.42],
  Prairie: [-89.1, 40.2],
  Stokes: [-89.5, 40.05],
  Wren: [-88.4, 40.62],
  Dace: [-88.2, 40.3],
  Ebbing: [-88.55, 40.02],
  Coyle: [-89.85, 40.35],
  Larch: [-90.1, 40.6],
  Tarrow: [-88.05, 40.75],
  Sedge: [-89.35, 39.82],
  Bowen: [-88.85, 39.8],
}

const editions = [
  { id: "ed-1934", year: 1934, label: "1934 edition" },
  { id: "ed-1946", year: 1946, label: "1946 edition" },
  { id: "ed-1958", year: 1958, label: "1958 edition" },
]
const yearOf = (id) => editions.find((e) => e.id === id).year
const labelOf = (id) => editions.find((e) => e.id === id).label
const ALL = ["ed-1934", "ed-1946", "ed-1958"]
const LATER = ["ed-1946", "ed-1958"]
const LAST = ["ed-1958"]

const YEARBOOK = {
  source: "Prairie Power Yearbook, 1950",
  role: "states",
  sourceKind: "periodical",
}
const mapSource = (editionId, locator, role = "map_shows") => ({
  source: `Transmission lines map, ${yearOf(editionId)}`,
  sourceKind: "map_sheet",
  role,
  asOf: String(yearOf(editionId)),
  locator,
})

/* Lines. Name, owner and operator are claims on the line, each for a period. */
function line(id, name, owners = [], operator = null) {
  const claim = (attribute, value, valid, citation, n = "") => ({
    id: `c-${id}-${attribute.toLowerCase()}${n}`,
    attribute,
    value,
    valid,
    citations: [citation],
    proposals: [],
  })
  return {
    id,
    code: id.toUpperCase(),
    name,
    claims: [
      ...(name
        ? [
            claim("Name", name, "../1950", {
              ...YEARBOOK,
              locator: "p. 61",
              quote: `the ${name} line`,
            }),
          ]
        : []),
      ...owners.map(([owner, valid, citation], i) =>
        claim("Owner", owner, valid, citation, i === 0 ? "" : `-${i + 1}`)
      ),
      ...(operator
        ? [
            claim("Operator", operator, "../1950", {
              ...YEARBOOK,
              locator: "p. 64",
              quote: `operated by the ${operator}`,
            }),
          ]
        : []),
    ],
  }
}
const owned = (owner, valid = "../1950", page = "p. 62") => [
  owner,
  valid,
  { ...YEARBOOK, locator: page, quote: `owned by the ${owner}` },
]

const pipelines = [
  line(
    "l-001",
    "Northgate",
    [owned("Northgate Power Co.")],
    "Northgate Power Co."
  ),
  // The owner is Unknown: no source says.
  line("l-002", "Ferris tie"),
  // The owner changed; it is still the same line.
  line("l-003", "Halden ring", [
    [
      "Halden Light Co.",
      "../1946",
      {
        source: "Prairie Power Yearbook, 1940",
        role: "states",
        sourceKind: "periodical",
        locator: "p. 33",
        quote: "the Halden Light Co.'s ring",
      },
    ],
    owned("Prairie Electric Co.", "1950/..", "p. 70"),
  ]),
  // No source names it: it goes by its code.
  line("l-004", null, [owned("Coyle Electric Co.")]),
  // Proposed: sections are proposed for it and none is confirmed.
  line("l-031", null),
]

const round = (n) => Math.round(n * 1e5) / 1e5

/** A line from a to b with one or two bends, the same every run. */
function path(from, to, bend = 0.05, points = 1) {
  const [x1, y1] = places[from] ?? from
  const [x2, y2] = places[to] ?? to
  const dx = x2 - x1
  const dy = y2 - y1
  const out = [[x1, y1]]
  for (let i = 1; i <= points; i += 1) {
    const t = i / (points + 1)
    const side = i % 2 === 0 ? -1 : 1
    out.push([
      round(x1 + dx * t - dy * bend * side),
      round(y1 + dy * t + dx * bend * side),
    ])
  }
  out.push([x2, y2])
  return { type: "LineString", coordinates: out }
}

const TRACERS = [
  { id: "tracer-4", name: "Tracer Four (invented)" },
  { id: "tracer-5", name: "Tracer Five (invented)" },
]
const addedDay = (index) =>
  new Date(Date.UTC(2026, 9, 1 + ((index * 3) % 40))).toISOString().slice(0, 10)

let serial = 0
const sections = []

/**
 * One section. `unknown` lists the facts nobody has a source for: "Voltage",
 * "Build date" (its Status claim is then Unknown).
 */
function add(lineId, name, from, to, options = {}) {
  serial += 1
  const code = `E-${String(serial).padStart(4, "0")}`
  const editionIds = options.editionIds ?? LATER
  const first = editionIds[0]
  const last = editionIds[editionIds.length - 1]
  const grid = options.grid ?? "C-4"
  const voltage = options.voltage ?? "132 kV"
  const unknown = options.unknown ?? []
  const geometry = path(from, to, options.bend, options.points)
  const id = (attribute) =>
    `c-${code.toLowerCase()}-${attribute.toLowerCase().replace(" ", "-")}`
  const known = (attribute, value, citations, valid, unknownAs = attribute) =>
    unknown.includes(unknownAs)
      ? {
          id: id(attribute),
          attribute,
          value: null,
          citations: [],
          proposals: [],
        }
      : {
          id: id(attribute),
          attribute,
          value,
          ...(valid ? { valid } : {}),
          citations,
          proposals: [],
        }
  const section = {
    id: `e-${String(serial).padStart(4, "0")}`,
    code,
    name,
    pipelineId: lineId,
    editionIds,
    geometry,
    claims: [
      known("Voltage", voltage, [
        {
          ...mapSource(last, `grid ref. ${grid}`, "states"),
          quote: `"${voltage.toUpperCase().replace("KV", "KV.")}"`,
        },
      ]),
      // In operation from the year a yearbook gives: Studio reads Build date
      // from it ("In service by 1941").
      known(
        "Status",
        "operational",
        [{ ...YEARBOOK, locator: "p. 66" }],
        options.built ?? "1941",
        "Build date"
      ),
      known("First seen", labelOf(first), [
        mapSource(first, `grid ref. ${grid}`),
      ]),
      known("Last seen", labelOf(last), [mapSource(last, `grid ref. ${grid}`)]),
      known(
        "Geometry",
        `${geometry.coordinates.length} points, traced`,
        [
          {
            ...mapSource(last, `grid ref. ${grid}`),
            file: `traces/${yearOf(last)}/lines.gpkg`,
          },
        ],
        `../${yearOf(last)}`
      ),
    ],
    changedSinceReview: options.changed ?? false,
    addedAt: addedDay(sections.length),
    // Invented people. A real tracer's name never goes in a fixture.
    tracedBy: TRACERS[sections.length % TRACERS.length],
  }
  sections.push(section)
  return section
}
const claimOf = (section, attribute) =>
  section.claims.find((c) => c.attribute === attribute)

// L-001 Northgate: six sections at 132 kV.
add("l-001", "Northgate to Ferris", "Northgate", "Ferris", {
  editionIds: ALL,
  grid: "B-3",
  built: "1933",
})
add("l-001", "Ferris to Halden", "Ferris", "Halden", {
  editionIds: ALL,
  grid: "C-3",
  bend: -0.08,
  points: 2,
  built: "1933",
})
// Voltage Unknown, with a value proposed from the latest map.
const haldenMarlow = add("l-001", "Halden to Marlow", "Halden", "Marlow", {
  grid: "D-4",
  unknown: ["Voltage", "Build date"],
  changed: true,
})
claimOf(haldenMarlow, "Voltage").proposals.push({
  id: "c-e-0003-voltage-candidate",
  value: "132 kV",
  citation: {
    ...mapSource("ed-1958", "grid ref. D-4", "states"),
    quote: '"132 KV."',
  },
})
// Its own owner, which is not its line's: the row is marked.
const marlowWren = add("l-001", "Marlow to Wren", "Marlow", "Wren", {
  grid: "E-4",
})
marlowWren.claims.unshift({
  id: "c-e-0004-owner",
  attribute: "Owner",
  value: "Marlow Power Co.",
  valid: "1955/..",
  citations: [
    {
      source: "Prairie Power Yearbook, 1956",
      sourceKind: "periodical",
      role: "states",
      locator: "p. 18",
      quote: "the Marlow Power Co. took over the Wren section",
    },
  ],
  proposals: [],
})
add("l-001", "Wren to Tarrow", "Wren", "Tarrow", {
  editionIds: LAST,
  grid: "F-3",
  unknown: ["Build date"],
})
add("l-001", "Marlow to Dace", "Marlow", "Dace", { grid: "E-5", built: "1947" })

// L-002 Ferris tie: four sections at 66 kV, two with nothing cited.
add("l-002", "Ferris to Prairie", "Ferris", "Prairie", {
  grid: "C-5",
  voltage: "66 kV",
})
add("l-002", "Prairie to Stokes", "Prairie", "Stokes", {
  grid: "B-6",
  voltage: "66 kV",
  bend: 0.1,
  points: 2,
})
add("l-002", "Stokes to Sedge", "Stokes", "Sedge", {
  editionIds: LAST,
  grid: "B-7",
  unknown: ["Voltage", "Build date"],
})
add("l-002", null, "Prairie", "Bowen", {
  editionIds: LAST,
  grid: "D-7",
  unknown: ["Voltage", "Build date"],
})

// L-003 Halden ring: five sections, all cited.
const ring = { voltage: "33 kV", built: "1928", editionIds: ALL }
add("l-003", "Halden to Wren", "Halden", "Wren", { ...ring, grid: "D-3" })
add("l-003", "Wren to Dace", "Wren", "Dace", { ...ring, grid: "F-4" })
add("l-003", "Dace to Ebbing", "Dace", "Ebbing", { ...ring, grid: "F-6" })
add("l-003", "Ebbing to Prairie", "Ebbing", "Prairie", {
  ...ring,
  grid: "D-6",
  bend: -0.06,
  points: 2,
})
add("l-003", "Prairie to Halden", "Prairie", "Halden", { ...ring, grid: "C-4" })

// L-004, no name: three sections.
add("l-004", "Coyle to Northgate", "Coyle", "Northgate", {
  grid: "A-4",
  voltage: "66 kV",
})
add("l-004", "Coyle to Stokes", "Coyle", "Stokes", {
  grid: "A-6",
  voltage: "66 kV",
  unknown: ["Build date"],
})
add("l-004", "Larch to Coyle", "Larch", "Coyle", {
  editionIds: LAST,
  grid: "A-3",
  voltage: "66 kV",
})

// In no line. Two are proposed for L-031 by a tool; nobody has confirmed it.
const proposedFor = (section, n, score) => {
  section.proposedMemberships = [
    { id: `pm-e-00${n}`, pipelineId: "l-031", score, proposer: "stitch" },
  ]
}
proposedFor(
  add(null, null, "Ebbing", "Bowen", {
    editionIds: LAST,
    grid: "E-7",
    unknown: ["Voltage", "Build date"],
  }),
  1,
  0.9
)
proposedFor(
  add(null, null, "Bowen", "Sedge", {
    editionIds: LAST,
    grid: "C-8",
    unknown: ["Voltage", "Build date"],
  }),
  2,
  0.84
)
add(null, null, "Larch", "Northgate", {
  editionIds: LAST,
  grid: "A-2",
  unknown: ["Build date"],
  voltage: "33 kV",
})

/*
 * Two accepted claims that disagree: the 1946 map letters 66 kV, the 1958 map
 * 132 kV, and neither says from when. The row shows one and is marked. A
 * section whose claim keeps its entries apart words its own rows, so this one
 * writes them all, as store's data does.
 */
const tarrowDace = add(null, "Tarrow to Dace", "Tarrow", "Dace", {
  grid: "G-4",
})
const said = (value, editionId) => ({
  id: `c-e-00${serial}-voltage-${yearOf(editionId)}`,
  value,
  state: "accepted",
  foundBy: "cite",
  acceptedBy: "Sample Person",
  acceptedAt: "2026-11-20",
  replaced: [],
  citations: [
    {
      ...mapSource(editionId, "grid ref. G-4", "states"),
      quote: `"${value.toUpperCase().replace("KV", "KV.")}"`,
    },
  ],
})
const voltageEntries = [said("132 kV", "ed-1958"), said("66 kV", "ed-1946")]
Object.assign(claimOf(tarrowDace, "Voltage"), {
  value: "132 kV",
  citations: voltageEntries.flatMap((entry) => entry.citations),
  entries: voltageEntries,
  notice: "Sources disagree: 132 kV and 66 kV, and not both say when.",
})
const unknownRow = (attribute) => ({
  attribute,
  value: null,
  citations: [],
  proposals: [],
})
tarrowDace.claims.unshift(unknownRow("Owner"), unknownRow("Operator"))
tarrowDace.claims.splice(
  tarrowDace.claims.findIndex((c) => c.attribute === "Geometry"),
  0,
  {
    attribute: "Build date",
    value: "In service by 1941",
    citations: claimOf(tarrowDace, "Status").citations,
    proposals: [],
  }
)

const network = {
  version: 2,
  name: "Northgate network",
  network: "electric",
  editions,
  pipelines,
  sections,
  proposedPaths: [],
  notes: [],
  agentThread: [],
}

const out = resolve(
  import.meta.dirname,
  "../public/fixtures/sample-electric.json"
)
writeFileSync(out, JSON.stringify(network, null, 2) + "\n")
console.log(
  `Wrote ${out}: ${pipelines.length} lines, ${sections.length} sections.`
)
