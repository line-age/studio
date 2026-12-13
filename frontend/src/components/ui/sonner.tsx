import { Toaster as Sonner, type ToasterProps } from "sonner"

import { Icon } from "@/components/icons/icon"

/*
 * shadcn's Sonner in the redesign's look (Figma Toast, `21:2368`): dark, at
 * the bottom centre, one at a time, gone after 5 s. Only for something a
 * person did by hand; what the Agent did is a line in the chat. Done and
 * done-and-kept lead with a green check, a failure with a red warning mark
 * and stays until closed (`toastFailed` in `components/toast.tsx`); a plain
 * one has no mark. The marks are the owner's (2026-12-13): Figma draws a red
 * bar on a failure and no mark on the others. Both colours keep 3:1 on the
 * dark toast. One light theme (frontend/AGENTS.md).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      position="bottom-center"
      offset={{ bottom: 16 }}
      gap={8}
      visibleToasts={1}
      duration={5000}
      closeButton
      className="toaster group"
      icons={{
        success: <Icon name="check" className="text-state-cited" />,
        info: null,
        warning: null,
        error: <Icon name="warning" className="text-state-rejected" />,
        close: <Icon name="close" className="size-3" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "cn-toast relative flex w-[var(--width)] max-w-[calc(100vw-24px)] items-center gap-3 rounded-xl bg-dark py-2 pr-8 pl-3 text-primary-foreground shadow-float",
          icon: "flex shrink-0 items-center empty:hidden",
          content: "flex min-w-0 flex-1 flex-col gap-px",
          title: "type-label-strong",
          description: "type-meta text-off-foreground",
          actionButton:
            "shrink-0 rounded-sm type-label-strong text-primary-foreground underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
          cancelButton:
            "shrink-0 rounded-sm type-label text-off-foreground hover:text-primary-foreground",
          closeButton:
            "absolute top-1/2 right-2.5 flex size-4 -translate-y-1/2 items-center justify-center rounded-sm text-primary-foreground hover:bg-dark-raised focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        },
      }}
      style={{ "--width": "320px" } as React.CSSProperties}
      {...props}
    />
  )
}

export { Toaster }
