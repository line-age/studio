import type { SizeFact } from "@/data/network-words"
import type { Looking } from "@/data/question"
import type { Network } from "@/data/schema"

import { filtersInForce, type FilterState } from "./filters"
import type { ChatView, StudioState } from "./studio-store"

/**
 * What the screen shows, for the Agent, with a question (plan 2026-12-06-004):
 * counts and words, never a section's id. A tracer's name is shown on the
 * screen and goes nowhere else, so that filter is told without the name.
 */
export function lookingOf(
  state: FilterState &
    Pick<StudioState, "query" | "selection"> & {
      /** Only which selection the chat made, and by which rule. */
      chatView: Pick<ChatView, "selection" | "rule"> | null
    },
  network: Pick<Network, "editions">,
  size: SizeFact | null
): Looking {
  const editions = new Map(network.editions.map((e) => [e.id, e.label]))
  const made = state.chatView
  const query = state.query.trim()
  return {
    selected: state.selection.size,
    ...(made && made.selection === state.selection && made.rule
      ? { selected_by: made.rule }
      : {}),
    scope: state.scope,
    filters: filtersInForce(state).map(
      (filter) =>
        filter.chip(state, {
          editionLabel: (id) => editions.get(id) ?? id,
          tracerName: () => "a person chosen in Studio",
          size,
        }).label
    ),
    ...(query ? { query } : {}),
  }
}
