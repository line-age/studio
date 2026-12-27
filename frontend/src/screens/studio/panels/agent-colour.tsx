import { FoundSet } from "@/components/found-set"
import type { ViewChange } from "@/data/agent/answer"

import { planColour } from "../chat-colours"
import { useStudioData } from "../studio-data"
import { chatViewStands, useStudio, type ChatColour } from "../studio-store"
import { groupKeyOf } from "../table/group-keys"
import { useColouring } from "../use-chat-colouring"
import type { Said } from "../view-change"
import { useWords } from "../words-context"
import { ColourByWidget, type ColourFact } from "../widgets/colour-by-widget"
import { ColourSetWidget } from "../widgets/colour-set-widget"
import { useMadeOnArrival, useViewChange } from "./use-view-change"

/** The facts the Colour by widget offers as tabs, in order. */
const TABS = ["owner", "size", "first_seen"] as const

/**
 * Told to colour the map (KTD9, R18): by a fact, or one set in a colour of
 * its own. Made once when the answer arrives; then a live control in the
 * chat (Figma `121:105`): Colour by, with a tab per fact, or Colour a set,
 * with its colours and fading. Each change is made at once, with no model,
 * and only this person's map changes, until Undo, Reset, a reload or the
 * next colouring. Once the view moves on, it is a line. Every sentence is
 * Studio's (`planColour`).
 */
export function AgentColour({ change }: { change: ViewChange }) {
  const { network } = useStudioData()
  const w = useWords()
  const { made, recorded, fresh, undone, done, undo } = useViewChange(change)
  const mine = useStudio(
    (s) => s.chatView?.id === change.id && chatViewStands(s)
  )
  const colour = useStudio((s) => (mine ? s.chatColour : null))
  const colouring = useColouring(colour)

  // Each move of the widget is the same answer's, so Undo still goes back
  // to the map before it.
  const recolour = (look: ChatColour | null) =>
    useStudio
      .getState()
      .applyChatView({ id: change.id, look: { chatColour: look } })

  const make = () => {
    const { colour, line, note } = planColour(
      change,
      network,
      useStudio.getState().selection,
      w
    )
    if (colour) recolour(colour)
    const said: Said = note ? { line, note } : { line }
    done(said)
  }
  useMadeOnArrival(change, fresh, recorded, make)

  if (undone) return <FoundSet line={made?.line} state="undone" />
  if (!made)
    return <FoundSet actions={[{ label: "Colour the map", onPress: make }]} />
  if (!mine || !colour || !colouring)
    return <FoundSet line={made.line} note={made.note} state="past" />

  const undoIt = () => undo(made)
  if (colour.kind === "set")
    return (
      <ColourSetWidget
        count={colour.sectionIds.size}
        set={colour.label}
        colour={colour.colour}
        fade={colour.fade}
        note={made.note}
        arrive={fresh}
        onColour={(picked) => recolour({ ...colour, colour: picked })}
        onFade={(fade) => recolour({ ...colour, fade })}
        onUndo={undoIt}
        onSelect={() =>
          useStudio
            .getState()
            .applyChatView({ id: change.id, select: [...colour.sectionIds] })
        }
      />
    )
  const tabs: ColourFact[] = TABS.flatMap((key) => {
    const group = groupKeyOf(key, w)
    return group ? [{ key: group.key, label: group.label(w) }] : []
  })
  const asked = groupKeyOf(colour.fact, w)
  const chosen = asked?.key ?? colour.fact
  const facts: ColourFact[] =
    !asked || tabs.some((tab) => tab.key === chosen)
      ? tabs
      : [{ key: chosen, label: asked.label(w) }, ...tabs]
  return (
    <ColourByWidget
      // A fact asked for beside the three would make four tabs: the head
      // holds three, so the last gives way.
      facts={facts.slice(0, 3)}
      chosen={chosen}
      rows={colouring.legend}
      labels={
        w.size
          ? {
              words: `Label each line with its ${w.size.attribute.toLocaleLowerCase()}`,
              on: colour.labels ?? false,
            }
          : null
      }
      arrive={fresh}
      onFact={(fact) => recolour({ ...colour, fact })}
      onLabels={(labels) => recolour({ ...colour, labels })}
      onUndo={undoIt}
      onReset={() => {
        if (!undoIt()) return
        // Back to the plain map, whatever was coloured before the answer.
        recolourNone()
      }}
    />
  )
}

/** No chat colour at all, outside any answer's Undo. */
function recolourNone() {
  useStudio.setState({ chatColour: null })
}
