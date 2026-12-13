/**
 * The bottom right of the map (Figma Attribution, `14:1550`): the basemap's
 * credit, each a link to its terms, as Mapbox and OpenStreetMap ask. No
 * wordmark (the owner, 2026-12-13); the Mapbox logo stays at the bottom left.
 */
export function MapAttribution() {
  const link =
    "rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
  return (
    <div className="flex gap-2 rounded-sm bg-background/80 px-1 type-micro whitespace-nowrap text-foreground">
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
    </div>
  )
}
