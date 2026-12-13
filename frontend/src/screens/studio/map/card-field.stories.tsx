import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { CardField } from "./card-field"

/** One attribute on the section card (Figma CardField, `6:170`). */
const meta = {
  title: "Studio/Map/CardField",
  component: CardField,
  args: { label: "Owner", value: "Harlow Gas Company" },
  decorators: [
    (Story) => (
      <dl className="w-card">
        <Story />
      </dl>
    ),
  ],
} satisfies Meta<typeof CardField>

export default meta
type Story = StoryObj<typeof meta>

/** A value as it reads now. */
export const Value: Story = {}

/** A value that names a thing: a link to it. */
export const Link: Story = {
  args: { label: "Pipeline", value: "Harlow to Dunmere trunk", onOpen: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Harlow to Dunmere trunk" })
    )
    await expect(args.onOpen).toHaveBeenCalled()
  },
}

/** Nothing cited: the orange word, never a blank. */
export const Unknown: Story = {
  args: { label: "Operator", value: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
  },
}
