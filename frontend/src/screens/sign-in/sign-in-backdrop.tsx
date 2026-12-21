import { MapAttribution } from "../studio/map/map-attribution"
import { PersonCursor } from "./person-cursor"
import { SignInMap } from "./sign-in-map"

/**
 * What the sign-in page shows behind its card: a picture of Studio's map with
 * an invented network growing on it and two invented people's pointers
 * hovering over it, under a pale veil that mutes and softens the map so the
 * card stands apart. None of it can be pressed or reached, and it is hidden
 * from assistive technology; only the basemap's credit can be followed.
 */
export function SignInBackdrop() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div aria-hidden="true" inert className="absolute inset-0">
        <SignInMap />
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
