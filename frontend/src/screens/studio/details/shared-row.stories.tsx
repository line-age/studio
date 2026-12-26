import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor } from "storybook/test"

import { SharedRow } from "./shared-row"

const meta = {
  title: "Studio/Details/SharedRow",
  component: SharedRow,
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
      { value: "16 in", count: 7 },
      { value: "6 in", count: 5 },
    ],
    unknown: 11,
  },
} satisfies Meta<typeof SharedRow>

export default meta
type Story = StoryObj<typeof meta>

/** Pressed: every value with its count, Unknown last. */
export const Opens: Story = {
  play: async ({ canvas, userEvent }) => {
    const row = canvas.getByRole("button", {
      name: "Diameter 8 in +2 11 Unknown",
    })
    await expect(canvas.queryByRole("list")).toBeNull()
    await userEvent.click(row)
    await waitFor(() => expect(canvas.getByText("16 in")).toBeVisible())
    const lines = canvas.getAllByRole("listitem").map((li) => li.textContent)
    await expect(lines).toEqual([
      "8 in 9 sections",
      "16 in 7 sections",
      "6 in 5 sections",
      "Unknown 11 sections",
    ])
  },
}

/** A long value stays on its line; opened, it is said whole. */
export const LongValue: Story = {
  name: "Long value",
  args: {
    label: "Owner",
    known: [
      {
        value: "Harlow Gas Company and the Dunmere Fuel Corporation",
        count: 4,
      },
      { value: "Alder Gas Co.", count: 1 },
    ],
  },
  play: async ({ canvas }) => {
    const row = canvas.getByRole("button", { name: /^Owner/ })
    await expect(row.getBoundingClientRect().height).toBeLessThan(30)
    await expect(canvas.getByText("+1")).toBeVisible()
  },
}

/** More than eight values: the rest are counted. */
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
    await userEvent.click(canvas.getByRole("button"))
    await waitFor(() => expect(canvas.getByText("3 more values")).toBeVisible())
  },
}

/** A range said in place of the most common value. */
export const Range: Story = {
  args: {
    label: "First seen",
    says: "1931 to 1937",
    known: [
      { value: "1931 edition", count: 6 },
      { value: "1937 edition", count: 2 },
    ],
    unknown: 0,
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "First seen 1931 to 1937" })
    ).toBeVisible()
  },
}

/** No section has a value: Unknown, and nothing to open. */
export const AllUnknown: Story = {
  name: "All Unknown",
  args: { known: [], unknown: 5 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
