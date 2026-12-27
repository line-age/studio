import { Icon, type IconName } from "@/components/icons/icon"

export function ReferencePill({
  icon,
  name,
  detail,
  title = detail ? `${name} · ${detail}` : name,
}: {
  icon: IconName
  name: string
  detail?: string
  title?: string
}) {
  return (
    <span
      title={title}
      className="inline-flex h-control-xs max-w-full min-w-0 items-center gap-1.25 rounded-full border bg-card pr-2.5 pl-2 whitespace-nowrap text-strong-foreground"
    >
      <Icon name={icon} className="size-3.5 text-muted-foreground" />
      <span className="sr-only">{title}</span>
      <span aria-hidden className="max-w-48 truncate type-label-strong">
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
    </span>
  )
}
