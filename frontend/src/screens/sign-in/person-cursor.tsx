import { cn } from "@/lib/utils"

const TONE = {
  rose: { arrow: "text-presence-1", tag: "bg-presence-1" },
  teal: { arrow: "text-presence-2", tag: "bg-presence-2" },
} as const

/**
 * An invented person's pointer and name, hovering a few pixels about one spot
 * on the sign-in page's picture, as a hand resting on a mouse does. Decoration only: hidden from
 * assistive technology, takes no pointer, and stands at the path's start
 * under reduced motion.
 */
export function PersonCursor({
  name,
  tone,
  x,
  y,
  seconds = 7,
  delay = 0,
  className,
}: {
  /** The first name on the tag. Invented. */
  name: string
  /** One of the two presence colours, which mean nothing else in Studio. */
  tone: keyof typeof TONE
  /** Where the pointer's tip rests, in the picture's pixels. */
  x: number
  y: number
  /** How long one round of the hover takes. */
  seconds?: number
  /** How far into its hover the pointer starts, in seconds, so two never move in step. */
  delay?: number
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute animate-[person-hover_ease-in-out_infinite] motion-reduce:animate-none",
        className
      )}
      style={{
        left: x - 3,
        top: y - 3,
        animationDuration: `${seconds}s`,
        animationDelay: `${-delay}s`,
      }}
    >
      <svg
        width={22}
        height={22}
        viewBox="0 0 22 22"
        className={TONE[tone].arrow}
      >
        <path
          d="M3.2 2.6 L19.2 11.4 L12.3 13.6 Q11.6 13.85 11.2 14.45 L7.5 20 Z"
          fill="currentColor"
          className="stroke-card"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={cn(
          "absolute top-4.25 left-3.75 rounded-full px-1.75 py-px type-micro-strong whitespace-nowrap text-primary-foreground shadow-map-control",
          TONE[tone].tag
        )}
      >
        {name}
      </span>
    </div>
  )
}
