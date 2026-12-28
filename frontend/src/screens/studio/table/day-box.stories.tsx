import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { controlled } from "@/test/controlled"

import { DayBox } from "./day-box"

/** One end of a filter row's range of days. */
const meta = {
  title: "Studio/Table/DayBox",
  component: DayBox,
  args: { label: "Created from", value: null, onChange: fn() },
  decorators: [controlled("onChange", (_, value: string) => ({ value }))],
} satisfies Meta<typeof DayBox>

export default meta
type Story = StoryObj<typeof meta>

/** Nothing chosen yet: it says what to do. */
export const Empty: Story = {}

/** A day chosen, in words. */
export const Chosen: Story = { args: { value: "2026-11-13" } }

/** The range cannot be true. */
export const Invalid: Story = { args: { value: "2026-11-13", invalid: true } }

/** A day picked in the calendar: the calendar closes and the box says it. */
export const Picked: Story = {
  args: { value: "2026-11-13" },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /^Created from/ }))
    await userEvent.click(
      await screen.findByRole("button", { name: /November 20th, 2026/ })
    )
    await expect(args.onChange).toHaveBeenCalledWith("2026-11-20")
    await waitFor(() => expect(screen.queryByRole("grid")).toBeNull())
    await expect(
      canvas.getByRole("button", { name: "Created from: 20 Nov 2026" })
    ).toBeVisible()
  },
}
