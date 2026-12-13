import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { ListGroup } from "./list-group"

/** The folding Pipelines heading of the left list (Figma GroupLabel, `4:123`). */
const meta = {
  title: "Studio/List/ListGroup",
  component: ListGroup,
  args: {
    label: "Pipelines",
    count: 19,
    open: true,
    onToggle: fn(),
    controls: "pipelines",
  },
  // What it folds, so `aria-controls` names an element on the page.
  decorators: [
    (Story) => (
      <div>
        <Story />
        <ul id="pipelines">
          <li>North line</li>
        </ul>
      </div>
    ),
  ],
} satisfies Meta<typeof ListGroup>

export default meta
type Story = StoryObj<typeof meta>

/** Open: the rows under it show. */
export const Open: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: /Pipelines/ })
    ).toHaveAttribute("aria-expanded", "true")
  },
}

/** Folded by a press: the chevron turns and the rows hide. */
export const Folding: Story = {
  decorators: [controlled("onToggle", (current) => ({ open: !current.open }))],
  play: async ({ canvas, userEvent }) => {
    const heading = canvas.getByRole("button", { name: /Pipelines/ })
    await userEvent.click(heading)
    await expect(heading).toHaveAttribute("aria-expanded", "false")
  },
}
