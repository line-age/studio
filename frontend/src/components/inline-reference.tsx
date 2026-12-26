import { Icon, type IconName } from "@/components/icons/icon"
export function InlineReference({
  icon,
  name,
  onPress,
  onPoint,
}: {
  icon: IconName
  name: string
  onPress: () => void
  onPoint?: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      title={name}
      onClick={onPress}
      onPointerEnter={() => onPoint?.(true)}
      onPointerLeave={() => onPoint?.(false)}
      onFocus={() => onPoint?.(true)}
      onBlur={() => onPoint?.(false)}
      className="inline-flex h-5 max-w-full min-w-0 items-center gap-1 rounded-full border bg-card pr-2 pl-1.5 align-middle type-label-strong text-strong-foreground transition-colors duration-100 outline-none hover:bg-band focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon name={icon} className="size-3.5 text-muted-foreground" />
      <span className="truncate">{name}</span>
    </button>
  )
}
