import { Toaster as Sonner, type ToasterProps } from "sonner"

import { Icon } from "@/components/icons/icon"

/*
 * shadcn's Sonner as a light card, like the popovers (the owner, 2026-12-26;
 * Figma Toast `21:2368`): at the bottom centre, one at a time, gone after 5 s. Only for something a
 * person did by hand; what the Agent did is a line in the chat. Done and
 * done-and-kept lead with a green check, a failure with a red warning mark
 * and stays until closed (`toastFailed` in `components/toast.tsx`); a plain
 * one has no mark. `--toast-bottom` lifts it over a bar at the foot (`index.css`). The marks are the owner's (2026-12-13): Figma draws a red
 * bar on a failure and no mark on the others. One light theme (frontend/AGENTS.md).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      position="bottom-center"
      offset={{ bottom: "var(--toast-bottom)" }}
      mobileOffset={{ bottom: "var(--toast-bottom)" }}
      gap={8}
      visibleToasts={1}
      duration={5000}
      closeButton
      className="toaster group"
      icons={{
        success: (
          <span className="flex size-5 items-center justify-center rounded-full bg-state-cited-subtle">
            <Icon name="check" className="size-3.5 text-state-cited" />
          </span>
        ),
        info: null,
        warning: null,
        error: (
          <span className="flex size-5 items-center justify-center rounded-full bg-state-rejected-subtle">
            <Icon name="warning" className="size-3.5 text-state-rejected" />
          </span>
        ),
        close: <Icon name="close" className="size-3" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "cn-toast relative flex w-[var(--width)] max-w-[calc(100vw-24px)] items-center gap-2.5 rounded-xl border border-border bg-popover py-2.5 pr-9 pl-3 text-popover-foreground shadow-float",
          icon: "flex shrink-0 items-center empty:hidden",
          content: "flex min-w-0 flex-1 flex-col gap-px",
          title: "type-label-strong text-strong-foreground",
          description: "type-meta text-muted-foreground",
          actionButton:
            "h-control-xs shrink-0 rounded-lg border border-border bg-background px-2 type-label-strong text-strong-foreground transition-colors duration-100 hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          cancelButton:
            "shrink-0 rounded-sm type-label text-muted-foreground hover:text-strong-foreground",
          closeButton:
            "absolute top-1/2 right-2 flex size-5 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-hover hover:text-strong-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        },
      }}
      style={{ "--width": "400px" } as React.CSSProperties}
      {...props}
    />
  )
}

export { Toaster }
