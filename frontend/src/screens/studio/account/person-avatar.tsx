import { useState } from "react"

import { cn } from "@/lib/utils"

/** The first letters of the first and last word of a name: "Ada Example" is AE. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words[0]?.[0] ?? ""
  const last = words.length > 1 ? (words[words.length - 1][0] ?? "") : ""
  return (first + last).toUpperCase()
}

/**
 * Who is using Studio, as a circle (Figma Avatar, `4:73`): the person's
 * GitHub picture when there is one and it loads, otherwise their initials.
 * Local developer and the sample's invented person show initials only.
 */
export function PersonAvatar({
  name,
  picture,
  size = "sm",
}: {
  /** Whose initials: "Ada Example" shows AE. */
  name: string
  /** The person's GitHub picture. Its initials show until it loads, and if it fails. */
  picture?: string
  /** `sm` (22) in the top bar, `default` (32) in the account menu. */
  size?: "sm" | "default"
}) {
  const [failed, setFailed] = useState(false)
  return (
    // The initials are drawn, not written: the button around it is named by
    // the person's whole name, and a text "AE" would not be part of it.
    <span
      aria-hidden="true"
      data-initials={initials(name)}
      className={cn(
        "before:content-[attr(data-initials)]",
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground text-primary-foreground select-none",
        size === "sm"
          ? "size-5.5 type-micro-strong"
          : "size-8 type-label-strong"
      )}
    >
      {picture && !failed && (
        <img
          src={picture}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </span>
  )
}
