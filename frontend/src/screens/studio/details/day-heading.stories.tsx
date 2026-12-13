import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { DayHeading } from "./day-heading"

/** The day over a group of changes in History (Figma DayHeading, `8:587`). */
const meta = {
  title: "Studio/Details/DayHeading",
  component: DayHeading,
  args: { day: "Today" },
} satisfies Meta<typeof DayHeading>

export default meta
type Story = StoryObj<typeof meta>

/** Today's changes. */
export const Today: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Today"
    )
  },
}

/** An earlier day reads as a date. */
export const EarlierDay: Story = {
  name: "Earlier day",
  args: { day: "28 Nov 2026" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("28 Nov 2026")).toBeVisible()
  },
}
