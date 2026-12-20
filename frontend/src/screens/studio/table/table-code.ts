type TableCode = typeof import("./section-table")

let code: Promise<TableCode> | undefined
let loaded: TableCode | undefined

export function loadSectionTable(): Promise<TableCode> {
  code ??= import("./section-table").then(
    (m) => (loaded = m),
    (error: unknown) => {
      code = undefined
      throw error
    }
  )
  return code
}

export const loadedSectionTable = () => loaded
