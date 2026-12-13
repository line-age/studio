import type { ReactNode } from "react"

import { Icon, type IconName } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"

const ICON: Record<"person" | "agent" | "sections" | "recorded", IconName> = {
  person: "pencil",
  agent: "ask",
  sections: "section",
  recorded: "source",
}

/**
 * One line in History (Figma TimelineEntry, `8:584`): a round icon on a
 * rail that joins it to the next line of the day, one sentence (who, the
 * verb in grey, the fact, the thing), the value under it where there is
 * one, with its state and period, what it replaced and who accepted it,
 * its citations (`children`), and the time. Every sentence names its thing,
 * so a line reads the same under a section, a pipeline or the network.
 * When the data does not say who, the sentence starts with the fact, or
 * with the thing: "Diameter recorded on Harlow to Brecken".
 */
export function TimelineEntry({
  kind,
  who,
  verb,
  fact,
  thing,
  to,
  toVerb,
  value,
  proposed = false,
  period,
  replaced = [],
  accepted,
  time,
  joined = false,
  children,
}: {
  /** A person set a fact, the Agent or a tool found one, sections changed, or no one is recorded. */
  kind: "person" | "agent" | "sections" | "recorded"
  /** "You", "The Agent", a person's or a tool's name; none when not recorded. */
  who?: string
  /** "set", "proposed", "found", "added", "traced", "overlaps". */
  verb: string
  /** The fact changed; none when sections changed. */
  fact?: string
  /** The thing changed, by name. */
  thing: string
  /** What the sentence ends on: a pipeline, an edition, a linked section. */
  to?: ReactNode
  /** The grey words before `to`: "to", "from the". */
  toVerb?: string
  /** The value set, found or proposed. */
  value?: string
  /** Waiting for a person: the purple word Proposed. */
  proposed?: boolean
  /** The period the value holds for: "By 1936". */
  period?: string
  /** The values it took the place of. */
  replaced?: readonly string[]
  /** "Accepted by Reviewer One, 1 Dec 2026". */
  accepted?: string
  /** "14:20"; none when only the day is known. */
  time?: string
  /** Another line of the same day follows: the rail runs on to it. */
  joined?: boolean
  /** The citations, as link lines. */
  children?: ReactNode
}) {
  const grey = (words: string) => (
    <span className="type-label text-muted-foreground">{words} </span>
  )
  const strong = (words: ReactNode) => (
    <span className="type-label-strong">{words} </span>
  )
  const end = to !== undefined && (
    <>
      {toVerb && grey(toVerb)}
      {strong(to)}
    </>
  )
  const sentence = fact ? (
    who ? (
      <>
        {strong(who)}
        {grey(verb)}
        {strong(fact)}
        {grey("on")}
        {strong(thing)}
      </>
    ) : (
      <>
        {strong(fact)}
        {grey(`${verb} on`)}
        {strong(thing)}
      </>
    )
  ) : who ? (
    <>
      {strong(who)}
      {grey(verb)}
      {strong(thing)}
      {end}
    </>
  ) : (
    <>
      {strong(thing)}
      {grey(verb)}
      {end}
    </>
  )
  return (
    <li className="flex items-start gap-1.5">
      <div className="flex w-4 shrink-0 flex-col items-center self-stretch pt-0.5">
        <span className="flex size-4 items-center justify-center rounded-full border bg-background">
          <Icon name={ICON[kind]} className="size-2.5 text-foreground" />
        </span>
        {joined && <span className="w-px flex-1 bg-border" />}
      </div>
      <div
        className={
          joined
            ? "flex min-w-0 flex-1 flex-col gap-0.5 pb-2"
            : "flex min-w-0 flex-1 flex-col gap-0.5"
        }
      >
        <p className="type-label text-strong-foreground">{sentence}</p>
        {(value || proposed || period) && (
          <p className="flex flex-wrap items-baseline gap-x-1.5">
            {value && (
              <span className="type-meta break-words text-strong-foreground">
                {value}
              </span>
            )}
            {proposed && <StatusWord kind="proposed" />}
            {period && (
              <span className="type-micro text-muted-foreground">{period}</span>
            )}
          </p>
        )}
        {replaced.length > 0 && (
          <p className="type-micro text-muted-foreground">
            Replaced {replaced.join(", ")}
          </p>
        )}
        {accepted && (
          <p className="type-micro text-muted-foreground">{accepted}</p>
        )}
        {children}
        {time && <p className="type-micro text-muted-foreground">{time}</p>}
      </div>
    </li>
  )
}
