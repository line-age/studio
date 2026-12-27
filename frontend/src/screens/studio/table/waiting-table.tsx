import { useEffect, useMemo } from "react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  requestDetails,
  useDetailLookup,
  useDetails,
} from "@/data/detail-store"
import type { Section } from "@/data/schema"

import { WAITING_FOR_REVIEW } from "../filters"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { Cell, Filler } from "./cell"
import { FilterButton } from "./filter-button"
import { spanOf } from "./lead-columns"
import { HeadCell } from "./head-cell"
import { TableBar } from "./table-bar"
import { CloseTable, TableFrame } from "./table-frame"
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
  const entries = useDetails((s) => s.entries)
  const openCitation = useStudio((s) => s.openCitation)
  const takeOff = useStudio((s) => s.takeOff)
  const pointAtMany = useStudio((s) => s.pointAtMany)
  const sections = useMemo(
    () =>
      shown.flatMap((s): Section[] => {
        const full = sectionById.get(s.id)
        return full ? [full] : []
      }),
    [shown, sectionById]
  )
  // On store's data the proposals are in each section's detail.
  const toRead = useMemo(
    () =>
      sections
        .filter((s) => !s.claims && s.values.some((v) => v.proposals > 0))
        .map((s) => s.id),
    [sections]
  )
  useEffect(() => {
    requestDetails(toRead)
  }, [toRead])
  const rows = useMemo(
    () =>
      waitingRows(
        sections,
        details,
        (id) => entries[id]?.status === "failed" && !entries[id]?.detail
      ),
    [sections, details, entries]
  )
  const pending = (cells: number) =>
    Array.from({ length: cells }, (_, i) => (
      <Cell key={i} value="">
        <Skeleton aria-label="Reading the proposal" className="mx-2 h-3 w-20" />
      </Cell>
    ))
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TableBar
        title="Claims waiting"
        shown={rows.length}
        chosen={WAITING_FOR_REVIEW}
        removeLabel="Show every section, not only those waiting for review"
        onRemoveChosen={() => takeOff("needs-decision")}
      >
        <FilterButton />
        <CloseTable onClose={onClose} />
      </TableBar>
      <TableFrame
        label="Claims waiting for review"
        columns={COLUMNS}
        head={COLUMNS.map((c) => (
          <HeadCell
            key={c.id}
            label={c.label}
            type="text"
            width={c.width}
            name={c.id === "section"}
          />
        ))}
      >
        {rows.length === 0 ? (
          <tr>
            <td colSpan={spanOf(COLUMNS.length)} className="p-0">
              <p className="py-8 text-center type-body-strong text-strong-foreground">
                Nothing waiting for review.
              </p>
            </td>
          </tr>
        ) : (
          rows.map((row, i) => (
            <tr
              key={row.key}
              onPointerEnter={() => pointAtMany([row.sectionId])}
              onPointerLeave={() => pointAtMany(null)}
            >
              <Cell kind="index" value={String(i + 1)} />
              <Cell
                kind="name"
                value={row.section}
                label={`Read ${row.attribute} of ${row.section} in Details`}
                onClick={() => openCitation(row.sectionId, row.attribute)}
              />
              <Cell value={row.attribute} />
              <Cell value={row.now} />
              {row.failed ? (
                <Cell value="">
                  <span className="flex items-center gap-1.5 px-2">
                    <span className="type-label text-muted-foreground">
                      Could not read it.
                    </span>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() =>
                        requestDetails([row.sectionId], { again: true })
                      }
                    >
                      Try again
                    </Button>
                  </span>
                </Cell>
              ) : row.proposed === null ? (
                pending(1)
              ) : (
                <Cell value={row.proposed} proposals={1} />
              )}
              {row.proposed === null ? (
                pending(2)
              ) : (
                <>
                  <Cell value={row.source ?? "No source given"} />
                  <Cell value={row.found ?? "Not recorded"} />
                </>
              )}
              <Filler />
            </tr>
          ))
        )}
      </TableFrame>
    </div>
  )
}
