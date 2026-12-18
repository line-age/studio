type TableCode = typeof import("./studio-table")

let code: Promise<TableCode> | undefined
let loaded: TableCode | undefined

export function loadSectionTable(): Promise<TableCode> {
  code ??= import("./studio-table").then((m) => (loaded = m))
  return code
}

export const loadedSectionTable = () => loaded
