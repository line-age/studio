import { StrictMode } from "react"
import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Session } from "@/data/session"
import { forgetSignInEnded, studioFetch } from "@/data/session"

import { SessionGate } from "./session-gate"
import { SignInAgain } from "./sign-in-again"
import { SignInScreen } from "./sign-in-screen"

afterEach(() => {
  forgetSignInEnded()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  window.history.replaceState(null, "", "/")
})

/** Studio on store's data, with who is using it already known. */
const gate = (session: Session) => {
  vi.stubEnv("VITE_DATA_SOURCE", "store")
  return render(
    <SessionGate load={() => Promise.resolve(session)}>
      <p>The Studio screen</p>
    </SessionGate>
  )
}

const refused = () =>
  vi.stubGlobal("fetch", () =>
    Promise.resolve(new Response("", { status: 401 }))
  )

describe("SessionGate", () => {
  it("opens Studio on the sample without asking anybody", () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    render(
      <SessionGate>
        <p>The Studio screen</p>
      </SessionGate>
    )
    expect(screen.getByText("The Studio screen")).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("says Studio is opening until it knows who is using it", async () => {
    gate({ kind: "signed-out" })
    expect(screen.getByRole("status")).toHaveTextContent(
      "Opening Lineage Studio"
    )
    await screen.findByRole("heading", { name: "Sign in to Lineage Studio" })
    expect(screen.queryByText("Opening Lineage Studio")).not.toBeInTheDocument()
  })

  it("shows only the sign-in page to a person signed out", async () => {
    gate({ kind: "signed-out" })
    expect(
      await screen.findByRole("heading", { name: "Sign in to Lineage Studio" })
    ).toBeInTheDocument()
    expect(screen.queryByText("The Studio screen")).not.toBeInTheDocument()
  })

  it("opens Studio for a person signed in", async () => {
    gate({ kind: "signed-in", name: "Ada Example", login: "a" })
    expect(await screen.findByText("The Studio screen")).toBeInTheDocument()
  })

  it("opens Studio for Local developer", async () => {
    gate({ kind: "local" })
    expect(await screen.findByText("The Studio screen")).toBeInTheDocument()
  })

  it("asks to sign in again even when the 401 came back before the screen was up", async () => {
    refused()
    await studioFetch("/store/sections")
    gate({ kind: "signed-in", name: "Ada Example", login: "a" })
    expect(
      await screen.findByRole("dialog", { name: "Sign in again" })
    ).toBeInTheDocument()
  })

  it("does not ask Local developer to sign in again: there is no gate", async () => {
    gate({ kind: "local" })
    await screen.findByText("The Studio screen")
    refused()
    await act(() => studioFetch("/store/sections"))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("asks to sign in again over the screen when store answers 401", async () => {
    gate({ kind: "signed-in", name: "Ada Example", login: "a" })
    await screen.findByText("The Studio screen")
    refused()
    await act(() => studioFetch("/store/sections"))
    expect(
      await screen.findByRole("dialog", { name: "Sign in again" })
    ).toHaveAccessibleDescription(
      "Your sign-in ended. The map and what you selected stay as they are behind this window."
    )
    expect(screen.getByText("The Studio screen")).toBeInTheDocument()
  })
})

describe("SignInScreen", () => {
  /** The page's buttons, by name. */
  const buttons = () =>
    screen.queryAllByRole("button").map((button) => button.textContent)

  it("leaves for GitHub and back to the same view, saying it is signing in", async () => {
    window.history.replaceState(null, "", "/?c=u")
    const go = vi.fn()
    render(<SignInScreen session={{ kind: "signed-out" }} go={go} />)
    expect(buttons()).toEqual(["Continue with GitHub"])
    expect(
      screen.getByText(/Only members of the team can open Studio\./)
    ).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "Continue with GitHub" })
    )
    expect(go).toHaveBeenCalledWith("/auth/login?next=%2F%3Fc%3Du")
    expect(screen.getByRole("status")).toHaveTextContent("Signing in")
    expect(
      screen.getByText("Waiting for GitHub. This takes a few seconds.")
    ).toBeInTheDocument()
    // Nothing to press twice while it signs in.
    expect(buttons()).toEqual([])
  })

  it("starts over when the browser comes back to it from GitHub", async () => {
    render(<SignInScreen session={{ kind: "signed-out" }} go={vi.fn()} />)
    await userEvent.click(
      screen.getByRole("button", { name: "Continue with GitHub" })
    )
    expect(screen.getByRole("status")).toBeVisible()
    const back = Object.assign(new Event("pageshow"), { persisted: true })
    act(() => {
      window.dispatchEvent(back)
    })
    expect(
      screen.getByRole("button", { name: "Continue with GitHub" })
    ).toBeEnabled()
  })

  it("says which account is in no team, in a grey block, and offers another", async () => {
    const go = vi.fn()
    render(
      <SignInScreen
        session={{ kind: "not-in-team", login: "ada-example" }}
        go={go}
      />
    )
    expect(
      screen.getByRole("heading", { name: "Sign in to Lineage Studio" })
    ).toBeInTheDocument()
    expect(
      screen.getByText("ada-example is not in a team that can open Studio.")
    ).toBeInTheDocument()
    // Said, not alarmed.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(buttons()).toEqual(["Use another account"])
    await userEvent.click(
      screen.getByRole("button", { name: "Use another account" })
    )
    expect(go).toHaveBeenCalledWith("/auth/login?next=%2F&account=choose")
  })

  it("says GitHub did not answer, and that nothing changed", () => {
    render(<SignInScreen session={{ kind: "signed-out", failure: "github" }} />)
    expect(screen.getByRole("alert")).toHaveTextContent(
      "GitHub did not answer.You are not signed in. Nothing was changed."
    )
    expect(buttons()).toEqual(["Try again"])
  })

  it("tries again after a failed sign-in", async () => {
    const go = vi.fn()
    render(
      <SignInScreen
        session={{ kind: "signed-out", failure: "github" }}
        go={go}
      />
    )
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(go).toHaveBeenCalledWith("/auth/login?next=%2F")
  })

  it("says when Studio's own sign-in did not answer", () => {
    render(
      <SignInScreen session={{ kind: "signed-out", failure: "unreachable" }} />
    )
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Studio's sign-in did not answer."
    )
  })

  it("credits Tight Line, with a link to its site", () => {
    render(<SignInScreen session={{ kind: "signed-out" }} />)
    expect(screen.getByText("Developed by")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /^Tight Line/ })).toHaveAttribute(
      "href",
      "https://tightlinesoftware.com/"
    )
  })

  it("names what Studio is beside the form", () => {
    render(<SignInScreen session={{ kind: "signed-out" }} />)
    expect(
      screen.getByRole("heading", {
        name: "The studio for traced network data.",
      })
    ).toBeInTheDocument()
  })
})

