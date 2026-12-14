import { useMemo } from "react"

import {
  colourByGroups,
  colourOneSet,
  pipelineColours,
  type Colouring,
} from "./chat-colours"
import { useStudioData } from "./studio-data"
import { useStudio, type ChatColour } from "./studio-store"
import { groupKeyOf } from "./table/group-keys"
import { useColumnContext } from "./table/use-shown-sections"

/**
 * How the chat coloured the map now, over the whole network: null while it
 * has not, or when it asked for a fact the table cannot group by. The map,
 * the map key and the chat's legend all read this one.
 */
export function useChatColouring(): Colouring | null {
  const colour = useStudio((s) => s.chatColour)
  return useColouring(colour)
}

/** The colouring a chat colour makes, on this network's sections. */
export function useColouring(colour: ChatColour | null): Colouring | null {
  const { network } = useStudioData()
  const ctx = useColumnContext()
  return useMemo(() => {
    if (colour === null) return null
    if (colour.kind === "set")
      return colourOneSet(
        colour.sectionIds,
        colour.colour,
        colour.label,
        colour.fade
      )
    const key = groupKeyOf(colour.fact, ctx.words)
    if (!key) return null
    const by = colourByGroups(
      network.sections,
      (s) => key.of(s, ctx),
      key.plural(ctx.words)
    )
    const size = groupKeyOf("size", ctx.words)
    if (!colour.labels || !ctx.words.size || !size) return by
    const sizes = new Map(
      network.sections.map((s) => [s.id, size.of(s, ctx)?.label ?? ""])
    )
    return { ...by, labelOf: (id) => sizes.get(id) ?? "" }
  }, [colour, network, ctx])
}

/**
 * Each pipeline's colour from the chat, as a CSS colour, where one colour holds
 * for all of its sections: the left list's circle takes it while it is on.
 * A pipeline the chat coloured only in part keeps its own.
 */
export function usePipelineChatColours(): ReadonlyMap<string, string> {
  const colouring = useChatColouring()
  const { network } = useStudioData()
  return useMemo(
    () => pipelineColours(network.sections, colouring),
    [network, colouring]
  )
}
