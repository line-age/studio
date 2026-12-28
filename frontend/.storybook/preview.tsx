import type { Preview } from "@storybook/react-vite"

import { TooltipProvider } from "../src/components/ui/tooltip"
import { loadStateOutlines } from "../src/data/us-states"
import { cn } from "../src/lib/utils"
import "../src/index.css"

/**
 * How wide a story is drawn, set per component or story with
 * `parameters: { width: "chat" }`. The names are the places a part lives on
 * the screen: the left panel (the default), the right panel, the Agent chat at
 * 440 and widened to 720, the map's centre at 784, or as wide as the part
 * itself.
 */
const WIDTHS = {
  "panel-left": "w-panel-left",
  "panel-right": "w-panel-right",
  chat: "w-110",
  "chat-wide": "w-180",
  // The centre at the 1728 screen: the map and its bar.
  map: "w-196",
  // The whole window, for a whole screen.
  screen: "w-full p-0",
  fit: "w-max",
} as const

export type StoryWidth = keyof typeof WIDTHS

const preview: Preview = {
  // A docs page per component: its props and every story.
  tags: ["autodocs"],
  loaders: [() => loadStateOutlines()],
  // The app's one light theme, at the width the story asks for.
  decorators: [
    (Story, { parameters }) => (
      <TooltipProvider>
        <div
          className={cn(
            "bg-background p-3 text-foreground",
            WIDTHS[(parameters.width as StoryWidth) ?? "panel-left"]
          )}
        >
          <Story />
        </div>
      </TooltipProvider>
    ),
  ],
  parameters: {
    layout: "padded",
    // Every story is also checked for accessibility (axe): a problem fails
    // the test, in `pnpm test`, in CI and in the MCP `test-run`.
    a11y: { test: "error" },
    // The sidebar: shared parts by what they do, then each screen's own parts
    // by where they sit (docs/design-system.md, "In code"). The groups are
    // held by src/test/story-groups.guard.test.ts.
    options: {
      storySort: {
        method: "alphabetical",
        order: [
          "Foundations",
          ["Theme", "Icon"],
          "Buttons",
          ["All buttons", "Button", "IconButton"],
          "Forms",
          "Menus and pop-ups",
          "Labels",
          "Feedback",
          "Layout",
          "Sign in",
          "Studio",
          [
            "Screen",
            "Top bar",
            "List",
            "Map",
            "Table",
            "Details",
            "Agent",
            "Help",
          ],
        ],
      },
    },
  },
}

export default preview
