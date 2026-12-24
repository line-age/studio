import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { TableFooter } from "./table-footer"

/** The table's footer (Figma TableFooter, `6:410`): one figure a column. */
const meta = {
  title: "Studio/Table/TableFooter",
  component: TableFooter,
  decorators: [
    (Story) => (
      <table className="table-fixed border-separate border-spacing-0">
        <colgroup>
          <col style={{ width: 32 }} />
          <col style={{ width: 214 }} />
          <col style={{ width: 116 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 128 }} />
          <col style={{ width: 110 }} />
        </colgroup>
        <Story />
      </table>
    ),
  ],
  args: {
    sums: [
      { id: "name", text: "5 sections" },
      { id: "code", text: null },
      {
        id: "owner",
        fact: "Owner",
        unknown: 2,
        onShowUnknown: fn(),
      },
      { id: "first_seen", text: "1931 to 1947" },
      { id: "length", text: "Sum: 164 km" },
    ],
  },
} satisfies Meta<typeof TableFooter>

export default meta
type Story = StoryObj<typeof meta>

/** The count once, nothing under Code, Unknown under a fact, a range, a sum. */
export const Default: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.getByText("5 sections")).toBeVisible()
    await expect(canvas.getByText("Sum: 164 km")).toBeVisible()
    await userEvent.click(
      canvas.getByRole("button", {
        name: /^2 Unknown ?, show only the 2 sections whose Owner is Unknown$/,
      })
    )
    const owner = args.sums[2]
    if (!("onShowUnknown" in owner)) throw new Error("not a fact's sum")
    await expect(owner.onShowUnknown).toHaveBeenCalled()
  },
}

/** No section is Unknown on the fact: nothing to act on, nothing shown. */
export const NoneUnknown: Story = {
  name: "None Unknown",
  args: {
    sums: [
      { id: "name", text: "5 sections" },
      { id: "code", text: null },
      { id: "owner", fact: "Owner", unknown: 0, onShowUnknown: fn() },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}

export const InNoPipeline: Story = {
  name: "In no pipeline",
  args: {
    sums: [
      {
        id: "pipeline",
        fact: "Pipeline",
        none: "In no pipeline",
        unknown: 5,
        onShowUnknown: fn(),
      },
    ],
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", {
        name: /^5 in no pipeline ?, show only the 5 sections in no pipeline$/,
      })
    ).toBeVisible()
  },
}
