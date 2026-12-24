import { StatusWord } from "@/components/status-word"
import type { Section } from "@/data/schema"

export function SectionKind({ section }: { section: Section }) {
  return section.name === null ? (
    <>
      Section · <StatusWord kind="unknown">Unknown name</StatusWord>
    </>
  ) : (
    `Section · ${section.code}`
  )
}
