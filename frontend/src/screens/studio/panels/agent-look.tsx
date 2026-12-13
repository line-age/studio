import { useShallow } from "zustand/react/shallow"

import { FoundSet } from "@/components/found-set"
import type { ViewChange } from "@/data/agent/answer"
import {
  geometryBounds,
  hasCriteria,
  sectionLabel,
  sectionMatches,
} from "@/data/derive"

import { filterState } from "../filters"
import { useCriteria, useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useOpenPipeline } from "../use-open-pipeline"
import { hiding, lookedAt, sayHidden, showing } from "../view-change"
import { useWords } from "../words-context"
import { useMadeOnArrival, useViewChange } from "./use-view-change"

const HELD = "Not opened: a window is open. Close it, then press the button."

/**
 * Something the chat was told to look at (R54, R55; Figma section 33): what
 * the screen shows said back, why a section is not on it with "Show it", or
 * a thing opened to read: a section, a fact's sources, a group in the list,
 * the Filters panel. Never a window that edits, and nothing opens while one
 * is open. A thing named in words is found here, by its code or its name.
 */
export function AgentLook({
  change,
  look,
}: {
  change: ViewChange
  /** The change's look: shown here only when it has one. */
  look: NonNullable<ViewChange["look"]>
}) {
  const { made, recorded, fresh, undone, held, hold, done, undo } =
    useViewChange(change)
  const { network, shows } = useStudioData()
  const criteria = useCriteria()
  const filters = useStudio(useShallow(filterState))
  const mine = useStudio((s) => s.chatView?.id === change.id)
  const openPipeline = useOpenPipeline()
  const w = useWords()

  const { section, group } = lookedAt(look, network)
  const named = look.named ? `"${look.named}"` : "what was attached"
  const name = section ? sectionLabel(section) : ""
  const editions = new Map(network.editions.map((e) => [e.id, e.label]))
  const chipWords = {
    editionLabel: (id: string) => editions.get(id) ?? id,
    tracerName: () => "a person",
    size: w.size,
  }
  const onScreen =
    section !== null &&
    shows(section.id) &&
    (!hasCriteria(criteria) || sectionMatches(section, criteria))
  const by =
    section && !onScreen
      ? hiding([section], filters, criteria, shows)
      : { scope: false, filters: [] }

  /** Open what was asked for, as a click would; the line that says so. */
  const open = (): string => {
    const state = useStudio.getState()
    if (look.what === "filters") {
      state.setFiltersOpen(true)
      return "Opened the filters."
    }
    if (look.what === "pipeline" || (!section && group)) {
      if (!group)
        return section
          ? `${name} is in no ${w.line}.`
          : `I found no ${w.line} called ${named}.`
      openPipeline(group.id)
      return `Opened ${group.name ?? group.code}.`
    }
    if (!section) return `I found no section or ${w.line} called ${named}.`
    if (look.what === "sources") {
      const wanted = (look.attribute ?? "").toLocaleLowerCase()
      const row = section.values.find(
        (value) => value.attribute.toLocaleLowerCase() === wanted
      )
      if (!row) return `${name} has no fact called "${look.attribute}".`
      if (row.value === null && row.proposals === 0)
        return `${row.attribute} of ${name} is Unknown: it has no sources to open.`
      // The fact in Details, with its claims and sources (redesign).
      state.selectAttribute(section.id, row.attribute, true)
      state.setClicked({ kind: "section", id: section.id })
      state.setRightTab("details")
      return `Opened the sources for ${row.attribute} of ${name}.`
    }
    if (!shows(section.id)) state.setScope("all")
    state.selectSection(section.id)
    state.setClicked({ kind: "section", id: section.id })
    state.requestFit(geometryBounds(section.geometry))
    // Opening clears no filter (it has no Undo): a filter that hides the line
    // is said, so the person is not left looking for it.
    return by.filters.length > 0
      ? `Opened ${name}. ${sayHidden(name, { ...by, scope: false }, filters, chipWords)}`
      : `Opened ${name}.`
  }

  const make = () => {
    if (useStudio.getState().editing !== null) return hold()
    done({ line: open() })
  }
  const opens = look.what !== "view" && look.what !== "why_hidden"
  useMadeOnArrival(change, fresh && opens, recorded, make)

  if (look.what === "view") return <FoundSet line={look.said ?? ""} />
  if (undone) return <FoundSet line={made?.line} state="undone" />

  if (look.what === "why_hidden") {
    if (made)
      return (
        <FoundSet
          line={made.line}
          actions={[{ label: "Undo", onPress: () => undo(made) }]}
          state={mine ? "current" : "past"}
        />
      )
    if (!section)
      return <FoundSet line={`I found no section called ${named}.`} />
    return (
      <FoundSet
        line={held ? HELD : sayHidden(name, by, filters, chipWords)}
        actions={
          onScreen
            ? []
            : [
                {
                  label: "Show it",
                  onPress: () => {
                    const state = useStudio.getState()
                    if (state.editing !== null) return hold()
                    state.applyChatView({
                      id: change.id,
                      show: showing(by),
                      fit: geometryBounds(section.geometry),
                    })
                    done({ line: `${name} is shown: nothing hides it now.` })
                  },
                },
              ]
        }
      />
    )
  }

  if (made) return <FoundSet line={made.line} state="past" />
  return (
    <FoundSet
      line={held ? HELD : undefined}
      actions={[{ label: "Open it", onPress: make }]}
    />
  )
}
