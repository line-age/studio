import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { TableFooter } from "./table-footer"

/** The table's footer (Figma TableFooter, `6:410`): one summary a column. */
const meta = {
  title: "Studio/Table/TableFooter",
  component: TableFooter,
  decorators: [
    (Story) => (
      <table className="table-fixed">
        <colgroup>
          <col style={{ width: 32 }} />
          <col style={{ width: 214 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 100 }} />
        </colgroup>
        <Story />
      </table>
    ),
  ],
  args: {
    sums: [
      { id: "name", text: "Unique values: 5" },
      { id: "owner", text: "Unknown: 1" },
      { id: "length", text: "Sum: 164 km" },
    ],
  },
} satisfies Meta<typeof TableFooter>

export default meta
type Story = StoryObj<typeof meta>

/** Unique values, Unknown and a sum, each under its column. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Sum: 164 km")).toBeVisible()
  },
}
