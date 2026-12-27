import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Icon, type IconName } from "./icon"

/** Every icon, in the order of the set. */
const ICON_NAMES = [
  "menu",
  "plus",
  "minus",
  "close",
  "check",
  "chevron-right",
  "chevron-left",
  "chevron-up",
  "stop",
  "history",
  "chevron-down",
  "calendar",
  "search",
  "filter",
  "undo",
  "redo",
  "eye",
  "eye-off",
  "section",
  "line",
  "table",
  "ask",
  "tool-select",
  "tool-lasso",
  "tool-vertex",
  "tool-draw",
  "tool-split",
  "bookmark",
  "edit-geometry",
  "comment",
  "measure",
  "section-card",
  "dock",
  "source",
  "scan",
  "link",
  "north",
  "warning",
  "copy",
  "arrow-up",
  "arrow-left",
  "layers",
  "in-view",
  "tour",
  "help",
  "panel-left",
  "panel-right",
  "rows",
  "focus",
  "pencil",
  "sign-out",
  "more",
  "columns",
  "sort-asc",
  "sort-desc",
  "branch",
  "map",
  "arrow-right",
  "collapse-left",
  "chart",
  "pin",
  "colour",
  "column-add",
  "gap",
  "label",
  "card",
  "journal",
] as const satisfies readonly IconName[]

// An icon added to the set and not listed here fails the type check.
type Unlisted = Exclude<IconName, (typeof ICON_NAMES)[number]>
const everyIconListed: [Unlisted] extends [never] ? true : false = true
void everyIconListed

/** Our own icon set, as on Figma's Icons page (`14:2`): 18 grid, 1.5 stroke. */
const meta = {
  title: "Foundations/Icon",
  component: Icon,
  args: { name: "section" },
  parameters: { width: "chat" },
} satisfies Meta<typeof Icon>

export default meta
type Story = StoryObj<typeof meta>

/** One icon at its default 16 px, in the text colour. */
export const Default: Story = {}

/** Every icon with its name. */
export const EveryIcon: Story = {
  name: "Every icon",
  render: () => (
    <ul className="grid grid-cols-4 gap-2">
      {ICON_NAMES.map((name) => (
        <li
          key={name}
          className="flex flex-col items-center gap-1.5 rounded-md border p-2 type-ui-xs text-muted-foreground"
        >
          <Icon name={name} className="size-5 text-foreground" />
          {name}
        </li>
      ))}
    </ul>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(
      ICON_NAMES.length
    )
  },
}
