import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ReactNode } from "react"
import { expect, fn } from "storybook/test"

import { IconButton } from "@/components/icon-button"
import { Icon } from "@/components/icons/icon"
import { RemoveButton } from "@/components/remove-button"

import { Button } from "./button"
import { Toggle } from "./toggle"
import { ToggleGroup, ToggleGroupItem } from "./toggle-group"

/**
 * Every kind of button side by side, with when to use it, to choose from and
 * to see that they agree. Each kind's own states are in its own entry.
 */
const meta = {
  title: "Buttons/All buttons",
  parameters: { width: "map" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const press = fn()

const KINDS: { name: string; use: string; button: ReactNode }[] = [
  {
    name: "Primary",
    use: "The one action a card or a window is there for",
    button: <Button onClick={press}>Save</Button>,
  },
  {
    name: "Outline",
    use: "The other actions beside it",
    button: <Button variant="outline">Change</Button>,
  },
  {
    name: "Secondary",
    use: "A quiet action on a white ground",
    button: <Button variant="secondary">Show all</Button>,
  },
  {
    name: "Ghost",
    use: "Actions in a bar or a heading",
    button: <Button variant="ghost">Filter</Button>,
  },
  {
    name: "Ghost, on",
    use: "Its thing is open",
    button: (
      <Button variant="ghost" aria-pressed>
        Table
      </Button>
    ),
  },
  {
    name: "Destructive",
    use: "Removing, and nothing else",
    button: <Button variant="destructive">Remove</Button>,
  },
  {
    name: "Link",
    use: "Goes somewhere",
    button: <Button variant="link">Open page</Button>,
  },
  {
    name: "With an icon",
    use: "The icon helps to find it",
    button: (
      <Button variant="outline">
        <Icon name="plus" data-icon="inline-start" />
        Make pipeline
      </Button>
    ),
  },
  {
    name: "Icon only",
    use: "A known icon; its name is its tooltip",
    button: (
      <IconButton label="Search a place">
        <Icon name="search" />
      </IconButton>
    ),
  },
  {
    name: "Icon tile",
    use: "An icon on a panel's heading",
    button: (
      <IconButton label="Help" kind="tile">
        <Icon name="help" />
      </IconButton>
    ),
  },
  {
    name: "Remove",
    use: "Takes one thing off",
    button: <RemoveButton label="Remove the Owner filter" size="md" />,
  },
  {
    name: "Toggle",
    use: "On or off, one tool",
    button: (
      <Toggle aria-label="Lasso" defaultPressed>
        <Icon name="tool-lasso" />
      </Toggle>
    ),
  },
  {
    name: "Toggle group",
    use: "One of a few, always in sight",
    button: (
      <ToggleGroup aria-label="Units" defaultValue={["mi"]}>
        <ToggleGroupItem value="mi">Miles</ToggleGroupItem>
        <ToggleGroupItem value="km">Kilometres</ToggleGroupItem>
      </ToggleGroup>
    ),
  },
  {
    name: "Disabled",
    use: "Cannot be pressed yet",
    button: <Button disabled>Save</Button>,
  },
]

/** Every kind, with what it is for. */
export const EveryKind: Story = {
  name: "Every kind",
  render: () => (
    <dl className="grid grid-cols-[max-content_max-content_1fr] items-center gap-x-6 gap-y-3 type-label">
      {KINDS.map(({ name, use, button }) => (
        <div key={name} className="contents">
          <dt className="text-strong-foreground">{name}</dt>
          <dd>{button}</dd>
          <dd className="text-muted-foreground">{use}</dd>
        </div>
      ))}
    </dl>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getAllByRole("button", { name: "Save" })[0])
    await expect(press).toHaveBeenCalled()
  },
}
