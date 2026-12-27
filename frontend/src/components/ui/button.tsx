import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding type-label-strong whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:ring-offset-2 focus-visible:ring-offset-background active:bg-primary-pressed",
        outline:
          "border-border bg-background text-strong-foreground hover:bg-hover active:bg-secondary-hover aria-expanded:bg-hover dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-secondary-pressed aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        // The redesign's "ghost on": a quiet action in force (aria-pressed).
        ghost:
          "text-foreground hover:bg-hover active:bg-secondary-hover aria-expanded:bg-hover aria-pressed:bg-primary-subtle aria-pressed:text-primary aria-pressed:hover:bg-selected-hover dark:hover:bg-muted/50",
        // An icon button on a panel heading.
        tile: "bg-input text-foreground hover:bg-secondary-hover active:bg-secondary-pressed aria-expanded:bg-secondary-hover aria-pressed:bg-primary-subtle aria-pressed:text-primary aria-pressed:hover:bg-selected-hover",
        destructive:
          "bg-destructive-subtle text-destructive hover:bg-destructive-subtle-hover focus-visible:border-destructive/40 focus-visible:ring-destructive/20 active:bg-destructive-subtle-pressed dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-control-xs gap-1.5 px-2 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
        xs: "h-control-2xs gap-1 rounded-md px-1.5 type-micro-strong has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-control-xs gap-1.5 px-2 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
        lg: "h-control gap-1.5 px-3 type-body-strong has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-4",
        icon: "size-control-xs [&_svg:not([class*='size-'])]:size-4",
        "icon-xs":
          "size-control-2xs rounded-md [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-control-xs [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-control [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
