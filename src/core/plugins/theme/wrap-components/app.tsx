/**
 * @prettier
 */
import React, { useEffect, useLayoutEffect, useRef } from "react"

type Component = React.ComponentType<Record<string, unknown>>

export interface ThemeAppProps {
  getConfigs: () => { theme?: { defaultMode?: string } }
  themeSelectors: { isDarkMode: () => boolean | undefined }
  themeActions: { setDarkMode: (isDarkMode: boolean) => void }
  [prop: string]: unknown
}

// Never write on <body> or <html>: the class belongs to the element that
// Swagger UI is mounted in, so the host page keeps its own colours.
const isHostRoot = (el: Element) =>
  el === document.body || el === document.documentElement

/**
 * Resolves `theme.defaultMode` and puts `dark-mode` on the mount element, the
 * parent of a hidden span rendered next to the App. A layout effect writes it
 * before first paint. `theme.defaultMode` unset leaves the mode, and the class,
 * alone.
 */
const ThemeAppWrapper = (Original: Component) => {
  const ThemeApp = (props: ThemeAppProps) => {
    const { themeSelectors, themeActions, getConfigs } = props
    const ref = useRef<HTMLSpanElement>(null)
    const isDarkMode = themeSelectors.isDarkMode()

    useLayoutEffect(() => {
      // Read live: a child's componentDidMount may have set it in this commit.
      const current = themeSelectors.isDarkMode()
      const mode = getConfigs().theme?.defaultMode
      const value =
        current ??
        (mode === "dark"
          ? true
          : mode === "light"
            ? false
            : mode === "system"
              ? (window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ??
                false)
              : undefined)
      if (value === undefined) return
      if (current === undefined) themeActions.setDarkMode(value)
      const parent = ref.current?.parentElement
      if (parent && !isHostRoot(parent)) {
        parent.classList.toggle("dark-mode", value)
      }
    }, [isDarkMode])

    // Separate from the mode effect: React detaches `ref.current` before
    // passive cleanups run, so the parent is captured when this effect runs.
    useEffect(() => {
      const parent = ref.current?.parentElement
      return () => {
        if (parent && !isHostRoot(parent)) {
          parent.classList.remove("dark-mode")
        }
      }
    }, [])

    return (
      <>
        <Original {...props} />
        <span hidden ref={ref} />
      </>
    )
  }
  ThemeApp.displayName = `ThemeApp(${Original.displayName || Original.name || "Component"})`
  return ThemeApp
}

export default ThemeAppWrapper
