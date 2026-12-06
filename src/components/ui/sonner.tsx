import { useTheme } from "next-themes"
import { Toaster as Sonner, toast as sonnerToast } from "sonner"
import { claimSessionExpiryNotice, isSessionExpired } from "@/lib/sessionExpiry"

type ToasterProps = React.ComponentProps<typeof Sonner>

const originalErrorToast = sonnerToast.error.bind(sonnerToast)

sonnerToast.error = (...args) => {
  const message = args[0]
  if (isSessionExpired()) {
    if (typeof message !== "string" || !message.toLowerCase().startsWith("session expired")) {
      return
    }
    if (!claimSessionExpiryNotice()) return
  }

  return originalErrorToast(...args)
}

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position="top-right"
      closeButton
      visibleToasts={4}
      toastOptions={{
        duration: 4500,
        classNames: {
          toast:
            "group toast group-[.toaster]:rounded-xl group-[.toaster]:border group-[.toaster]:bg-background/95 group-[.toaster]:text-foreground group-[.toaster]:shadow-xl group-[.toaster]:backdrop-blur",
          title: "group-[.toast]:font-semibold group-[.toast]:text-sm",
          description: "group-[.toast]:text-muted-foreground group-[.toast]:text-sm",
          success:
            "group-[.toaster]:border-emerald-500/30 group-[.toaster]:bg-emerald-50/95 group-[.toaster]:text-emerald-950 dark:group-[.toaster]:bg-emerald-950/95 dark:group-[.toaster]:text-emerald-50",
          error:
            "group-[.toaster]:border-destructive/30 group-[.toaster]:bg-background/95 group-[.toaster]:text-foreground",
          warning:
            "group-[.toaster]:border-amber-500/30 group-[.toaster]:bg-amber-50/95 group-[.toaster]:text-amber-950 dark:group-[.toaster]:bg-amber-950/95 dark:group-[.toaster]:text-amber-50",
          info:
            "group-[.toaster]:border-blue-500/30 group-[.toaster]:bg-blue-50/95 group-[.toaster]:text-blue-950 dark:group-[.toaster]:bg-blue-950/95 dark:group-[.toaster]:text-blue-50",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  )
}

export { Toaster, sonnerToast as toast }
