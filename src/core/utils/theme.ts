/**
 * @prettier
 */

export const DARK_MODE_CLASS = "dark-mode"

type ThemeOptions = { defaultMode?: string } | null | undefined

/**
 * Applies the configured default color mode to the document.
 * "light" (default) leaves the document untouched, so an embedder that sets
 * the `dark-mode` class on <html> itself keeps working.
 */
export const applyDefaultMode = (theme: ThemeOptions): void => {
  if (typeof document === "undefined") return

  const mode = theme?.defaultMode
  const root = document.documentElement

  if (mode === "dark") {
    root.classList.add(DARK_MODE_CLASS)
  } else if (
    mode === "system" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    root.classList.add(DARK_MODE_CLASS)
  }
}
