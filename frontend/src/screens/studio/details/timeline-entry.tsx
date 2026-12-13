import { Icon, type IconName } from "@/components/icons/icon"

const ICON: Record<"person" | "agent" | "sections", IconName> = {
  person: "pencil",
  agent: "ask",
  sections: "section",
}

/**
 * One change in History (Figma TimelineEntry, `8:584`): a round icon on a
 * rail that joins it to the next change of the day, one sentence (who, the
 * verb in grey, the fact, the thing), the value under it where there is
 * one, and the time. Every sentence names its thing, so a line reads the
 * same under a section, a pipeline or the network.
 */
export function TimelineEntry({
  kind,
  who,
  verb,
  fact,
  thing,
  to,
  value,
  time,
  joined = false,
}: {
  /** A person set a fact, the Agent proposed one, or sections changed. */
  kind: "person" | "agent" | "sections"
  /** "You", "The Agent", a person's name. */
  who: string
  /** "set", "proposed", "added", "removed". */
  verb: string
  /** The fact changed; none when sections moved. */
  fact?: string
  /** The thing changed, by name. */
  thing: string
  /** Where sections went, by name: "added X to Y". */
  to?: string
  /** The value set or proposed. */
  value?: string
  /** "14:20". */
  time: string
  /** Another change of the same day follows: the rail runs on to it. */
  joined?: boolean
}) {
  const grey = (words: string) => (
    <span className="type-label text-muted-foreground">{words} </span>
  )
  const strong = (words: string) => (
    <span className="type-body-strong">{words} </span>
  )
  return (
    <li className="flex items-start gap-2">
      <div className="flex w-6 shrink-0 flex-col items-center self-stretch">
        <span className="flex size-5 items-center justify-center rounded-full border bg-background">
          <Icon name={ICON[kind]} className="size-3.5 text-foreground" />
        </span>
        {joined && <span className="w-px flex-1 bg-border" />}
      </div>
      <div
        className={
          joined
            ? "flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5 pb-3"
            : "flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5"
        }
      >
        <p className="text-strong-foreground">
          {strong(who)}
          {grey(verb)}
          {fact ? (
            <>
              {strong(fact)}
              {grey("on")}
              {strong(thing)}
            </>
          ) : (
            <>
              {strong(thing)}
              {to && (
                <>
                  {grey("to")}
                  {strong(to)}
                </>
              )}
            </>
          )}
        </p>
        {value && (
          <p className="type-meta break-words text-strong-foreground">
            {value}
          </p>
        )}
        <p className="type-micro text-muted-foreground">{time}</p>
      </div>
    </li>
  )
}
