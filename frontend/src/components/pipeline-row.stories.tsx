import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { StatusWord } from "@/components/status-word"

import { PipelineRow } from "./pipeline-row"

const actions = (
  <>
    <IconButton label="Zoom to" className="size-6">
      <Icon name="focus" className="size-3.75" />
    </IconButton>
    <IconButton label="Hide on map" className="size-6">
      <Icon name="eye-off" className="size-3.75" />
    </IconButton>
    <IconButton label="More for Castell lateral" className="size-6">
      <Icon name="more" className="size-3.75" />
    </IconButton>
  </>
)

/** One pipeline in the left list (Figma PipelineRow, `4:172`). */
const meta = {
  title: "Studio/List/PipelineRow",
  component: PipelineRow,
  args: {
    name: "Castell lateral",
    count: 5,
    onClick: fn(),
    actions,
  },
} satisfies Meta<typeof PipelineRow>

export default meta
type Story = StoryObj<typeof meta>

/** At rest: the line, the name, the count. */
export const Default: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: /Castell lateral/ })
    )
    await expect(args.onClick).toHaveBeenCalled()
  },
}

/** Focus in the row: its actions take the count's place, each named. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await expect(canvas.getByRole("button", { name: "Zoom to" })).toBeVisible()
    await expect(canvas.getByText("5")).not.toBeVisible()
  },
}

/** The set the centre shows: on the blue tint, the name strong. */
export const Current: Story = {
  args: { name: "Harlow to Dunmere trunk", current: true },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: /Harlow to Dunmere trunk/ })
    ).toHaveAttribute("aria-current", "true")
  },
}

/** No source names it: the Unknown mark in the name's place. */
export const UnknownName: Story = {
  name: "Unknown name",
  args: {
    name: <StatusWord kind="unknown">Unknown name</StatusWord>,
    count: 2,
  },
}

/** Hidden on the map: a crossed eye and a grey name; it stays in the list. */
export const Hidden: Story = {
  args: { name: "Orrin field gathering", count: 7, hidden: true },
  // Token question for Figma: the redesign's text/off is under 3:1 on white.
  parameters: { a11y: { test: "todo" } },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: "Hidden on the map" })
    ).toBeVisible()
  },
}

/** Given a colour on the map: a small circle of it before the name. */
export const Coloured: Story = {
  args: { name: "Harlow lateral", colour: "#0d9488" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: /Harlow lateral/ })
    ).toBeVisible()
  },
}

/** Coloured by the chat: its circle takes the chat's colour, a token, while it is on. */
export const ColouredByTheChat: Story = {
  name: "Coloured by the chat",
  args: { name: "Harlow lateral", colour: "var(--state-rejected)" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: /Harlow lateral/ })
    ).toBeVisible()
  },
}
