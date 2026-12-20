import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

/** Opens the Agent from the top bar, as a person does: Studio opens with it closed. */
export async function openAgent() {
  const button = await screen.findByRole("button", { name: /^Agent/ })
  if (button.getAttribute("aria-pressed") !== "true")
    await userEvent.click(button)
}
