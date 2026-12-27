import type { Meta, StoryObj } from "@storybook/react-vite"

import { Pin } from "./pin"

/** A numbered note pin (Figma `Pin`, `81:369`). Notes are off the screen for now. */
const meta = {
  title: "Studio/Agent/Cards/Pin",
  component: Pin,
  args: { number: 3 },
  parameters: { width: "fit" },
} satisfies Meta<typeof Pin>

export default meta
type Story = StoryObj<typeof meta>

/** The pin as it sits on the map and beside a note. */
export const Default: Story = {}

/** Selected: a heavier ring. */
export const Selected: Story = { args: { selected: true } }

/** Two digits still fit. */
export const TwoDigits: Story = { name: "Two digits", args: { number: 12 } }
