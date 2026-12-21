import { useMemo, useState } from "react"

import { emptyWords } from "@/components/empty-words"

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  findWords,
  NO_PIPELINE_ID,
  pipelineLabel,
  plural,
  sectionLabel,
} from "@/data/derive"
import { useStudioData } from "../studio-data"
import { useStudio, type AgentAttachment } from "../studio-store"
import { useWords } from "../words-context"

interface Choice {
  key: string
  label: string
  meta: string
  /** What a pick attaches; none for Pick on the map, which starts picking. */
  attachment?: AgentAttachment
}

/** Picking sections by clicking them on the map (Figma `122:291`). */
const PICK_ON_MAP: Choice = {
  key: "pick",
  label: "Pick on the map",
  meta: "Click sections",
}

/**
 * Picks a pipeline or a section to attach to the message being written: what
 * the composer's attach button and "#" open. A pick attaches it and closes.
 * Its first choice starts picking sections on the map instead.
 */
export function AttachPicker({ onClose }: { onClose: () => void }) {
  const w = useWords()
  const { network } = useStudioData()
  const attach = useStudio((s) => s.attachToAgent)
  const setPicking = useStudio((s) => s.setAgentPicking)

  const choices = useMemo<Choice[]>(() => {
    const pipelines = network.pipelines.map((pipeline) => {
      const ids = network.sections
        .filter((s) => s.pipelineId === pipeline.id)
        .map((s) => s.id)
      return {
        key: `pipeline:${pipeline.id}`,
        label: pipelineLabel(pipeline),
        meta: `${w.Line}, ${plural(ids.length, "section")}`,
        attachment: { pipelineId: pipeline.id, sectionIds: ids },
      }
    })
    const sections = network.sections.map((section) => ({
      key: `section:${section.id}`,
      label: sectionLabel(section),
      meta: "Section",
      attachment: {
        pipelineId: section.pipelineId ?? NO_PIPELINE_ID,
        sectionIds: [section.id],
      },
    }))
    return [PICK_ON_MAP, ...pipelines, ...sections]
  }, [network, w.Line])
  const [query, setQuery] = useState("")

  return (
    <Combobox<Choice>
      items={choices}
      itemToStringLabel={(choice) => choice.label}
      defaultOpen
      autoHighlight
      limit={50}
      onInputValueChange={setQuery}
      onValueChange={(choice) => {
        if (!choice) return
        if (choice.attachment) attach([choice.attachment])
        else setPicking(true)
        onClose()
      }}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <ComboboxInput
        autoFocus
        showTrigger={false}
        aria-label={`Find a section or ${w.line} to attach`}
        placeholder={findWords(`section or ${w.line}`)}
      />
      <ComboboxContent>
        <ComboboxEmpty>{emptyWords.noMatches(query)}</ComboboxEmpty>
        <ComboboxList>
          {(choice: Choice) => (
            <ComboboxItem key={choice.key} value={choice}>
              <span className="truncate type-ui-sm">{choice.label}</span>
              <span className="ml-auto shrink-0 type-ui-xs text-muted-foreground">
                {choice.meta}
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
