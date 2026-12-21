import { use, type ComponentProps } from "react"

import type { StudioTable } from "./studio-table"
import { loadSectionTable, loadedSectionTable } from "./table-code"

export function LazySectionTable(props: ComponentProps<typeof StudioTable>) {
  const { StudioTable: Table } = loadedSectionTable() ?? use(loadSectionTable())
  return <Table {...props} />
}
