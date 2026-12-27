import { Icon, type IconName } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"

export interface ContextRow {
  id: string
  icon: IconName
  label: string
  value: string
  note?: string
  title?: string
}

export function ContextCard({
  rows,
  onRemove,
  onClear,
  onPick,
}: {
  rows: readonly ContextRow[]
  onRemove: (id: string) => void
  onClear: () => void
  onPick?: () => void
}) {
  return (
    <section
      aria-label="Context for this chat"
      className="flex w-full max-w-140 flex-col gap-2 rounded-lg border border-border bg-background pb-2.5"
    >
      <header className="flex items-center gap-2 pt-2 pr-1.5 pl-2.5">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-agent-working-subtle text-agent-working">
          <Icon name="focus" />
        </span>
        <h3 className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
          Context for this chat
        </h3>
        {rows.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            Clear
          </Button>
        )}
      </header>
      {rows.length > 0 && (
        <ul
          tabIndex={rows.length > SHOWN ? 0 : undefined}
          aria-label="Sent with your next question"
          className="flex max-h-36 flex-col gap-2 overflow-y-auto px-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {rows.map((row) => (
            <li
              key={row.id}
              title={row.title}
              className="flex shrink-0 items-center gap-2 type-label"
            >
              <Icon name={row.icon} className="text-muted-foreground" />
              <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                <span className="shrink-0 text-muted-foreground">
                  {row.label}
                </span>
                <span className="truncate type-label-strong text-strong-foreground">
                  {row.value}
                </span>
                {row.note && (
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {row.note}
                  </span>
                )}
              </span>
              <button
                type="button"
                aria-label={`Take off ${row.label.toLowerCase()} ${row.value}`}
                onClick={() => onRemove(row.id)}
                className="flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon name="close" className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {onPick && (
        <button
          type="button"
          onClick={onPick}
          className="ml-2.5 flex items-center gap-1 self-start rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon name="plus" className="size-3" />
          Pick on the map
        </button>
      )}
    </section>
  )
}

const SHOWN = 6
