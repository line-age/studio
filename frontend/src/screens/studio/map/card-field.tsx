import { StatusWord } from "@/components/status-word"

/**
 * One attribute on the section card: a small label with its value under it
 * (Figma CardField, `6:170`). A value, a link to the thing it names, or
 * Unknown, the orange word with its dotted underline, never a blank.
 */
export function CardField({
  label,
  value,
  onOpen,
}: {
  /** The fact: "Owner". */
  label: string
  /** What holds now; null is Unknown. */
  value: string | null
  /** Given, the value is a link that opens what it names (a pipeline). */
  onOpen?: () => void
}) {
  return (
    <div className="flex min-w-0 flex-col gap-px">
      <dt className="type-meta text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate">
        {value === null ? (
          <StatusWord kind="unknown" />
        ) : onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="max-w-full truncate rounded-sm text-left type-label-strong text-link hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {value}
          </button>
        ) : (
          <span className="type-label-strong text-strong-foreground">
            {value}
          </span>
        )}
      </dd>
    </div>
  )
}
