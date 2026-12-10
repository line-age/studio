import { readdirSync, readFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"

/*
 * The files under src/, read from disk for checks that list them or read
 * them as text. Not through import.meta.glob: that would make every file
 * look used to the dead code check (knip), and hide the ones that are not.
 */

const SRC = resolve(__dirname, "..")

/** Every file under src/ (or under one of its folders), relative to src/. */
export function sourceFiles(folder = ""): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name)
      return entry.isDirectory() ? walk(path) : [relative(SRC, path)]
    })
  return walk(join(SRC, folder))
}

/** A file under src/, as text. */
export function readSource(file: string): string {
  return readFileSync(join(SRC, file), "utf8")
}
