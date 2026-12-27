import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { ValueList } from "./value-list"

const meta = {
  title: "Studio/Details/ValueList",
  component: ValueList,
  decorators: [
    (Story) => (
      <div className="w-80 bg-background p-3">
        <Story />
      </div>
    ),
  ],
  args: {
    label: "Diameter",
    known: [
      { value: "8 in", count: 9 },
      { value: "16 in", count: 1 },
    ],
    unknown: 11,
  },
} satisfies Meta<typeof ValueList>

export default meta
type Story = StoryObj<typeof meta>

/** Each value with its count, Unknown last. */
export const Values: Story = {
  play: async ({ canvas }) => {
    const lines = canvas.getAllByRole("listitem").map((li) => li.textContent)
    await expect(lines).toEqual([
      "8 in 9 sections",
      "16 in 1 section",
      "Unknown 11 sections",
    ])
  },
}

/** More than eight values: a press shows the rest. */
export const ManyValues: Story = {
  name: "Many values",
  args: {
    known: Array.from({ length: 11 }, (_, i) => ({
      value: `${30 - i} in`,
      count: 1,
    })),
    unknown: 0,
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByText("20 in")).toBeNull()
    await userEvent.click(
      canvas.getByRole("button", { name: "Show 3 more values" })
    )
    await expect(canvas.getByText("20 in")).toBeVisible()
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
