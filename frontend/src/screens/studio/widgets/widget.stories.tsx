import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect, fn, waitFor } from "storybook/test"

import type { WidgetSpec } from "@/data/agent/widget-spec"

import { Widget, type WidgetState } from "./widget"
import { WidgetBlocks } from "./widget-blocks"
import {
  BY_EDITION,
  CHANGES,
  COLOUR_A_SET,
  COLOUR_BY,
  CONTEXT,
  FACT_HISTORY,
  FILTER,
  HELP_STEPS,
  HOW_MUCH_KNOWN,
  JOURNALS,
  LONG_TABLE,
  OWNED_BY,
  PER_DIAMETER,
  PER_STATE,
  PLACES,
  SECTION_FACTS,
  UNDESIGNED,
} from "@/test/widget-examples"
import { settled } from "@/test/settled"

/**
 * A widget as a tool's answer, with its blocks working: removing a
 * condition, ticking a place, choosing in the head and Undo change the
 * widget in place, as the chat will.
 */
function Live({
  spec,
  start = "ready",
  arrive = false,
}: {
  spec: WidgetSpec
  start?: WidgetState
  arrive?: boolean
}) {
  const [state, setState] = useState<WidgetState>(start)
  const [blocks, setBlocks] = useState(spec.blocks)
  const [meta, setMeta] = useState(spec.meta)
  return (
    <Widget
      spec={{ ...spec, meta }}
      state={state}
      arrive={arrive}
      onUndo={() => setState("folded")}
      onAction={fn()}
      onMeta={(option) =>
        setMeta((m) => (m?.kind === "switch" ? { ...m, chosen: option } : m))
      }
    >
      <WidgetBlocks
        blocks={blocks}
        arrive={arrive}
        asTable={meta?.kind === "switch" && meta.chosen === "Table"}
        onPickGroup={fn()}
        onRemoveCondition={(index) =>
          setBlocks((bs) =>
            bs.map((b) =>
              b.kind === "conditions"
                ? {
                    ...b,
                    conditions: b.conditions.filter((_, i) => i !== index),
                    // Invented: a condition fewer lets more sections pass.
                    shown: Math.min(b.of, b.shown * 3),
                  }
                : b
            )
          )
        }
        onAddCondition={fn()}
        onUnknown={(kept) =>
          setBlocks((bs) =>
            bs.map((b) =>
              b.kind === "conditions"
                ? { ...b, unknown: kept ? "kept" : "left out" }
                : b
            )
          )
        }
        onShowAll={fn()}
        onTick={(id, ticked) =>
          setBlocks((bs) =>
            bs.map((b) =>
              b.kind === "ticks"
                ? {
                    ...b,
                    items: b.items.map((it) =>
                      it.id === id ? { ...it, ticked } : it
                    ),
                  }
                : b
            )
          )
        }
        onRemoveTerm={fn()}
        onRemoveContext={(id) =>
          setBlocks((bs) =>
            bs.map((b) =>
              b.kind === "context"
                ? { ...b, things: b.things.filter((t) => t.id !== id) }
                : b
            )
          )
        }
        onPick={fn()}
        onColour={(colour) =>
          setBlocks((bs) =>
            bs.map((b) => (b.kind === "set-colour" ? { ...b, colour } : b))
          )
        }
        onFade={(fade) =>
          setBlocks((bs) =>
            bs.map((b) => (b.kind === "set-colour" ? { ...b, fade } : b))
          )
        }
      />
    </Widget>
  )
}

/**
 * The Agent's widgets (Figma "One shell, nine blocks" `115:1700`; the tools
 * `121:101`). One shell; the tool names its blocks and Studio draws them.
 * All data is invented.
 */
const meta = {
  title: "Studio/Agent/Widgets/Widget",
  component: Widget,
  parameters: { width: "chat" },
  args: { spec: FILTER },
} satisfies Meta<typeof Widget>

export default meta
type Story = StoryObj<typeof meta>

/** A filter: remove a condition and the count follows; Undo folds it to one line. */
export const Filter: Story = {
  render: () => <Live spec={FILTER} />,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("23 of 2,324")).toBeVisible()
    await expect(canvas.getByText(/^23 sections · 412 km/)).toBeVisible()
    await userEvent.click(
      canvas.getByRole("button", { name: "Remove Owner is Unknown" })
    )
    await expect(
      canvas.queryByRole("button", { name: "Remove Owner is Unknown" })
    ).toBeNull()
    await expect(canvas.getByText(/^69 sections/)).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Undo" }))
    // The one line fades in.
    await waitFor(() =>
      expect(canvas.getByText("Filter · undone")).toBeVisible()
    )
  },
}

