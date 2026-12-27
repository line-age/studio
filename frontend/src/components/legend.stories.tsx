import type { Meta, StoryObj } from "@storybook/react-vite"

import { Legend } from "./legend"

/** Under a done line that coloured the map (Figma Legend, `8:881`). */
const meta = {
  title: "Studio/Agent/Chat/Legend",
  component: Legend,
  parameters: { width: "chat" },
} satisfies Meta<typeof Legend>

export default meta
type Story = StoryObj<typeof meta>

/** By first seen, one colour per edition. */
export const ByEdition: Story = {
  name: "By edition",
  args: {
    keys: [
      { colour: "var(--color-map-line)", label: "1929" },
      { colour: "var(--color-state-cited)", label: "1931" },
      { colour: "var(--color-state-unknown)", label: "1937" },
    ],
  },
}
