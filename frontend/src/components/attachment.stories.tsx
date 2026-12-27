import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Attachment } from "./attachment"

/** What a question is about, attached to the message (Figma `Attachment`, `81:359`). */
const meta = {
  title: "Studio/Agent/Chat/Attachment",
  component: Attachment,
  args: { title: "Harlow to Brecken", meta: "Section S-0149" },
  parameters: { width: "chat" },
} satisfies Meta<typeof Attachment>

export default meta
type Story = StoryObj<typeof meta>

/** Sent: a section, with nothing to remove. */
export const Sent: Story = {}

/** A pipeline, drawn with its own icon. */
export const Pipeline: Story = {
  args: { icon: "line", title: "North line", meta: "Pipeline, 6 sections" },
}

/** Not sent yet: a remove button takes it off. */
export const Removable: Story = {
  args: { onRemove: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Remove Harlow to Brecken" })
    )
    await expect(args.onRemove).toHaveBeenCalledOnce()
  },
}

/** A long name is cut, not wrapped. */
export const LongTitle: Story = {
  name: "Long title",
  args: {
    title: "Wexley Junction to Adair Compressor Station No. 4",
    meta: "Section S-0233",
    className: "max-w-64",
  },
}
