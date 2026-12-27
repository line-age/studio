import { useEffect, useEffectEvent, useRef } from "react"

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
  const pointing = useRef(false)
  const point = (on: boolean) => {
    pointing.current = on
    onPoint?.(on)
  }
  const left = useEffectEvent(() => {
    if (pointing.current) onPoint?.(false)
  })
  useEffect(() => () => left(), [])
  return (
    <button
      type="button"
      title={name}
      onClick={onPress}
      onPointerEnter={() => point(true)}
      onPointerLeave={() => point(false)}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) point(true)
      }}
      onBlur={() => point(false)}
      className="inline-flex h-5 max-w-full min-w-0 items-center gap-1 rounded-full border bg-card pr-2 pl-1.5 align-middle type-label-strong text-strong-foreground transition-colors duration-100 outline-none hover:bg-band focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon name={icon} className="size-3.5 text-muted-foreground" />
      <span className="truncate">{name}</span>
    </button>
  )
}
