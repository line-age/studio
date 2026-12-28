import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { ChangeLines } from "./change-lines"

/** What a value typed for several sections changes (Figma ChangeLine, `690:7334`). */
const meta = {
  title: "Studio/Details/ChangeLines",
  component: ChangeLines,
  decorators: [
    (Story) => (
      <div className="w-60 bg-background p-3">
        <Story />
      </div>
    ),
  ],
  args: {
    to: "12 in",
    known: [
      { value: "8 in", count: 2 },
      { value: "10 in", count: 1 },
    ],
    unknown: 9,
  },
} satisfies Meta<typeof ChangeLines>

export default meta
type Story = StoryObj<typeof meta>

/** Some have a value: a line each, Unknown first, and the old ones are kept. */
export const SomeHaveAValue: Story = {
  name: "Some have a value",
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3)
    await expect(canvas.getByText("9 sections")).toBeVisible()
    await expect(canvas.getByText("The earlier values are kept.")).toBeVisible()
  },
}

/** Every one is Unknown: one line, and nothing earlier to keep. */
export const EveryOneUnknown: Story = {
  name: "Every one Unknown",
  args: { known: [], unknown: 12 },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(1)
    await expect(canvas.queryByText("The earlier values are kept.")).toBeNull()
  },
}

/** A fact that holds several values: the new one joins those there. */
export const Adds: Story = {
  args: {
    to: "Dunmere Gas",
    known: [{ value: "Harlow Gas", count: 12 }],
    unknown: 0,
    adds: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Harlow Gas, Dunmere Gas")).toBeVisible()
  },
}

/** Many different values: six lines, then the rest together. */
export const ManyValues: Story = {
  name: "Many values",
  args: {
    known: Array.from({ length: 10 }, (_, i) => ({
      value: `${i + 14} in`,
      count: 1,
    })),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(8)
    await expect(canvas.getByText("4 more values")).toBeVisible()
  },
}
