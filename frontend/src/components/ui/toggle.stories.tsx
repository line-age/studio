import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"
import { controlled } from "@/test/controlled"

import { Toggle } from "./toggle"

/**
 * shadcn's Toggle, base-nova (Figma `ToolButton`, `81:514`). Pressed is a
 * light blue tint, a deliberate departure from shadcn's grey.
 */
const meta = {
  title: "Buttons/Toggle",
  component: Toggle,
  args: {
    "aria-label": "Lasso",
    pressed: false,
    onPressedChange: fn(),
    children: <Icon name="tool-lasso" />,
  },
  decorators: [
    // Controlled: a press stays.
    controlled<ComponentProps<typeof Toggle>>(
      "onPressedChange",
      (_current, pressed: boolean) => ({ pressed })
    ),
  ],
  parameters: { width: "fit" },
} satisfies Meta<typeof Toggle>

export default meta
type Story = StoryObj<typeof meta>

/** Not pressed. */
export const Off: Story = {}

/** Pressed: the blue tint. */
export const Pressed: Story = {
  args: { pressed: true },
}

/** A click presses it and reports it. */
export const Pressing: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const toggle = canvas.getByRole("button", { name: "Lasso" })
    await userEvent.click(toggle)
    await expect(toggle).toHaveAttribute("aria-pressed", "true")
    await expect(args.onPressedChange).toHaveBeenCalledOnce()
  },
}

/** Both variants at every size, off and pressed. */
export const EveryVariantAndSize: Story = {
  name: "Every variant and size",
  render: (args) => (
    <div className="flex flex-col gap-2">
      {(["default", "outline"] as const).map((variant) => (
        <div key={variant} className="flex items-center gap-2">
          {(["sm", "default", "lg"] as const).map((size) => (
            <Toggle
              key={size}
              {...args}
              variant={variant}
              size={size}
              aria-label={`${variant} ${size}`}
            >
              <Icon name="tool-lasso" />
            </Toggle>
          ))}
          <Toggle
            {...args}
            variant={variant}
            pressed
            aria-label={`${variant} pressed`}
          >
            <Icon name="tool-lasso" />
          </Toggle>
        </div>
      ))}
    </div>
  ),
}

/** With words. */
export const WithText: Story = {
  name: "With text",
  args: {
    "aria-label": undefined,
    children: (
      <>
        <Icon name="in-view" data-icon="inline-start" />
        List follows the map
      </>
    ),
  },
}

/** Disabled. */
export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Lasso" })).toBeDisabled()
  },
}
