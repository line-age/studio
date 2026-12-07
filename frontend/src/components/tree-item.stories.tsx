import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { StatusLabel } from "./status-label"
import { TreeItem } from "./tree-item"

/**
 * One section in the tree on the right (Figma `TreeItem`, `61:223`). It opens
 * to its claims; the box adds it to the selection.
 */
const meta = {
  title: "Parts/TreeItem",
  component: TreeItem,
  args: {
    role: "treeitem",
    "aria-level": 1,
    "aria-expanded": false,
    "aria-selected": false,
    name: "Alder to Birch",
    code: "S-0149",
    trailing: "2/3 cited",
    expanded: false,
    onToggle: fn(),
    toggleLabel: "Claims of Alder to Birch",
    checkLabel: "Select Alder to Birch",
  },
  parameters: { width: "panel-right" },
  decorators: [
    (Story) => (
      <div role="tree" aria-label="Sections">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TreeItem>

export default meta
type Story = StoryObj<typeof meta>
type Args = NonNullable<Story["args"]>

/** A closed section with its name, code and progress. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("treeitem")).toHaveTextContent(
      "Alder to BirchS-01492/3 cited"
    )
  },
}

/** Reached by the chevron: open to its claims. */
export const Expanded: Story = {
  decorators: [
    controlled<Args>("onToggle", (current) => ({
      expanded: !current.expanded,
      "aria-expanded": !current.expanded,
    })),
  ],
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Claims of Alder to Birch" })
    )
    await expect(args.onToggle).toHaveBeenCalledOnce()
    await expect(canvas.getByRole("treeitem")).toHaveAttribute(
      "aria-expanded",
      "true"
    )
  },
}

/** The section being read: the selected background. */
export const Selected: Story = {
  args: { selected: true, "aria-selected": true },
  // Token question for Figma: muted-foreground on selected is 2.77:1, under
  // AA 4.5 for the code and progress. Reported, not failed.
  parameters: { a11y: { test: "todo" } },
}

/** Reached by ticking its box: part of the selection. */
export const Ticked: Story = {
  args: { onCheck: fn() },
  decorators: [
    controlled<Args>("onCheck", (current) => ({
      checked: !current.checked,
    })),
  ],
  play: async ({ canvas, userEvent, args }) => {
    const box = canvas.getByRole("checkbox", { name: "Select Alder to Birch" })
    await userEvent.click(box)
    await expect(args.onCheck).toHaveBeenCalledOnce()
    await expect(box).toBeChecked()
  },
}

/** What an open right-click menu acts on. */
export const MenuTarget: Story = {
  name: "Menu target",
  args: { menuTarget: true },
  // Token question for Figma: muted-foreground on accent is 3.68:1, under AA
  // 4.5 for the code and progress. Reported, not failed.
  parameters: { a11y: { test: "todo" } },
}

/** No name: the code stands as the name, and Unknown claims are counted in words. */
export const NoName: Story = {
  name: "No name",
  args: {
    name: "S-0150",
    code: null,
    trailing: <StatusLabel status="unknown">2 Unknown</StatusLabel>,
  },
}

/** Left out by a filter but kept for its pipeline: dimmed. */
export const Dimmed: Story = {
  args: { className: "opacity-50" },
  // Dimmed on purpose (a section a filter leaves out, kept for its pipeline):
  // at half opacity no text meets AA. A question for the owner, not failed.
  parameters: { a11y: { test: "todo" } },
}

/** A long name is cut; the code and progress keep their room. */
export const LongNameCut: Story = {
  name: "Long name cut",
  args: { name: "Wexley Junction to Adair Compressor Station No. 4" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByTitle("Wexley Junction to Adair Compressor Station No. 4")
    ).toBeVisible()
  },
}
