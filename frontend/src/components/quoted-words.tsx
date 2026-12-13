/**
 * What a lead or a finding opens to (Figma QuotedWords, `15:1478`): the
 * source's own words, then where they are and how sure the search is.
 */
export function QuotedWords({
  quote,
  source,
}: {
  /** The source's words, as the page has them; quoted here. */
  quote: string
  /** Where they are: "Trade journal, 1952 · p. 31 · how sure 0.41"; none when the line above says it. */
  source?: string
}) {
  return (
    <figure className="flex flex-col gap-0.5 py-0.5 pl-6">
      <blockquote className="type-meta text-strong-foreground">
        “{quote}”
      </blockquote>
      {source && (
        <figcaption className="type-micro text-muted-foreground">
          {source}
        </figcaption>
      )}
    </figure>
  )
}
