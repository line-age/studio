import { lazy, Suspense } from "react"

import { MapAttribution } from "../studio/map/map-attribution"
import { mapboxToken } from "../studio/map/map-code"
import { PersonCursor } from "./person-cursor"

const SignInMap = lazy(() => import("./sign-in-map"))

/**
 * What the sign-in page shows behind its card: Studio's map with an invented
 * network growing on it and two invented people's pointers hovering over it,
 * under a pale veil that mutes and softens the map so the card stands apart.
 * None of it can be pressed or reached, and it is hidden from assistive
 * technology; only the basemap's credit can be followed. Without a map token
 * the page keeps its plain map colour and shows the card alone.
 */
export function SignInBackdrop() {
  const token = mapboxToken()
  if (token === null) return null
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div aria-hidden="true" inert className="absolute inset-0">
        <Suspense fallback={null}>
          <SignInMap token={token} />
        </Suspense>
        <div className="absolute inset-0 bg-background/40 backdrop-blur-[1px] backdrop-saturate-50" />
        <div className="absolute top-1/2 left-1/2 max-lg:hidden">
          <PersonCursor name="Julia" tone="rose" x={-350} y={-170} />
          <PersonCursor
            name="Jacob"
            tone="teal"
            x={310}
            y={130}
            seconds={8}
            delay={3}
          />
        </div>
      </div>
      <div className="absolute right-3 bottom-2">
        <MapAttribution />
      </div>
    </div>
  )
}
