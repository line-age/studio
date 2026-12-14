/**
 * A source's words with its page (Figma `115:1700`, the Quote helper): on a
 * thin rule, the source, date and page above, the part that matched in bold.
 * Used by the journals widget and, with no caption, the source card.
 */
export function Quote({
  source,
  date,
  page,
  words,
  match,
}: {
  /** The journal or site: "Trade journal"; none where the card already says. */
  source?: string
  /** "12 June 1930". */
  date?: string
  /** "p. 41". */
  page?: string
  /** The words as the source prints them. */
  words: string
  /** The part of the words that matched, drawn in bold. */
  match?: string
}) {
  const at = match ? words.indexOf(match) : -1
  return (
    <figure className="flex gap-2.5">
      <span aria-hidden className="w-0.5 shrink-0 rounded-full bg-border" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {source ? (
          <figcaption className="flex items-baseline gap-1.5 type-micro text-muted-foreground">
            <span className="type-micro-strong text-strong-foreground">
              {source}
            </span>
            <span>{date}</span>
            <span className="flex-1" />
            <span>{page}</span>
          </figcaption>
        ) : null}
        <blockquote className="type-label text-foreground">
          {at < 0 || !match ? (
            words
          ) : (
            <>
              {words.slice(0, at)}
              <strong className="type-label-strong text-strong-foreground">
                {match}
              </strong>
              {words.slice(at + match.length)}
            </>
          )}
        </blockquote>
      </div>
    </figure>
  )
}
