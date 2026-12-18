import { useEffect, useMemo } from "react"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { Skeleton } from "@/components/ui/skeleton"
import { requestDetails, useDetailLookup } from "@/data/detail-store"
import { shortDay } from "@/data/evidence"
import type { Section } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { Cell, Filler } from "./cell"
import { FilterButton } from "./filter-button"
import { HeadCell } from "./head-cell"
import { TableBar } from "./table-bar"
import { useShownSections } from "./use-shown-sections"
import { waitingRows } from "./waiting-rows"

/** The columns, in Figma's order (`224:1508`, frame E), and their widths. */
const COLUMNS = [
  { id: "section", label: "Section", width: 180 },
  { id: "fact", label: "Fact", width: 100 },
  { id: "now", label: "Now", width: 160 },
  { id: "proposed", label: "Proposed", width: 180 },
  { id: "source", label: "Source", width: 220 },
  { id: "found", label: "Found by", width: 140 },
] as const

/**
 * The table while "Waiting for review" is on (Figma `224:1508`, frame E): one
 * row per claim waiting for a person, oldest first, in the sections the
 * other filters leave. Nothing is decided here: a click opens the section's
 * Details at that fact, where the passage is read and Accept or Reject
 * pressed (plan 2026-12-18-001, KTD7). No Group, Columns or Search.
 */
export function WaitingTable({ onClose }: { onClose: () => void }) {
  const { sectionById } = useStudioData()
  const { shown } = useShownSections()
  const details = useDetailLookup()
  const openCitation = useStudio((s) => s.openCitation)
  const takeOff = useStudio((s) => s.takeOff)
  const sections = useMemo(
    () =>
      shown.flatMap((s): Section[] => {
        const full = sectionById.get(s.id)
        return full ? [full] : []
      }),
    [shown, sectionById]
  )
  // On store's data the proposals are in each section's detail.
  useEffect(() => {
    requestDetails(
      sections
        .filter((s) => !s.claims && s.values.some((v) => v.proposals > 0))
        .map((s) => s.id)
    )
  }, [sections])
  const rows = useMemo(
    () => waitingRows(sections, details),
    [sections, details]
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TableBar
        title="Claims waiting"
        shown={rows.length}
        chosen="Waiting for review"
        removeLabel="Show every section, not only those waiting for review"
        onRemoveChosen={() => takeOff("needs-decision")}
      >
        <FilterButton />
        <IconButton
          label="Close the table"
          onClick={onClose}
          className="size-6"
        >
          <Icon name="close" className="size-4" />
        </IconButton>
      </TableBar>
      <div className="min-h-0 flex-1 overflow-auto">
        <table
          aria-label="Claims waiting for review"
          className="table-fixed border-separate border-spacing-0"
          style={{
            width: `max(100%, ${32 + COLUMNS.reduce((n, c) => n + c.width, 0)}px)`,
          }}
        >
          <colgroup>
            <col style={{ width: 32 }} />
            {COLUMNS.map((c) => (
              <col key={c.id} style={{ width: c.width }} />
            ))}
            <col />
          </colgroup>
          <thead className="sticky top-0 z-10">
            <tr>
              <th
                scope="col"
                className="h-table-head w-8 border-r border-b border-border-subtle bg-band p-0"
              >
                <span className="sr-only">Row</span>
              </th>
              {COLUMNS.map((c) => (
                <HeadCell
                  key={c.id}
                  label={c.label}
                  type="text"
                  width={c.width}
                  name={c.id === "section"}
                />
              ))}
              <Filler head />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS.length + 2} className="p-0">
                  <p className="py-8 text-center type-body-strong text-strong-foreground">
                    Nothing waiting for review.
                  </p>
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr key={row.key}>
                  <Cell kind="index" value={String(i + 1)} />
                  <Cell
                    kind="name"
                    value={row.section}
                    label={`Read ${row.attribute} of ${row.section} in Details`}
                    onClick={() => openCitation(row.sectionId, row.attribute)}
                  />
                  <Cell value={row.attribute} />
                  <Cell value={row.now} />
                  {row.proposed === null ? (
                    <>
                      {["proposed", "source", "found"].map((id) => (
                        <Cell key={id} value="">
                          <Skeleton
                            aria-label="Reading the proposal"
                            className="mx-2 h-3 w-20"
                          />
                        </Cell>
                      ))}
                    </>
                  ) : (
                    <>
                      <Cell value={row.proposed} proposals={1} />
                      <Cell value={row.source ?? "No source given"} />
                      <Cell
                        value={
                          row.foundBy === null
                            ? "Not recorded"
                            : row.madeAt
                              ? `${row.foundBy}, ${shortDay(row.madeAt)}`
                              : row.foundBy
                        }
                      />
                    </>
                  )}
                  <Filler />
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
