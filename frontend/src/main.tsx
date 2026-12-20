import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import { App } from "./App.tsx"
import { readStartSettings } from "./data/settings"

const root = document.getElementById("root")
if (!root) throw new Error("index.html has no #root to render into.")

void readStartSettings().then(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
})
