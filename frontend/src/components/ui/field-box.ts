const rest =
  "rounded-lg border border-transparent bg-input type-label text-strong-foreground transition-colors duration-100 outline-none hover:border-border"

export const fieldBox = `${rest} placeholder:text-muted-foreground focus-visible:border-ring focus-visible:bg-background disabled:cursor-not-allowed disabled:opacity-50 aria-expanded:border-ring aria-expanded:bg-background aria-invalid:border-destructive aria-invalid:bg-background`

export const fieldGroupBox = `${rest} has-[input:focus-visible]:border-ring has-[input:focus-visible]:bg-background has-[input[aria-invalid=true]]:border-destructive has-[input[aria-invalid=true]]:bg-background`
