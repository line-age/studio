import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { EditionsPanel } from "./editions-panel"

/**
 * The dark half of the sign-in page (Figma `EditionsPanel`, `433:16225`):
 * three invented map sheets on which a network grows, and the Tight Line
 * credit. Decoration only, hidden from assistive technology; hidden on
 * narrow screens.
 */
const meta = {
  title: "Sign in/EditionsPanel",
  component: EditionsPanel,
  parameters: { width: "chat" },
  decorators: [
    (Story) => (
      <div className="flex h-125">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EditionsPanel>

export default meta
type Story = StoryObj<typeof meta>

/** The three sheets, 1929, 1947 and 1965, and the credit below. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const drawing = canvasElement.querySelector('[aria-hidden="true"]')
    await expect(drawing).toHaveTextContent("1965")
  },
}
