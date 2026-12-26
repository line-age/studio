import { Icon, type IconName } from "@/components/icons/icon"
import { cn } from "@/lib/utils"

export function ReferencePill({
  icon,
  name,
  detail,
  title = detail ? `${name} · ${detail}` : name,
  quiet = false,
  onRemove,
  removeLabel = `Remove ${title}`,
}: {
  icon: IconName
  name: string
  detail?: string
  title?: string
  quiet?: boolean
  onRemove?: () => void
  removeLabel?: string
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-control-xs max-w-full min-w-0 items-center gap-1.25 rounded-full border pl-2 whitespace-nowrap",
        onRemove ? "pr-0.5" : "pr-2.5",
        quiet ? "text-muted-foreground" : "bg-card text-strong-foreground"
      )}
    >
      <Icon name={icon} className="size-3.5 text-muted-foreground" />
      <span className="sr-only">{title}</span>
      <span
        aria-hidden
        className={cn(
          "max-w-48 truncate",
          quiet ? "type-label" : "type-label-strong"
        )}
      >
        {name}
      </span>
      {detail && (
        <span
          aria-hidden
          className="max-w-48 truncate type-label text-muted-foreground"
        >
          {detail}
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={onRemove}
          className="flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-100 outline-none hover:bg-hover hover:text-strong-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon name="close" className="size-3" />
        </button>
      )}
    </span>
  )
}
