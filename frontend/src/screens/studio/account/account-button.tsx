import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

import { PersonAvatar } from "./person-avatar"

/**
 * Who is using Studio, at the right end of the dark top bar: the Avatar
 * alone (Figma TopBar `4:97`, Avatar `4:73`). It opens the account menu;
 * the open state is the trigger's own `data-popup-open`.
 */
export function AccountButton({
  name,
  picture,
  className,
  ...props
}: {
  /** The person's name, "Local developer", or the sample's invented person. */
  name: string
  /** The person's GitHub picture, when signed in. */
  picture?: string
} & ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label={`Account: ${name}`}
      className={cn(
        "flex size-control-xs shrink-0 items-center justify-center rounded-full transition-colors duration-100 outline-none hover:bg-topbar-hover focus-visible:ring-2 focus-visible:ring-ring/50 active:bg-topbar-pressed data-popup-open:bg-topbar-pressed",
        className
      )}
      {...props}
    >
      <PersonAvatar name={name} picture={picture} />
    </button>
  )
}
