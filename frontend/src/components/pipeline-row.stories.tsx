import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { Badge } from "./ui/badge"
import { ListCell } from "./list-cell"
import { PipelineRow } from "./pipeline-row"
import { StatusBadge } from "./status-badge"
import { StatusLabel } from "./status-label"
import { StatusShareBar } from "./status-share-bar"

/**
 * One row of the left list (Figma `PipelineRow`, `61:185`): a pipeline, or a
 * group of sections in no pipeline. A flush row with a divider; its sections
 * are listed on the right, never under it.
 */
const meta = {
  title: "Parts/PipelineRow",
  component: PipelineRow,
  args: {
    role: "treeitem",
    "aria-level": 1,
    "aria-selected": false,
    name: "North line",
    progress: "4/6 done",
    checkLabel: "Select North line",
  },
  decorators: [
    (Story) => (
      <div role="tree" aria-label="Pipelines">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PipelineRow>

export default meta
type Story = StoryObj<typeof meta>

/** A pipeline with its progress. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("treeitem")).toHaveTextContent(
      "North line4/6 done"
    )
  },
}

/** Selected: the light blue row and its tick. */
export const Selected: Story = {
  args: { selected: true, "aria-selected": true },
}

/** Some of its sections selected: the box shows a dash. */
export const PartlySelected: Story = {
  name: "Partly selected",
  args: { selected: true, "aria-selected": true, checked: "indeterminate" },
}

/** Reached by ticking the box: the row is added to the selection. */
export const Ticked: Story = {
  args: { onCheck: fn() },
  decorators: [
    controlled<ComponentProps<typeof PipelineRow>>("onCheck", (current) => ({
      selected: !current.selected,
      "aria-selected": !current.selected,
    })),
  ],
  play: async ({ canvas, userEvent, args }) => {
    const box = canvas.getByRole("checkbox", { name: "Select North line" })
    await userEvent.click(box)
    await expect(args.onCheck).toHaveBeenCalledOnce()
    await expect(box).toBeChecked()
  },
}

/** A pipeline with claims of its own opens to them with the chevron. */
export const Expandable: Story = {
  args: {
    expanded: false,
    onToggle: fn(),
    toggleLabel: "Claims about North line",
  },
  decorators: [
    controlled<ComponentProps<typeof PipelineRow>>("onToggle", (current) => ({
      expanded: !current.expanded,
    })),
  ],
  play: async ({ canvas, userEvent, args }) => {
    const chevron = canvas.getByRole("button", {
      name: "Claims about North line",
    })
    await expect(chevron).toHaveAttribute("aria-expanded", "false")
    await userEvent.click(chevron)
    await expect(args.onToggle).toHaveBeenCalledOnce()
    await expect(chevron).toHaveAttribute("aria-expanded", "true")
  },
}

/** No source names it: the orange Unknown name, its code beside it, so two such rows differ. */
export const UnknownName: Story = {
  name: "Unknown name",
  args: {
    name: (
      <span className="flex min-w-0 items-baseline gap-1.5">
        <StatusLabel status="unknown">Unknown name</StatusLabel>
        <span className="truncate type-ui-mono-xs text-muted-foreground">
          P-0031
        </span>
      </span>
    ),
    checkLabel: "Select P-0031",
  },
}

/**
 * Selected, with state colours on the fill: Unknown, the code and the
 * progress all stay at AA, which axe checks (plan 008, 4.1).
 */
export const SelectedUnknownName: Story = {
  name: "Selected, unknown name",
  args: { ...UnknownName.args, selected: true, "aria-selected": true },
}

/** A selected pipeline that is cited throughout, its word in green. */
export const SelectedCited: Story = {
  name: "Selected, cited",
  args: {
    selected: true,
    "aria-selected": true,
    status: <StatusLabel status="cited">Cited</StatusLabel>,
  },
}

/** Proposed by a tool: the purple word and the best score. */
export const Proposed: Story = {
  args: {
    name: "Calder line",
    progress: "0.82",
    status: <Badge variant="ai">Proposed</Badge>,
  },
}

/** Sections in no pipeline, grouped by the edition first to show them. */
export const FirstShownGroup: Story = {
  name: "First shown group",
  args: { name: "1929 edition", progress: "14 sections" },
}

/** A long name is cut; its full text is in the title. */
export const LongNameCut: Story = {
  name: "Long name cut",
  args: {
    name: "Wexley Junction to Adair Compressor Station No. 4 Extension",
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByTitle(
        "Wexley Junction to Adair Compressor Station No. 4 Extension"
      )
    ).toBeVisible()
  },
}

/** Widened to a table: cells, then the split by status and its word. */
export const AsATableRow: Story = {
  name: "As a table row",
  // Token question for Figma: the In progress badge is 4.32:1, under AA 4.5.
  parameters: { width: "fit", a11y: { test: "todo" } },
  args: {
    className: "w-200",
    cells: (
      <>
        <ListCell column="code" className="type-ui-mono-xs">
          P-0012
        </ListCell>
        <ListCell column="sections">6</ListCell>
        <ListCell column="attribute">
          <StatusLabel status="unknown">2 Unknown</StatusLabel>
        </ListCell>
      </>
    ),
    progress: <ListCell column="progress">4/6 done</ListCell>,
    statusWide: true,
    status: (
      <>
        <StatusShareBar
          className="w-24"
          counts={{
            "not-started": 1,
            "in-progress": 1,
            sufficient: 0,
            done: 4,
          }}
        />
        <StatusBadge status="in-progress" />
      </>
    ),
  },
}
