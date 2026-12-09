import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { Disclosure } from "./disclosure"

/**
 * The chevron that opens a row under it (Figma: the chevron of `TreeItem`,
 * `61:223`, and of the list row). Shared by PipelineRow and TreeItem.
 */
const meta = {
  title: "Parts/Disclosure",
  component: Disclosure,
  args: { expanded: false, onToggle: fn() },
} satisfies Meta<typeof Disclosure>

export default meta
type Story = StoryObj<typeof meta>
type Args = NonNullable<Story["args"]>

/** Closed: points right. */
export const Closed: Story = {}

/** Reached by a click: open, pointing down. */
export const Open: Story = {
  decorators: [
    controlled<Args>("onToggle", (current) => ({
      expanded: !current.expanded,
    })),
  ],
  play: async ({ canvasElement, userEvent, args }) => {
    await userEvent.click(canvasElement.querySelector("span[aria-hidden]")!)
    await expect(args.onToggle).toHaveBeenCalledOnce()
  },
}
