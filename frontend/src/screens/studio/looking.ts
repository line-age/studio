import type { SizeFact } from "@/data/network-words"
import type { Looking } from "@/data/question"
import type { Network } from "@/data/schema"

import { rowState } from "@/data/derive"

import { filtersInForce, type FilterState } from "./filters"
import { factWords, rowWords } from "./table/filter-facts"
import type { ChatView, StudioState } from "./studio-store"

/**
 * What the screen shows, for the Agent, with a question (plan 2026-12-06-004):
 * counts and words, never a section's id. A tracer's name is shown on the
 * screen and goes nowhere else, so that filter is told without the name.
 */
/** A chosen pipeline with neither name nor code. */
const UNNAMED = "a pipeline" // words: sent to the Agent, which reads natural gas's words

export function lookingOf(
  state: FilterState &
    Pick<
      StudioState,
      "query" | "selection" | "chosen" | "group" | "hiddenPipelines"
    > & {
      /** Only which selection the chat made, and by which rule. */
      chatView: Pick<ChatView, "selection" | "rule"> | null
    },
  network: Pick<Network, "editions"> & {
    pipelines: readonly { id: string; code: string; name: string | null }[]
  },
  size: SizeFact | null
): Looking {
  const editions = new Map(network.editions.map((e) => [e.id, e.label]))
  const pipelines = new Map(
    network.pipelines.map((p) => [p.id, p.name ?? p.code])
  )
  const made = state.chatView
  const query = state.query.trim()
  const chosen = state.chosen
  const hidden = [...state.hiddenPipelines].flatMap((id) => {
    const name = pipelines.get(id)
    return name === undefined ? [] : [name]
  })
  return {
    selected: state.selection.size,
    ...(made && made.selection === state.selection && made.rule
      ? { selected_by: made.rule }
      : {}),
    chosen:
      chosen.kind === "all"
        ? "All sections"
        : chosen.kind === "unplaced"
          ? "Unplaced"
          : (pipelines.get(chosen.id) ?? UNNAMED),
    ...(state.group ? { grouped_by: factWords(state.group) } : {}),
    ...(hidden.length > 0 ? { hidden } : {}),
    filters: [
      ...filtersInForce(state).map(
        (filter) =>
          filter.chip(state, {
            editionLabel: (id) => editions.get(id) ?? id,
            tracerName: () => "a person chosen in Studio",
            size,
          }).label
      ),
      ...state.rows
        .filter((row) => rowState(row) === "whole")
        .map((row) => rowWords(row)),
    ],
    ...(query ? { query } : {}),
  }
}
