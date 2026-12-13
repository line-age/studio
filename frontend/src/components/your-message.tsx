import type { ReactNode } from "react"

/**
 * What the person sent (Figma YourMessage, `8:790`): hugs its text, on the
 * right, in the accent colour. The Agent's answer is plain text, no bubble.
 */
export function YourMessage({ children }: { children: ReactNode }) {
  return (
    <p className="max-w-75 self-end rounded-t-2xl rounded-br-sm rounded-bl-2xl bg-primary px-3 py-1.5 type-body break-words text-primary-foreground">
      {children}
    </p>
  )
}
