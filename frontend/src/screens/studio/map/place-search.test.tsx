import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PlaceSearch } from "./place-search"

/*
 * The place search beside the map's Search a place tile. Mapbox is never
 * called: fetch is a stand-in that records the request and answers with
 * invented places.
 */

const answer = (names: string[]) => ({
  features: names.map((name, i) => ({
    properties: {
      mapbox_id: `place-${i}`,
      name,
      place_formatted: "Invented County, Nowhere",
      coordinates: { longitude: -97 + i, latitude: 36 },
    },
  })),
})

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

const answerWith = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })
  )

function renderSearch(token = "pk.test") {
  const onPick = vi.fn()
  const onClose = vi.fn()
  render(
    <PlaceSearch
      token={token}
      near={() => ({ center: [-97.5, 35.25] })}
      onPick={onPick}
      onClose={onClose}
    />
  )
  return { onPick, onClose }
}

describe("place search", () => {
  it("asks Mapbox's forward geocoder for five places near the map's centre, with the map's token", async () => {
    answerWith(answer(["Alder Springs"]))
    const user = userEvent.setup()
    renderSearch()
    await user.type(screen.getByRole("combobox", { name: "Place" }), "alder")
    await screen.findByRole("option", { name: /Alder Springs/ })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.origin + url.pathname).toBe(
      "https://api.mapbox.com/search/geocode/v6/forward"
    )
    expect(url.searchParams.get("q")).toBe("alder")
    expect(url.searchParams.get("limit")).toBe("5")
    expect(url.searchParams.get("proximity")).toBe("-97.5,35.25")
    expect(url.searchParams.get("access_token")).toBe("pk.test")
  })

  it("lists each place with its region, and the arrow keys and Enter pick one", async () => {
    answerWith(answer(["Alder Springs", "Birch Hollow", "Cedar Ford"]))
    const user = userEvent.setup()
    const { onPick } = renderSearch()
    const box = screen.getByRole("combobox", { name: "Place" })
    await user.type(box, "town")
    const first = await screen.findByRole("option", { name: /Alder Springs/ })
    expect(first).toHaveTextContent("Invented County, Nowhere")
    expect(first).toHaveAttribute("aria-selected", "true")
    await user.keyboard("{ArrowDown}{ArrowDown}")
    expect(screen.getByRole("option", { name: /Cedar Ford/ })).toHaveAttribute(
      "aria-selected",
      "true"
    )
    // Past the last, back to the first; up from the first, the last.
    await user.keyboard("{ArrowDown}")
    expect(first).toHaveAttribute("aria-selected", "true")
    await user.keyboard("{ArrowUp}{Enter}")
    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Cedar Ford", center: [-95, 36] })
    )
  })

  it("hides the last places, and Enter picks nothing, while a new search waits", async () => {
    answerWith(answer(["Alder Springs"]))
    const user = userEvent.setup()
    const { onPick } = renderSearch()
    const box = screen.getByRole("combobox", { name: "Place" })
    await user.type(box, "alder")
    await screen.findByRole("option", { name: /Alder Springs/ })
    await user.type(box, "x{Enter}")
    expect(screen.queryByRole("option")).toBeNull()
    expect(onPick).not.toHaveBeenCalled()
  })

  it("picks a place with a click", async () => {
    answerWith(answer(["Alder Springs", "Birch Hollow"]))
    const user = userEvent.setup()
    const { onPick } = renderSearch()
    await user.type(screen.getByRole("combobox", { name: "Place" }), "town")
    await user.click(await screen.findByRole("option", { name: /Birch/ }))
    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Birch Hollow" })
    )
  })

  it("closes with Esc", async () => {
    const user = userEvent.setup()
    const { onClose } = renderSearch()
    await user.type(screen.getByRole("combobox", { name: "Place" }), "{Escape}")
    expect(onClose).toHaveBeenCalled()
  })

  it("says when nothing is found, and when the search failed", async () => {
    answerWith(answer([]))
    const user = userEvent.setup()
    renderSearch()
    const box = screen.getByRole("combobox", { name: "Place" })
    await user.type(box, "zzz")
    expect(await screen.findByText("No places found")).toBeVisible()
    answerWith({ message: "Not allowed" }, 401)
    await user.type(box, "q")
    expect(
      await screen.findByText("Couldn't search places. Try again in a moment.")
    ).toBeVisible()
  })

  it("without a map token says so and sends nothing", async () => {
    renderSearch("")
    expect(screen.getByText("Place search needs a map token")).toBeVisible()
    expect(screen.getByRole("combobox", { name: "Place" })).toBeDisabled()
    await waitFor(() => expect(fetchMock).not.toHaveBeenCalled())
  })

  it("sends one request for a word typed quickly, not one per letter", async () => {
    answerWith(answer(["Alder Springs"]))
    const user = userEvent.setup()
    renderSearch()
    await user.type(screen.getByRole("combobox", { name: "Place" }), "alder")
    await screen.findByRole("option", { name: /Alder/ })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
