import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

const count = Number(process.argv[2] ?? 10000)
if (!Number.isInteger(count) || count < 1) {
  console.error("usage: pnpm fixtures:large [sections]")
  process.exit(1)
}

const root = resolve(import.meta.dirname, "..")
const sample = JSON.parse(
  readFileSync(resolve(root, "public/fixtures/sample.json"), "utf8")
)

const shifted = (coordinates, dx, dy) =>
  Array.isArray(coordinates[0])
    ? coordinates.map((c) => shifted(c, dx, dy))
    : [coordinates[0] + dx, coordinates[1] + dy]

const copyOf = (section, k) => {
  const text = JSON.stringify(section)
    .split(section.id)
    .join(`${section.id}-${k}`)
    .split(`"${section.code}"`)
    .join(`"${section.code}-${k}"`)
  const copy = JSON.parse(text)
  const dx = ((k % 40) - 20) * 0.35
  const dy = (Math.floor(k / 40) - 3) * 0.35
  copy.geometry.coordinates = shifted(copy.geometry.coordinates, dx, dy)
  if (copy.name) copy.name = `${copy.name} ${k}`
  return copy
}

const sections = []
for (let k = 0; sections.length < count; k++) {
  for (const section of sample.sections) {
    if (sections.length === count) break
    sections.push(k === 0 ? section : copyOf(section, k))
  }
}

const out = resolve(root, `public/fixtures/large/sections-${count}.json`)
mkdirSync(resolve(root, "public/fixtures/large"), { recursive: true })
writeFileSync(out, JSON.stringify({ ...sample, sections }))
console.log(`${sections.length} invented sections: ${out}`)