/** Not decided by the owner: the Unknown switch in a filter. */
export const FilterUnknownSwitch: Story = {
  name: "Filter, Unknown switch (not decided)",
  render: () => (
    <Live
      spec={{
        ...FILTER,
        blocks: [
          FILTER.blocks[0].kind === "conditions"
            ? { ...FILTER.blocks[0], unknown: "kept" }
            : FILTER.blocks[0],
        ],
      }}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    const unknown = canvas.getByRole("switch", {
      name: "Keep sections whose value is Unknown",
    })
    await expect(unknown).toBeChecked()
    await userEvent.click(unknown)
    await expect(unknown).not.toBeChecked()
  },
}

/** Colour by a fact: the head's switch chooses the fact; Unknown keeps its orange. */
export const ColourBy: Story = {
  name: "Colour by",
  render: () => <Live spec={COLOUR_BY} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Diameter" }))
    await expect(
      canvas.getByRole("radio", { name: "Diameter" })
    ).toHaveAttribute("aria-checked", "true")
    // The new legend fades in: checked at rest, not halfway.
    await settled(canvasElement)
  },
}

/** Not decided by the owner: one set in a colour of its own. */
export const ColourASet: Story = {
  name: "Colour a set (not decided)",
  render: () => <Live spec={COLOUR_A_SET} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Slate" }))
    await expect(canvas.getByRole("radio", { name: "Slate" })).toHaveAttribute(
      "aria-checked",
      "true"
    )
  },
}

/** Read store: one section's facts, Unknown as the word. */
export const ReadASection: Story = {
  name: "Read a section",
  render: () => <Live spec={SECTION_FACTS} />,
  play: async ({ canvas }) => {
    // Two rows, and the Unknown of the count under them.
    await expect(canvas.getAllByText("Unknown")).toHaveLength(3)
  },
}

/** Read store: a short list as a table, with Select and Show all. */
export const ReadAList: Story = {
  name: "Read a list",
  render: () => <Live spec={OWNED_BY} />,
}

/** Over eight rows the table stops at eight and ends in Show all. */
export const LongTable: Story = {
  name: "Long table",
  render: () => <Live spec={LONG_TABLE} />,
  play: async ({ canvas }) => {
    // The head, eight rows, the summary line.
    await expect(canvas.getAllByRole("row")).toHaveLength(10)
    await expect(
      canvas.getByRole("button", { name: "Show all 12" })
    ).toBeVisible()
  },
}

/** Data activity: who changed one fact, and what holds now. */
export const DataActivity: Story = {
  name: "Data activity",
  render: () => <Live spec={FACT_HISTORY} />,
}

/** The context sent with the next question; map view and editions not decided. */
export const ContextForThisChat: Story = {
  name: "Context for this chat (view and editions not decided)",
  render: () => <Live spec={CONTEXT} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Take off Map view" })
    )
    await expect(canvas.queryByText("Around Tulsa")).toBeNull()
  },
}

/** Places along the line to search with; ticking changes what is used. */
export const PlacesAlongTheLine: Story = {
  name: "Places along the line",
  render: () => <Live spec={PLACES} />,
  play: async ({ canvas, userEvent }) => {
    const cedar = canvas.getByRole("checkbox", { name: /Cedar County/ })
    await expect(cedar).not.toBeChecked()
    await userEvent.click(cedar)
    await expect(cedar).toBeChecked()
  },
}

/** What the journals say: the words searched for and the best passages. */
export const Journals: Story = {
  render: () => <Live spec={JOURNALS} />,
}

/** Help's steps. */
export const HelpSteps: Story = {
  name: "Help steps",
  render: () => <Live spec={HELP_STEPS} />,
}

/** The tool still runs: the tile holds the mark, the body waits. */
export const Loading: Story = {
  render: () => <Live spec={FILTER} start="loading" />,
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("region", { name: "Filter" })
    ).toHaveAttribute("aria-busy", "true")
    await expect(canvas.queryByRole("button", { name: "Undo" })).toBeNull()
  },
}

