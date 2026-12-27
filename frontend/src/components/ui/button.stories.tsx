import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"

import { Button } from "./button"

/**
 * shadcn's Button, base-nova, in the redesign's look (Figma Button, `3:59`):
 * 24 high, 12 medium. The redesign's kinds are outline, ghost, ghost on
 * (`aria-pressed`) and primary (`default`); `tile` is an icon on a panel
 * heading. Hover and pressed are CSS states, seen by pointing in the story.
 */
const meta = {
  title: "Buttons/Button",
  component: Button,
  args: { children: "Save", onClick: fn() },
  parameters: { width: "fit" },
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>

const VARIANTS = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
  "tile",
] as const
const SIZES = ["xs", "sm", "default", "lg"] as const

/** The default button; a press calls `onClick`. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save" }))
    await expect(args.onClick).toHaveBeenCalledOnce()
  },
}

/** Ghost on: a toggle whose thing is open (`aria-pressed`). */
export const GhostOn: Story = {
  name: "Ghost on",
  args: { variant: "ghost", "aria-pressed": true, children: "Table" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Table" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
  },
}

/** Every variant at every text size, as the Figma component set lays them out. */
export const EveryVariantAndSize: Story = {
  name: "Every variant and size",
  render: () => (
    <table className="border-separate border-spacing-2 type-ui-sm">
      <thead>
        <tr>
          <td />
          {SIZES.map((size) => (
            <th
              key={size}
              className="text-left font-normal text-muted-foreground"
            >
              {size}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {VARIANTS.map((variant) => (
          <tr key={variant}>
            <th className="text-left font-normal text-muted-foreground">
              {variant}
            </th>
            {SIZES.map((size) => (
              <td key={size}>
                <Button variant={variant} size={size}>
                  Save
                </Button>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ),
}

/** Icon-only buttons at each size; each has a spoken name. */
export const IconOnly: Story = {
  name: "Icon only",
  render: () => (
    <div className="flex items-center gap-2">
      {(["icon-xs", "icon-sm", "icon", "icon-lg"] as const).map((size) => (
        <Button key={size} variant="ghost" size={size} aria-label="Help">
          <Icon name="help" />
        </Button>
      ))}
    </div>
  ),
}

/** With an icon before the words. */
export const WithIcon: Story = {
  name: "With icon",
  args: {
    children: (
      <>
        <Icon name="plus" data-icon="inline-start" />
        Make pipeline
      </>
    ),
  },
}

/** Disabled: faded and takes no press. */
export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole("button", { name: "Save" })).toBeDisabled()
    await expect(args.onClick).not.toHaveBeenCalled()
  },
}

/** Keyboard focus shows the ring. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await expect(canvas.getByRole("button", { name: "Save" })).toHaveFocus()
  },
}
