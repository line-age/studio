import { cn } from "@/lib/utils"

const TONE = {
  blue: { arrow: "text-chart-4", tag: "bg-chart-4 text-strong-foreground" },
  slate: { arrow: "text-chart-5", tag: "bg-chart-5 text-primary-foreground" },
} as const

/**
 * An invented person's pointer and name, drifting slowly back and forth
 * along `path` on the sign-in page's picture. Decoration only: hidden from
 * assistive technology, takes no pointer, and stands at the path's start
 * under reduced motion.
 */
export function PersonCursor({
  name,
  tone,
  path,
  seconds,
  delay = 0,
  className,
}: {
  /** The first name on the tag. Invented. */
  name: string
  /** One of two neutral token colours; no state colour, since those mean something in Studio. */
  tone: keyof typeof TONE
  /** An SVG path, in the picture's pixels, that the pointer's tip follows there and back. */
  path: string
  /** How long one way along the path takes. */
  seconds: number
  /** How far into its drift the pointer starts, in seconds, so two never move in step. */
  delay?: number
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute top-0 left-0 animate-[person-drift_ease-in-out_infinite_alternate] motion-reduce:animate-none",
        className
      )}
      style={{
        offsetPath: `path("${path}")`,
        offsetRotate: "0deg",
        offsetAnchor: "3px 3px",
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
          "absolute top-4.25 left-3.75 rounded-full px-1.75 py-px type-micro-strong whitespace-nowrap shadow-map-control",
          TONE[tone].tag
        )}
      >
        {name}
      </span>
    </div>
  )
}
