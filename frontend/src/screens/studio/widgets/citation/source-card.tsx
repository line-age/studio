import { useState } from "react"

import { Icon } from "@/components/icons/icon"
import { Chevron } from "@/components/chevron"
import { Unfold } from "@/components/unfold"
import { StatusWord } from "@/components/status-word"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"

import { Quote } from "../blocks/quote"
import { CardFrame } from "./card-frame"
import { acceptWords, confidenceWords, type SourceRow } from "./accept-words"

type SourceCardState =
  "proposed" | "lead" | "accepted" | "declined" | "out of date"

/** A check cite ran on the passage, and whether it passed. */
type Check = { name: string; passed: boolean }

/**
 * One source found (Figma `132:644`): where the data was found, the page's
 * own words, and every attribute those words speak for with what store
 * holds now and cite's confidence. It is the Agent's proposal: Accept saves
 * the ticked attributes to store, each cited to this page; Decline writes
 * nothing. A lead is below the cut-off: it can be read, never accepted.
 * After the press the same card says what came of it.
 */
export function SourceCard({
  state,
  section,
  source,
  where,
  words,
  match,
  rows: start,
  note,
  checks,
  storeNow,
  acceptedAt,
  onOpen,
  onAccept,
  onDecline,
  onDismiss,
  onSearchFrom,
  onUndo,
  onHistory,
  onCompare,
}: {
  state: SourceCardState
  /** "Pell Creek to Orrin · GS-0413". */
  section: string
  /** "A History of the Harlow Gas Company, 1949". */
  source: string
  /** "The web · p. 88 · listed source 7 of 12". */
  where: string
  /** The page's own words. */
  words: string
  /** The part of them that speaks for the attributes, in bold. */
  match?: string
  /**
   * One per attribute the words speak for. Ticked is what Accept would save;
   * in the accepted state it is what was saved, as the thread recorded it,
   * never the ticks of an earlier visit.
   */
  rows: SourceRow[]
  /** One line under the table: where a value is saved, why it is in doubt. */
  note?: string
  /** cite's checks on the passage. */
  checks?: Check[]
  /**
   * Out of date: the attribute someone set since this was found, and what
   * store holds for it now. Not always the table's first row.
   */
  storeNow?: { attribute: string; value: string }
  /** Accepted: "today 14:20". */
  acceptedAt?: string
  onOpen?: () => void
  onAccept?: (rows: SourceRow[]) => void
  onDecline?: () => void
  onDismiss?: () => void
  /** Not decided by the owner: a new search from a lead. */
  onSearchFrom?: () => void
  onUndo?: () => void
  onHistory?: () => void
  onCompare?: () => void
}) {
  const [rows, setRows] = useState(start)
  const [checksOpen, setChecksOpen] = useState(false)
  const lead = state === "lead"
  const accept = acceptWords(rows)
  const passed = checks?.filter((c) => c.passed).length ?? 0

  if (state === "accepted") {
    const saved = start.filter((r) => r.ticked)
    const left = start.filter((r) => !r.ticked)
    return (
      <CardFrame
        icon="source"
        title={`Source found · ${section.split(" · ")[0]}`}
        status={<StatusWord kind="cited" />}
        footNote={`${source}, ${where.split(" · ").find((w) => w.startsWith("p.")) ?? ""}`}
        foot={
          <>
            <Button size="sm" variant="ghost" onClick={onUndo}>
              Undo
            </Button>
            <Button size="sm" variant="outline" onClick={onHistory}>
              Show in History
            </Button>
          </>
        }
      >
        <p className="type-label text-foreground">
          Accepted by you{acceptedAt ? `, ${acceptedAt}` : ""}. Saved:
        </p>
        <dl className="flex flex-col gap-1">
          {saved.map((r) => (
            <div key={r.attribute} className="flex gap-2 type-label">
              <dt className="w-20 shrink-0 text-muted-foreground">
                {r.attribute}
              </dt>
              <dd className="text-strong-foreground">{r.value}</dd>
            </div>
          ))}
        </dl>
        {left.map((r) => (
          <p key={r.attribute} className="type-micro text-muted-foreground">
            {r.attribute} was not ticked: nothing was added to it.
          </p>
        ))}
      </CardFrame>
    )
  }

  if (state === "declined" || state === "out of date") {
    return (
      <CardFrame
        icon="source"
        title={`Source found · ${section.split(" · ")[0]}`}
        status={state === "declined" ? "Declined" : "Out of date"}
        foot={
          state === "out of date" ? (
            <Button size="sm" variant="outline" onClick={onCompare}>
              Compare
            </Button>
          ) : null
        }
        footNote={
          state === "out of date" && storeNow
            ? `${storeNow.attribute} now: ${storeNow.value}`
            : undefined
        }
      >
        <p className="type-label text-foreground">
          {state === "declined"
            ? "Declined by you. Nothing was saved; a later search may find the page again."
            : `Someone set the ${(storeNow?.attribute ?? "value").toLowerCase()} since this was found. Compare before accepting.`}
        </p>
      </CardFrame>
    )
  }

  return (
    <CardFrame
      icon="source"
      title={lead ? "A lead, not a source" : "Source found"}
      status={lead ? "Cannot be accepted" : <StatusWord kind="proposed" />}
      footNote={lead ? "Below the cut-off" : accept.line}
      foot={
        lead ? (
          <>
            <Button size="sm" variant="ghost" onClick={onDismiss}>
              Dismiss
            </Button>
            {onSearchFrom ? (
              <Button size="sm" variant="outline" onClick={onSearchFrom}>
                Search from this
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={onDecline}>
              Decline
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={accept.count === 0}
              onClick={() => onAccept?.(rows.filter((r) => r.ticked))}
            >
              {accept.button}
            </Button>
          </>
        )
      }
    >
      <p className="-mt-1.5 type-micro text-muted-foreground">{section}</p>

      <div className="flex items-start gap-2 rounded-md bg-band px-2 py-1.5">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="type-micro text-muted-foreground">Found in</span>
          <span className="type-label-strong text-strong-foreground">
            {source}
          </span>
          <span className="type-micro text-muted-foreground">{where}</span>
        </span>
        {onOpen ? (
          <Button size="sm" variant="ghost" onClick={onOpen}>
            Open
          </Button>
        ) : null}
      </div>

      <Quote words={words} match={match} />

      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="type-micro-strong text-muted-foreground">
            <th scope="col" className="w-[30%] pb-1 text-left">
              Attribute
            </th>
            <th scope="col" className="pb-1 text-left">
              {lead ? "Would be" : "Proposed"}
            </th>
            <th scope="col" className="w-[22%] pb-1 text-left">
              Now
            </th>
            <th scope="col" className="w-[20%] pb-1 text-right">
              Confidence
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.attribute}
              className="border-t border-border-subtle type-label"
            >
              <td className="py-1.5">
                {lead ? (
                  <span className="text-muted-foreground">{r.attribute}</span>
                ) : (
                  <label className="flex items-center gap-1.5">
                    <Checkbox
                      checked={r.ticked}
                      onCheckedChange={(on) =>
                        setRows((rs) =>
                          rs.map((x) =>
                            x.attribute === r.attribute
                              ? { ...x, ticked: on === true }
                              : x
                          )
                        )
                      }
                    />
                    <span className="text-muted-foreground">{r.attribute}</span>
                  </label>
                )}
              </td>
              <td className="py-1.5 text-strong-foreground">{r.value}</td>
              <td className="py-1.5">
                {r.inStore === null ? (
                  <StatusWord kind="unknown" className="type-label" />
                ) : (
                  <span className="text-foreground">{r.inStore}</span>
                )}
              </td>
              <td className="py-1.5 text-right text-muted-foreground tabular-nums">
                {confidenceWords(r.confidence)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {note ? <p className="type-micro text-muted-foreground">{note}</p> : null}

      {checks?.length ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            aria-expanded={checksOpen}
            onClick={() => setChecksOpen((o) => !o)}
            className="flex items-center gap-1 self-start rounded-sm type-label text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            Checks · {passed} of {checks.length} passed
            <Chevron open={checksOpen} className="size-3" />
          </button>
          <Unfold open={checksOpen}>
            <ul className="flex flex-col gap-0.5 pl-1">
              {checks.map((c) => (
                <li
                  key={c.name}
                  className="flex items-center gap-1.5 type-micro"
                >
                  <Icon
                    name={c.passed ? "check" : "close"}
                    className="size-3 text-muted-foreground"
                  />
                  <span
                    className={
                      c.passed ? "text-foreground" : "text-muted-foreground"
                    }
                  >
                    {c.name}
                  </span>
                  <span className="sr-only">
                    {c.passed ? "passed" : "missing"}
                  </span>
                </li>
              ))}
            </ul>
          </Unfold>
        </div>
      ) : null}
    </CardFrame>
  )
}
