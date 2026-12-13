import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { Session } from "@/data/session"
import { SessionContext } from "@/data/session-context"

import { AccountMenu } from "./account-menu"

function account(session: Session | null, onSignOut = vi.fn()) {
  render(
    <SessionContext value={session}>
      <AccountMenu onSignOut={onSignOut} />
    </SessionContext>
  )
  return onSignOut
}

const ada: Session = {
  kind: "signed-in",
  name: "Ada Example",
  login: "ada-example",
}

describe("the account in the top bar", () => {
  it("shows who is signed in, as their initials", () => {
    account(ada)
    expect(
      screen
        .getByRole("button", { name: "Account: Ada Example" })
        .querySelector("[data-initials]")
    ).toHaveAttribute("data-initials", "AE")
  })

  it("names the person and their GitHub login in the menu", async () => {
    account(ada)
    await userEvent.click(screen.getByRole("button", { name: /Account/ }))
    expect(await screen.findByText("@ada-example")).toBeInTheDocument()
  })

  it("shows Local developer, with nothing to sign out of", async () => {
    account({ kind: "local" })
    await userEvent.click(
      screen.getByRole("button", { name: "Account: Local developer" })
    )
    expect(
      await screen.findByText("No sign-in on this machine")
    ).toBeInTheDocument()
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument()
  })

  // What the open menu shows is in its stories; here, what Sign out does.
  it("signs out on Sign out", async () => {
    const onSignOut = account(ada)
    await userEvent.click(screen.getByRole("button", { name: /Account/ }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Sign out" })
    )
    expect(onSignOut).toHaveBeenCalledOnce()
  })

  it("shows an invented person on the sample, and says there is no sign-in", async () => {
    account({ kind: "sample" })
    await userEvent.click(
      screen.getByRole("button", { name: "Account: Sample person" })
    )
    expect(
      await screen.findByText(
        "This is the invented sample. There is no sign-in."
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument()
  })

  it("shows nobody with no session above it", () => {
    account(null)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})
