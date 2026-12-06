import type { Meta, StoryObj } from "@storybook/react-vite"

import { ListCell } from "./list-cell"
import { StatusLabel } from "./status-label"

/**
 * One cell of the list when it is wide enough to be a table. The same cells
 * make the column heads, so heads and cells line up.
 */
const meta = {
  title: "Parts/ListCell",
  component: ListCell,
  args: { column: "code", children: "P-0012" },
  parameters: { width: "fit" },
} satisfies Meta<typeof ListCell>

export default meta
type Story = StoryObj<typeof meta>

/** A code, in mono. */
export const Code: Story = { args: { className: "type-ui-mono-xs" } }

/** Every column kind on one row, as the table lays them out. */
export const EveryColumn: Story = {
  name: "Every column",
  render: () => (
    <div className="flex items-center gap-2">
      <ListCell column="code" className="type-ui-mono-xs">
        P-0012
      </ListCell>
      <ListCell column="sections">12</ListCell>
      <ListCell column="attribute">
        <StatusLabel status="unknown">4 Unknown</StatusLabel>
      </ListCell>
      <ListCell column="attribute">
        <StatusLabel status="cited">Cited</StatusLabel>
      </ListCell>
      <ListCell column="progress">4/6 done</ListCell>
    </div>
  ),
}

/** A value longer than its column is cut, so the columns stay in line. */
export const LongValueCut: Story = {
  name: "Long value cut",
  args: { column: "code", children: "P-0012-NORTH-EXTENSION" },
}
