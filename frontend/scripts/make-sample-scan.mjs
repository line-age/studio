/*
 * Writes public/fixtures/scans/: a small, invented map scan for the natural
 * gas sample, as Web Mercator tiles, and the index that lists it. It stands
 * for the invented 1937 map the sample's sections cite, and is drawn from the
 * sample's own lines; nothing comes from a real map. Run with
 * `pnpm fixtures:sample`, after sample.json is made; the output is committed.
 *
 * One line is printed away from its trace on purpose: Hask to Sorrel, whose
 * two middle points were traced on the wrong side of it. That gives editing a
 * section's shape something to put right.
 *
 * The tiles are 16-colour PNGs, written here with Node's zlib alone.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { crc32, deflateSync } from "node:zlib"

const TILE = 256
const MIN_ZOOM = 5
const MAX_ZOOM = 10
/** The edges of the sheet: west, south, east, north. */
const BOUNDS = [-98.7, 35.6, -95.6, 37.05]
/** Widths on the sheet, in degrees of longitude. */
const LINE_WIDTH = 0.009
const RULE_WIDTH = 0.003
const TOWN_RADIUS = 0.012

const EDITION = "ed-1937"
const IDENTIFIER = "invented-scan-1937.tif"

/** Lines printed elsewhere than they were traced, by section. */
const PRINTED = {
  "Hask to Sorrel": [
    [-98.0, 36.92],
    [-97.765, 36.88],
    [-97.535, 36.915],
    [-97.3, 36.88],
  ],
}

const fixtures = resolve(import.meta.dirname, "../public/fixtures")
const sample = JSON.parse(
  readFileSync(resolve(fixtures, "sample.json"), "utf8")
)

/** A point as a fraction of the Web Mercator world, from its top left. */
const project = ([lon, lat]) => [
  (lon + 180) / 360,
  0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI),
]
const segmentsOf = (line) =>
  line.slice(1).map((point, i) => [project(line[i]), project(point)])

const lines = sample.sections
  .filter((section) => section.editionIds.includes(EDITION))
  .map((section) => PRINTED[section.name] ?? section.geometry.coordinates)

const [west, south, east, north] = BOUNDS
const [left, top] = project([west, north])
const [right, bottom] = project([east, south])

/** Every half degree across the sheet, and the frame around it. */
const halves = (from, to) => {
  const out = []
  for (let n = Math.ceil(from * 2) / 2; n < to; n += 0.5) out.push(n)
  return out
}
const rules = [
  ...halves(west, east).map((lon) => [
    [lon, south],
    [lon, north],
  ]),
  ...halves(south, north).map((lat) => [
    [west, lat],
    [east, lat],
  ]),
]
const frame = [
  [west, south],
  [west, north],
  [east, north],
  [east, south],
  [west, south],
]

/** What is printed: segments (a town is one of no length), width and darkness. */
const prints = [
  { segments: rules.flatMap(segmentsOf), width: RULE_WIDTH, ink: 0.3 },
  { segments: segmentsOf(frame), width: LINE_WIDTH, ink: 0.6 },
  { segments: lines.flatMap(segmentsOf), width: LINE_WIDTH, ink: 1 },
  {
    segments: lines
      .flatMap((line) => [line[0], line[line.length - 1]])
      .map((end) => [project(end), project(end)]),
    width: TOWN_RADIUS * 2,
    ink: 1,
  },
]

function distance(x, y, [[x1, y1], [x2, y2]]) {
  const dx = x2 - x1
  const dy = y2 - y1
  const length = dx * dx + dy * dy
  const along = length === 0 ? 0 : ((x - x1) * dx + (y - y1) * dy) / length
  const t = Math.min(1, Math.max(0, along))
  return Math.hypot(x - x1 - dx * t, y - y1 - dy * t)
}

/** Colour 0 is clear, for outside the sheet; 1 to 15 run from paper to ink. */
const PAPER = [240, 232, 212]
const INK = [62, 48, 38]
const SHADES = 15
const palette = Buffer.from([
  ...[0, 0, 0],
  ...Array.from({ length: SHADES }, (_, i) =>
    PAPER.map((paper, c) =>
      Math.round(paper + ((INK[c] - paper) * i) / (SHADES - 1))
    )
  ).flat(),
])

/** One tile's pixels, a colour each. */
function draw(z, column, row) {
  const world = TILE * 2 ** z
  const reach = (width) => Math.max(0.5, (width / 360 / 2) * world)
  const near = prints.map(({ segments, width, ink }) => {
    const half = reach(width)
    const pad = (half + 1) / world
    const x1 = column / 2 ** z - pad
    const y1 = row / 2 ** z - pad
    const x2 = (column + 1) / 2 ** z + pad
    const y2 = (row + 1) / 2 ** z + pad
    return {
      ink,
      half,
      segments: segments.filter(
        ([a, b]) =>
          Math.max(a[0], b[0]) >= x1 &&
          Math.min(a[0], b[0]) <= x2 &&
          Math.max(a[1], b[1]) >= y1 &&
          Math.min(a[1], b[1]) <= y2
      ),
    }
  })
  return Array.from({ length: TILE * TILE }, (_, i) => {
    const x = (column * TILE + (i % TILE) + 0.5) / world
    const y = (row * TILE + Math.floor(i / TILE) + 0.5) / world
    if (x < left || x > right || y < top || y > bottom) return 0
    let dark = 0
    for (const { segments, half, ink } of near)
      for (const segment of segments) {
        const cover = half + 0.5 - distance(x, y, segment) * world
        dark = Math.max(dark, ink * Math.min(1, Math.max(0, cover)))
      }
    return 1 + Math.round(dark * (SHADES - 1))
  })
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

/** A PNG of 4 bits a pixel, so two pixels a byte, each row led by filter 0. */
function png(pixels) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(TILE, 0)
  header.writeUInt32BE(TILE, 4)
  header.set([4, 3, 0, 0, 0], 8)
  const stride = TILE / 2 + 1
  const rows = Buffer.alloc(stride * TILE)
  pixels.forEach((colour, i) => {
    const x = i % TILE
    const at = Math.floor(i / TILE) * stride + 1 + (x >> 1)
    rows[at] |= x % 2 === 0 ? colour << 4 : colour
  })
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("PLTE", palette),
    chunk("tRNS", Buffer.from([0])),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

const out = resolve(fixtures, "scans")
rmSync(out, { recursive: true, force: true })
let count = 0
let bytes = 0
for (let z = MIN_ZOOM; z <= MAX_ZOOM; z += 1) {
  const n = 2 ** z
  for (let x = Math.floor(left * n); x <= Math.floor(right * n); x += 1) {
    const folder = resolve(out, "sample-1937", String(z), String(x))
    mkdirSync(folder, { recursive: true })
    for (let y = Math.floor(top * n); y <= Math.floor(bottom * n); y += 1) {
      const tile = png(draw(z, x, y))
      writeFileSync(resolve(folder, `${y}.png`), tile)
      count += 1
      bytes += tile.length
    }
  }
}

const index = {
  version: 1,
  scans: [
    {
      identifier: IDENTIFIER,
      tiles: "/fixtures/scans/sample-1937/{z}/{x}/{y}.png",
      bounds: BOUNDS,
      minzoom: MIN_ZOOM,
      maxzoom: MAX_ZOOM,
    },
  ],
}
writeFileSync(resolve(out, "index.json"), `${JSON.stringify(index, null, 2)}\n`)
console.log(`wrote ${out}: ${count} tiles, ${Math.round(bytes / 1024)} KB`)
