/*
 * The network the sign-in page draws behind its card: invented lines over a
 * picture of the real map, each with the year of the map edition that first shows it, so the
 * network can be seen growing. No line here is a traced one.
 */

type Position = [number, number]

/** The editions the network grows through, oldest first. */
export const YEARS = [1929, 1937, 1947, 1955, 1965, 1977, 1997] as const

/**
 * The picture the lines are drawn on (`assets/basemap-us.webp`): its size in
 * pixels and the corners of the map it shows, so a place can be put on it.
 */
export const PICTURE = {
  width: 2560,
  height: 1600,
  west: -128.31637,
  south: 20.66639,
  east: -63.18363,
  north: 52.46001,
}

/** How far north a latitude is drawn on a Mercator map. */
const northing = (latitude: number) =>
  Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360))

/** Where a place is on the picture, in its pixels. */
export function onPicture([longitude, latitude]: Position): Position {
  const { width, height, west, south, east, north } = PICTURE
  return [
    ((longitude - west) / (east - west)) * width,
    ((northing(north) - northing(latitude)) /
      (northing(north) - northing(south))) *
      height,
  ]
}

const LINES: Record<(typeof YEARS)[number], Position[][]> = {
  1929: [
    [
      [-101.8, 35.2],
      [-99.5, 36.4],
      [-97.3, 37.7],
      [-94.6, 39.1],
    ],
    [
      [-93.7, 32.5],
      [-92.1, 32.5],
      [-90.2, 32.3],
      [-88, 33.2],
      [-86.8, 33.5],
    ],
    [
      [-80, 40.4],
      [-81.7, 41.5],
    ],
  ],
  1937: [
    [
      [-94.6, 39.1],
      [-91.5, 40.4],
      [-89.6, 40.9],
      [-87.7, 41.8],
    ],
    [
      [-101.8, 35.2],
      [-102.5, 37.5],
      [-104.2, 38.9],
      [-105, 39.7],
    ],
    [
      [-95.4, 29.8],
      [-94.4, 31.2],
      [-93.7, 32.5],
    ],
  ],
  1947: [
    [
      [-93.7, 32.5],
      [-90, 35.1],
      [-86.8, 36.2],
      [-84.5, 38],
      [-82, 39.3],
      [-80, 40.4],
      [-77, 40.3],
      [-75.2, 40],
      [-74, 40.7],
    ],
    [
      [-87.7, 41.8],
      [-85.7, 42.3],
      [-83, 42.3],
    ],
  ],
  1955: [
    [
      [-101.8, 35.2],
      [-104.5, 34.9],
      [-106.6, 35.1],
      [-109.5, 35],
      [-112.1, 34.6],
      [-114.6, 34.8],
      [-117, 34.5],
      [-118.2, 34],
    ],
    [
      [-97.3, 37.7],
      [-96.7, 40.8],
      [-96, 41.3],
      [-93.6, 41.6],
      [-93.3, 44.9],
    ],
  ],
  1965: [
    [
      [-86.8, 33.5],
      [-84.4, 33.7],
      [-82, 34],
      [-80.8, 35.2],
      [-78.6, 35.8],
      [-77.4, 37.5],
      [-77, 38.9],
    ],
    [
      [-118.2, 34],
      [-119.5, 35.4],
      [-121, 37],
      [-122.3, 37.8],
    ],
    [
      [-105, 39.7],
      [-108.5, 40.5],
      [-111.9, 40.8],
    ],
  ],
  1977: [
    [
      [-111.9, 40.8],
      [-114.5, 42.8],
      [-116.2, 43.6],
      [-119, 45.8],
      [-122.6, 45.5],
      [-122.3, 47.6],
    ],
    [
      [-93.3, 44.9],
      [-96.8, 46.9],
      [-100.8, 46.8],
      [-103.6, 48.1],
    ],
    [
      [-74, 40.7],
      [-72.7, 41.8],
      [-71.1, 42.4],
    ],
  ],
  1997: [
    [
      [-84.4, 33.7],
      [-83.2, 30.8],
      [-82, 29.2],
      [-81.4, 28.5],
    ],
    [
      [-95.4, 29.8],
      [-97.7, 30.3],
      [-98.5, 29.4],
      [-99.5, 27.5],
    ],
    [
      [-83, 42.3],
      [-79, 43.1],
      [-76.1, 43],
      [-73.8, 42.7],
      [-71.1, 42.4],
    ],
    [
      [-103.6, 48.1],
      [-108.5, 45.8],
      [-111, 45.7],
      [-111.9, 40.8],
    ],
  ],
}

/** Every edition's invented lines, each as a path on the picture. */
export const GROWTH = YEARS.map((year) => ({
  year,
  paths: LINES[year].map((line) =>
    line
      .map(onPicture)
      .map(
        ([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`
      )
      .join("")
  ),
}))
