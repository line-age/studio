import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect, fn } from "storybook/test"

import type { WidgetSpec } from "@/data/agent/widget-spec"

import { Widget, type WidgetState } from "./widget"
import { WidgetBlocks } from "./widget-blocks"
import {
  COLOUR_A_SET,
  COLOUR_BY,
  CONTEXT,
  FACT_HISTORY,
  FILTER,
  HELP_STEPS,
  JOURNALS,
  LONG_TABLE,
  OWNED_BY,
  PLACES,
  SECTION_FACTS,
} from "@/test/widget-examples"

/**
 * A widget as a tool's answer, with its blocks working: removing a
 * condition, ticking a place, choosing in the head and Undo change the
 * widget in place, as the chat will.
 */
function Live({
  spec,
  start = "ready",
}: {
  spec: WidgetSpec
  start?: WidgetState
}) {
  const [state, setState] = useState<WidgetState>(start)
  const [blocks, setBlocks] = useState(spec.blocks)
  const [meta, setMeta] = useState(spec.meta)
  return (
    <Widget
      spec={{ ...spec, meta }}
      state={state}
      onUndo={() => setState("folded")}
      onAction={fn()}
      onMeta={(option) =>
        setMeta((m) => (m?.kind === "switch" ? { ...m, chosen: option } : m))
      }
    >
      <WidgetBlocks
        blocks={blocks}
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

/** A filter: remove a condition and the count follows. */
export const Filter: Story = {
  render: () => <Live spec={FILTER} />,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(/23 of 2,324 sections/)).toBeVisible()
    await userEvent.click(
      canvas.getByRole("button", { name: "Remove Owner is Unknown" })
    )
    await expect(
      canvas.queryByRole("button", { name: "Remove Owner is Unknown" })
    ).toBeNull()
    await expect(canvas.getByText(/69 of 2,324 sections/)).toBeVisible()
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
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Diameter" }))
    await expect(
      canvas.getByRole("radio", { name: "Diameter" })
    ).toHaveAttribute("aria-checked", "true")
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
    await expect(canvas.getAllByText("Unknown")).toHaveLength(2)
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
    await expect(canvas.getAllByRole("row")).toHaveLength(9)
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
    await expect(canvas.getByText("Filter · undone")).toBeVisible()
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
