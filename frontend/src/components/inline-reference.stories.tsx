import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { InlineReference } from "./inline-reference"
const meta = {
  title: "Studio/Agent/Chat/InlineReference",
  component: InlineReference,
  parameters: { width: "fit" },
  args: {
    icon: "section",
    name: "Alder to Birch",
    onPress: fn(),
    onPoint: fn(),
  },
} satisfies Meta<typeof InlineReference>

export default meta
type Story = StoryObj<typeof meta>
export const Section: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const pill = canvas.getByRole("button", { name: "Alder to Birch" })
    await userEvent.hover(pill)
    await expect(args.onPoint).toHaveBeenLastCalledWith(true)
    await userEvent.click(pill)
    await expect(args.onPress).toHaveBeenCalledOnce()
    await userEvent.unhover(pill)
    await expect(args.onPoint).toHaveBeenCalledWith(false)
  },
}
export const Pipeline: Story = {
  args: { icon: "branch", name: "Harlow trunk" },
}
export const InASentence: Story = {
  name: "In a sentence",
  parameters: { width: "chat" },
  render: (args) => (
    <p className="type-ui-sm leading-6">
      Different: owner, Harlow Gas Company for <InlineReference {...args} /> and
      Tolland Gas Company for{" "}
      <InlineReference {...args} name="Birch to Orrin" />
    </p>
  ),
}
export const Keyboard: Story = {
  play: async ({ userEvent, args }) => {
    await userEvent.tab()
    await expect(args.onPoint).toHaveBeenLastCalledWith(true)
  },
}
