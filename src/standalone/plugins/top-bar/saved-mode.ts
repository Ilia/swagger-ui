/**
 * @prettier
 */
export const SAVED_MODE_KEY = "swagger-ui-theme"

export function readSavedMode(): "light" | "dark" | undefined {
  try {
    const value = window.localStorage.getItem(SAVED_MODE_KEY)
    return value === "light" || value === "dark" ? value : undefined
  } catch {
    return undefined
  }
}

export function saveMode(isDarkMode: boolean): void {
  try {
    window.localStorage.setItem(SAVED_MODE_KEY, isDarkMode ? "dark" : "light")
  } catch {
    // Storage is blocked or full: the choice then lasts only until reload.
    // Drop the older saved value too, so a reload doesn't bring it back.
    try {
      window.localStorage.removeItem(SAVED_MODE_KEY)
    } catch {
      // Nothing more to do.
    }
  }
}
