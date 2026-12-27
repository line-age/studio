import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { controlled } from "@/test/controlled"

import { FilterField } from "./filter-field"
import { ValueMenu } from "./value-menu"

type Args = Parameters<typeof ValueMenu>[0]

/** The values a row picks among (Figma ValueMenu, `13:1171`). */
const meta = {
  title: "Studio/Table/ValueMenu",
  component: ValueMenu,
  decorators: [
    controlled<Args>("onChange", (_, values: string[]) => ({ chosen: values })),
  ],
  args: {
    trigger: <FilterField>Choose</FilterField>,
    noun: "owners",
    options: [
      { value: "Harlow Gas Co.", label: "Harlow Gas Co.", count: 6 },
      { value: "Dunmere Fuel Co.", label: "Dunmere Fuel Co.", count: 3 },
      { value: "Ashby Pipe Line Co.", label: "Ashby Pipe Line Co.", count: 2 },
    ],
    unknown: 4,
    chosen: [],
    unknownChosen: false,
    onChange: fn(),
    onUnknown: fn(),
  },
} satisfies Meta<typeof ValueMenu>

export default meta
type Story = StoryObj<typeof meta>

/** Open: each value with its count, Unknown last; ticking picks one. */
export const Open: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Choose" }))
    await expect(
      await screen.findByRole("searchbox", { name: "Search owners" })
    ).toHaveAttribute("placeholder", "Search 3 owners")
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Dunmere Fuel Co." })
    )
    await expect(args.onChange).toHaveBeenCalledWith(["Dunmere Fuel Co."])
    await waitFor(() => expect(screen.getByText("Unknown")).toBeVisible())
  },
}
