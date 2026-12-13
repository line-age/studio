/**
 * The bottom right of the map (Figma Attribution, `14:1550`): the app's
 * wordmark and the basemap's credit, each credit a link to its terms, as
 * Mapbox and OpenStreetMap ask.
 */
export function MapAttribution() {
  const link =
    "rounded-sm hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
  return (
    <div className="flex items-center gap-2.5 rounded-sm bg-background/80 px-1 whitespace-nowrap">
      <span className="type-title text-strong-foreground">Lineage</span>
      <span className="flex gap-2 type-micro text-foreground">
        <a
          href="https://www.mapbox.com/about/maps/"
          target="_blank"
          rel="noreferrer"
          className={link}
        >
          © Mapbox
        </a>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className={link}
        >
          © OpenStreetMap
        </a>
      </span>
    </div>
  )
}
