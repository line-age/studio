import type { Meta, StoryObj } from "@storybook/react-vite"

import { Marker } from "./marker"

/** A quiet line in the conversation (Figma `Marker`, `81:332`). */
const meta = {
  title: "Parts/Marker",
  component: Marker,
  args: { children: "The Agent is still answering. Your message waits here." },
  parameters: { width: "chat" },
} satisfies Meta<typeof Marker>

export default meta
type Story = StoryObj<typeof meta>

/** A status line, such as a message waiting. */
export const Status: Story = {}

/** A date separator, centred between two rules. */
export const Separator: Story = {
  args: { children: "Today", separator: true },
}