/** Undo puts the view back and the widget folds to one line. */
export const Undone: Story = {
  render: () => <Live spec={FILTER} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Undo" }))
    // The folded line fades in (150 ms).
    await waitFor(() =>
      expect(canvas.getByText("Filter · undone")).toBeVisible()
    )
    await expect(canvas.queryByRole("region", { name: "Filter" })).toBeNull()
  },
}

/** Read again after a reload: no Undo, since it lived in its visit only. */
export const Past: Story = {
  render: () => <Live spec={FILTER} start="past" />,
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: "Undo" })).toBeNull()
    await expect(
      canvas.getByRole("button", { name: "Select 23" })
    ).toBeVisible()
  },
}

/** Compare groups, upright; Unknown its own orange bar, last. Table reads the same numbers. */
export const BarsUp: Story = {
  name: "Bars, upright",
  render: () => <Live spec={PER_DIAMETER} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Table" }))
    // The table fades in: checked at rest, not halfway.
    await settled(canvasElement)
    const rows = canvas.getAllByRole("row")
    await expect(rows).toHaveLength(9)
    await expect(rows[7]).toHaveTextContent("Unknown412")
    await expect(rows[8]).toHaveTextContent("7 groupsSum: 2,324")
  },
}

/**
 * Chart to Table and back: the thumb slides, the new view fades in and the
 * frame glides to its height (150 ms). It ends on the chart as it was.
 */
export const ChartTableAndBack: Story = {
  name: "Chart, table and back",
  render: () => <Live spec={PER_STATE} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Table" }))
    await expect(canvas.getByRole("radio", { name: "Table" })).toBeChecked()
    // The table fades in over 150 ms.
    await waitFor(() => expect(canvas.getByRole("table")).toBeVisible())
    await userEvent.click(canvas.getByRole("radio", { name: "Chart" }))
    await expect(canvas.getByRole("radio", { name: "Chart" })).toBeChecked()
    await expect(canvas.queryByRole("table")).toBeNull()
    await waitFor(() =>
      expect(canvas.getAllByRole("button", { name: /km$/ })).toHaveLength(7)
    )
    await settled(canvasElement)
  },
}

/** Compare groups, lying down: a click on a bar picks its sections. */
export const BarsAcross: Story = {
  name: "Bars, across",
  render: () => <Live spec={PER_STATE} />,
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("button", { name: /km$/ })).toHaveLength(7)
    await expect(
      canvas.getByRole("button", { name: "Unknown 220 km" })
    ).toBeVisible()
    await expect(
      canvas.getByRole("button", { name: "2 others 440 km" })
    ).toBeVisible()
  },
}

/** Change over time, stacked; Unknown the top band. */
export const AreaOverTime: Story = {
  name: "Area over time",
  render: () => <Live spec={BY_EDITION} />,
}

/** Parts of one whole; each state colour with its word. */
export const Donut: Story = {
  render: () => <Live spec={HOW_MUCH_KNOWN} />,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByTestId("donut-middle")).toHaveTextContent(
      "cited · 71%"
    )
    await userEvent.hover(canvas.getByRole("button", { name: /Unknown/ }))
    await expect(canvas.getByTestId("donut-middle")).toHaveTextContent(
      "unknown · 18%"
    )
  },
}

/** Data activity: claims a day and who made them, two charts in one widget. */
export const Changes: Story = {
  render: () => <Live spec={CHANGES} />,
}

/** Data nobody designed for: eleven groups fold to seven bars, Unknown kept. */
export const DataNobodyDesignedFor: Story = {
  name: "Data nobody designed for",
  render: () => <Live spec={UNDESIGNED} />,
  play: async ({ canvas }) => {
    await expect(
      canvas.getAllByRole("button", { name: /Sections$/ })
    ).toHaveLength(7)
    await expect(
      canvas.getByRole("button", { name: /^6 others/ })
    ).toBeVisible()
  },
}

/**
 * Arriving (Figma `114:1422`): the frame rises in, rows follow 30 ms apart,
 * bars grow, the foot comes last; all within 400 ms. Reload the story to see
 * it again; under reduced motion a plain fade.
 */
export const Arriving: Story = {
  render: () => <Live spec={PER_STATE} arrive />,
  play: async ({ canvas }) => {
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Select 214" })).toBeVisible()
    )
  },
}
