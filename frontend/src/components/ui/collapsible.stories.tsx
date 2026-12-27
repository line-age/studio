import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./collapsible"

/**
 * shadcn's Collapsible, base-nova. Studio folds the Agent's steps and "Used n
 * sources" with it (Figma section 13, `260:10851`).
 */
const meta = {
  title: "Layout/Collapsible",
  component: Collapsible,
  args: { onOpenChange: fn() },
  render: (args) => (
    <Collapsible {...args}>
      <CollapsibleTrigger className="group flex items-center gap-1 type-ui-sm text-muted-foreground hover:text-foreground">
        Used 3 sources
        <Icon
          name="chevron-right"
          className="transition-transform group-aria-expanded:rotate-90"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-2 flex flex-col gap-1 type-ui-sm">
          <li>Example Gazette, vol. 32 no. 3, p. 41</li>
          <li>Example Trunk Lines map, 1931 edition</li>
          <li>Invented Gas Review, March 1932</li>
        </ul>
      </CollapsibleContent>
    </Collapsible>
  ),
} satisfies Meta<typeof Collapsible>

export default meta
type Story = StoryObj<typeof meta>

/** Folded: only the line that opens it. */
export const Folded: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Used 3 sources" })
    ).toHaveAttribute("aria-expanded", "false")
  },
}

/** A click opens it and lists what it held. */
export const Opened: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Used 3 sources" })
    )
    await expect(
      await canvas.findByText("Example Trunk Lines map, 1931 edition")
    ).toBeVisible()
    await expect(args.onOpenChange).toHaveBeenCalled()
  },
}