describe("SignInAgain", () => {
  it("signs in again and comes back to the same view", async () => {
    window.history.replaceState(null, "", "/?sel=s-1")
    const go = vi.fn()
    render(<SignInAgain open go={go} />)
    await userEvent.click(
      screen.getByRole("button", { name: "Sign in with GitHub" })
    )
    expect(go).toHaveBeenCalledWith("/auth/login?next=%2F%3Fsel%3Ds-1")
  })

  it("cannot be closed with Escape", async () => {
    render(<SignInAgain open />)
    await userEvent.keyboard("{Escape}")
    expect(
      screen.getByRole("dialog", { name: "Sign in again" })
    ).toBeInTheDocument()
  })
})

describe("Coming back from the gate", () => {
  it("names the account in no team, and keeps the view without the gate's words", async () => {
    window.history.replaceState(
      null,
      "",
      "/?sc=all&sign_in=not_in_team&login=ada-example"
    )
    vi.stubEnv("VITE_DATA_SOURCE", "store")
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    render(
      <StrictMode>
        <SessionGate>
          <p>The Studio screen</p>
        </SessionGate>
      </StrictMode>
    )
    expect(
      screen.getByText("ada-example is not in a team that can open Studio.")
    ).toBeInTheDocument()
    expect(window.location.search).toBe("?sc=all")
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
