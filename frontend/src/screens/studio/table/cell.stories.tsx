import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Cell } from "./cell"

/** One cell of the table (Figma Cell, `6:336`). */
const meta = {
  title: "Studio/Table/Cell",
  component: Cell,
  decorators: [
    (Story) => (
      <table className="w-40 table-fixed">
        <tbody>
          <tr>
            <Story />
          </tr>
        </tbody>
      </table>
    ),
  ],
  args: { value: "Harlow Gas Company" },
} satisfies Meta<typeof Cell>

export default meta
type Story = StoryObj<typeof meta>

/** A value, cut short when it does not fit. */
export const Text: Story = {}

/** The section's name: strong, and a click goes to it. */
export const Name: Story = {
  args: {
    kind: "name",
    value: "Harlow yard to Harlow",
    label: "Go to Harlow yard to Harlow on the map",
    onClick: fn(),
  },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"))
    await expect(args.onClick).toHaveBeenCalled()
  },
}

/** No source says it: the orange word, never a blank. */
export const Unknown: Story = {
  args: { value: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
  },
}

/** The row's number, small and muted. */
export const Index: Story = { args: { kind: "index", value: "3" } }

/** A proposal waits on the fact: "Proposed" after the value. */
export const Proposed: Story = {
  args: { proposals: 1 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Proposed")).toBeVisible()
  },
}
