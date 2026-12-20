import { use, type ComponentProps } from "react"

import type { SectionTable } from "./section-table"
import { loadSectionTable, loadedSectionTable } from "./table-code"

export function LazySectionTable(props: ComponentProps<typeof SectionTable>) {
  const { SectionTable: Table } =
    loadedSectionTable() ?? use(loadSectionTable())
  return <Table {...props} />
}
