import type { Looking } from "@/data/question"
import type { Network } from "@/data/schema"

import { rowState } from "@/data/derive"

import { filtersInForce, type FilterState, type FilterWords } from "./filters"
import { factWords, rowWords } from "./table/filter-facts"
import type { ChatView, StudioState } from "./studio-store"

/**
 * What the screen shows, for the Agent, with a question (plan 2026-12-06-004):
 * counts and words, never a section's id. A tracer's name is shown on the
 * screen and goes nowhere else, so that filter is told without the name.
 */
/** A chosen pipeline with neither name nor code. */
const UNNAMED = "a pipeline" // words: sent to the Agent, which reads natural gas's words

export const searchKey = (query: string) => `search:${query}`

const BY_ID: FilterWords = {
  editionLabel: (id) => id,
  tracerName: (id) => id,
}

export function filtersSaid(
  state: FilterState,
  words: FilterWords
): { key: string; label: string }[] {
  return [
    ...filtersInForce(state).map((filter) => ({
      key: `${filter.key}:${filter.chip(state, BY_ID).label}`,
      label: filter.chip(state, words).label,
    })),
    ...state.rows
      .filter((row) => rowState(row) === "whole")
      .map((row) => ({
        key: `row:${rowWords(row)}`,
        label: rowWords(row, words.pipelineName, words.factLabel),
      })),
  ]
}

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
  leftOut: ReadonlySet<string> = new Set()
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
    filters: filtersSaid(state, {
      editionLabel: (id) => editions.get(id) ?? id,
      tracerName: () => "a person chosen in Studio",
    })
      .filter((filter) => !leftOut.has(filter.key))
      .map((filter) => filter.label),
    ...(query && !leftOut.has(searchKey(query)) ? { query } : {}),
  }
}
