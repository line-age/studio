import { use, useEffect, useId, useMemo, useState } from "react"

import { viewChange, type ViewChange } from "@/data/agent/answer"
import type { WidgetSpec } from "@/data/agent/widget-spec"
import { networkKey } from "@/data/network-words"

import { RegionsContext } from "../left-panel-context"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { Widget } from "../widgets/widget"
import { WidgetBlocks } from "../widgets/widget-blocks"
import { AgentCards } from "./agent-cards"
import { AgentFoundSet } from "./agent-found-set"

/** A set the person picked from a widget: a bar, a part, or Select. */
interface Picked {
  change: ViewChange
  /** How many picks before it, so the same bar picked again is made again. */
  n: number
  /** The groups picked: a bar's label, or every label a folded bar stands for. */
  keys: string[]
}

/** A press Studio makes itself, by the action's id; any other id selects its set. */
const MAP = "map"
const SHOW_ALL = "all"
const SEARCH = "search"
const HISTORY = "history"

const lowerFirst = (words: string) =>
  words.charAt(0).toLocaleLowerCase() + words.slice(1)

/**
 * A widget the Agent sent, in the chat (Figma "One shell, nine blocks",
 * `115:1700`). The head's switch (Chart | Table) is the person's and stays in
 * this visit. A bar, a part or an action whose sections the tool sent
 * (`sets`) selects them as a click would, through the same line every chat
 * selection uses (`AgentFoundSet`), all of them: the left list goes to All
 * sections when it left some out; a filter still holds ("Show them"); Undo; a folded "n others" selects every group in it. Pointing at one
 * lights its sections on the map first (`pointedIds`), as pointing at the
 * chat's Select does. Any other action is left off, since a button must do
 * what it says. A donut's whole is said in the head (Figma `118:197`).
 *
 * Reading store (Figma `122:140`): Show on map moves the map to the card's
 * section, Show all selects every section found and opens the table under
 * the map, both with Undo through the same line. "Search for" a fact asks the
 * Agent for the search card it offered (`offer`), as a next step's press
 * does: nothing is spent until that card's own Search.
 *
 * Who changed a fact (Figma `128:429`): Show in History opens the right
 * panel's History on the section, as the list's History does. It only opens:
 * nothing is selected and there is nothing to undo.
 */
export function AgentWidget({
  spec,
}: {
  /** What the tool sent. */ spec: WidgetSpec
}) {
  const [chosen, setChosen] = useState(
    spec.meta?.kind === "switch" ? spec.meta.chosen : null
  )
  const [picked, setPicked] = useState<Picked | null>(null)
  // The same count read twice sends the same widget: each drawing keeps its own picks.
  const drawing = useId()
  const sets = spec.sets ?? {}
  const meta =
    spec.meta?.kind === "switch" && chosen
      ? { ...spec.meta, chosen }
      : spec.meta
  // A search asks for the card it offered; with no offer it could do nothing.
  const actions = spec.actions.filter(
    (action) => action.id in sets && (action.id !== SEARCH || action.offer)
  )

  const pointAtMany = useStudio((s) => s.pointAtMany)
  const setTableOpen = useStudio((s) => s.setTableOpen)
  const setClicked = useStudio((s) => s.setClicked)
  const setRightTab = useStudio((s) => s.setRightTab)
  const regions = use(RegionsContext)
  const cards = use(AgentCards)
  const { network } = useStudioData()
  // What this widget lit goes out with it.
  useEffect(() => () => pointAtMany(null), [pointAtMany])
  const idsOf = (keys: readonly string[]) => {
    const known = keys.filter((k) => k in sets)
    return known.length === 0
      ? null
      : [...new Set(known.flatMap((k) => sets[k]))]
  }
  const point = (keys: string[] | null) =>
    pointAtMany(keys === null ? null : idsOf(keys))
  const whole = spec.blocks.find((b) => b.kind === "donut")?.total

  // The bar picked keeps a quiet mark while what is selected is still its
  // sections; Undo, or a selection made elsewhere, takes it off.
  const selection = useStudio((s) => s.selection)
  const pickedIds = picked ? new Set(idsOf(picked.keys)) : null
  const stillPicked =
    pickedIds !== null &&
    selection.size > 0 &&
    [...selection].every((id) => pickedIds.has(id))
  const isPicked = (keys: readonly string[]) =>
    stillPicked && picked?.keys.join("\n") === keys.join("\n")

  // A chart's group is never read as a press of Studio's own, whatever its
  // name: the model may group by any fact, and a group may be called "map".
  const pick = (key: string, keys: string[] = [key], action = false) => {
    const ids = idsOf(keys)
    if (!ids) return
    setPicked((was) => {
      const n = (was?.n ?? 0) + 1
      const id = `${spec.id}/${drawing}/${key}/${n}`
      return {
        n,
        keys,
        change: viewChange.parse(
          action && key === MAP
            ? { id, told: true, fit: { section_ids: ids, place: spec.title } }
            : {
                id,
                told: true,
                select: "replace",
                section_ids: ids,
                rule: action
                  ? lowerFirst(spec.title)
                  : `${key} (${lowerFirst(spec.title)})`,
              }
        ),
      }
    })
  }

  const act = (key: string) => {
    const action = actions.find((a) => a.id === key)
    if (key === SEARCH) {
      if (!action?.offer) return
      cards.ask?.({
        words: action.label,
        about: sets[key].map((id) => ({ kind: "section" as const, id })),
        network: networkKey(network),
        action: { kind: "way", offer: action.offer },
      })
      return
    }
    if (key === HISTORY) {
      const [id] = sets[key]
      if (!id) return
      if (!setClicked({ kind: "section", id })) return
      setRightTab("history")
      regions?.show("right")
      return
    }
    pick(key, [key], true)
    if (key === SHOW_ALL) setTableOpen(true)
  }

  return (
    <div className="flex flex-col gap-2">
      <Widget
        spec={{ ...spec, meta, actions }}
        onMeta={setChosen}
        onAction={act}
        onPointAction={(id) => point(id === null ? null : [id])}
        count={chosen === "Table" ? undefined : whole}
      >
        <WidgetBlocks
          blocks={spec.blocks}
          asTable={chosen === "Table"}
          onPickGroup={(key, keys) => pick(key, keys)}
          onPointGroup={point}
          isPicked={isPicked}
          canPickGroup={(key) => key in sets}
        />
      </Widget>
      {picked ? (
        <PickedSet key={picked.change.id} change={picked.change} />
      ) : null}
    </div>
  )
}

/**
 * A pick is the person's own press, so it is made at once, in this visit
 * only: it is not a card of the thread, so nothing is reported to it.
 */
function PickedSet({ change }: { change: ViewChange }) {
  const cards = use(AgentCards)
  const mine = useMemo(
    () => ({
      ...cards,
      fresh: (id: string) => id === change.id || (cards.fresh?.(id) ?? false),
      report: null,
    }),
    [cards, change.id]
  )
  return (
    <AgentCards value={mine}>
      <AgentFoundSet change={change} whole />
    </AgentCards>
  )
}
