import { useWords } from "../words-context"
import { MapLine } from "./map-line"

/** A colour the map gives a pipeline, and the name it stands for. */
interface KeyColour {
  label: string
  color: string
}

/** How many colours the key names before "n more". */
const SHOWN = 2

/**
 * The map key at the bottom left of the map, above the scale bar (Figma
 * MapKey, `14:1473`): how lines are drawn, and once pipelines have colours,
 * what the colours stand for. Colour only changes the hue: dash and weight
 * keep their meaning.
 */
export function MapKey({
  colours = [],
}: {
  /** The pipelines given a colour, in the list's order. None: "Colour=none". */
  colours?: readonly KeyColour[]
}) {
  const w = useWords()
  return (
    <section
      aria-label="Map key"
      className="flex flex-col items-start gap-1.25 rounded-lg border bg-background px-2.5 py-2"
    >
      <h2 className="type-micro-strong text-muted-foreground">Map key</h2>
      <ul className="flex flex-col gap-1.25">
        <Row kind="placed">{`In a ${w.line}`}</Row>
        <Row kind="unplaced">{`In no ${w.line}`}</Row>
        <Row kind="unknown">A fact is Unknown</Row>
        <Row kind="proposed">Proposed</Row>
      </ul>
      {colours.length > 0 && (
        <>
          <h3 className="type-micro-strong text-muted-foreground">
            Colour: the {w.line}
          </h3>
          <ul className="flex max-w-56 flex-wrap gap-x-2 gap-y-1">
            {colours.slice(0, SHOWN).map((colour) => (
              <li
                key={colour.label}
                className="flex min-w-0 items-center gap-1.25"
              >
                <span
                  aria-hidden="true"
                  className="h-0.75 w-3.5 shrink-0 rounded-sm"
                  style={{ backgroundColor: colour.color }}
                />
                <span className="truncate type-meta text-foreground">
                  {colour.label}
                </span>
              </li>
            ))}
          </ul>
          {colours.length > SHOWN && (
            <p className="type-micro text-muted-foreground">
              {colours.length - SHOWN} more
            </p>
          )}
        </>
      )}
    </section>
  )
}

function Row({
  kind,
  children,
}: {
  kind: Parameters<typeof MapLine>[0]["kind"]
  children: string
}) {
  return (
    <li className="flex items-center gap-2">
      <MapLine kind={kind} />
      <span className="type-meta whitespace-nowrap text-foreground">
        {children}
      </span>
    </li>
  )
}
