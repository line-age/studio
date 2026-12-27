import type { Meta, StoryObj } from "@storybook/react-vite"

import { Kbd, KbdGroup } from "./kbd"

/** shadcn's Kbd, base-nova (Figma `Kbd`, `58:3`). A key to press. */
const meta = {
  title: "Labels/Kbd",
  component: Kbd,
  args: { children: "Tab" },
  parameters: {
    width: "fit",
    // Token question for Figma: `muted-foreground` on `muted` at 12px is
    // under AA 4.5:1.
    a11y: { test: "todo" },
  },
} satisfies Meta<typeof Kbd>

export default meta
type Story = StoryObj<typeof meta>

/** One key. */
export const Default: Story = {}

/** A short cut of two keys, as a group. */
export const Group: Story = {
  render: () => (
    <KbdGroup>
      <Kbd>⌘</Kbd>
      <Kbd>K</Kbd>
    </KbdGroup>
  ),
}

/** In a sentence, as the map's hint reads. */
export const InText: Story = {
  name: "In text",
  render: () => (
    <p className="type-ui-sm text-muted-foreground">
      Hold <Kbd>Cmd</Kbd> to select several
    </p>
  ),
}
