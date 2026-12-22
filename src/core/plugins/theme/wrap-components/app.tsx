/**
 * @prettier
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react"

type Component = React.ComponentType<Record<string, unknown>>

export interface ThemeAppProps {
  getConfigs?: () => { theme?: { defaultMode?: string } }
  themeSelectors?: {
    isDarkMode: () => boolean | undefined
    followsSystem?: () => boolean
  }
  themeActions?: {
    setDarkMode: (isDarkMode: boolean) => void
    setSystemDarkMode?: (isDarkMode: boolean) => void
  }
  [prop: string]: unknown
}

// Never write on <body> or <html> (of the element's own document, which may be
// an iframe's): the class belongs to the element that Swagger UI is mounted in,
// so the host page keeps its own colours.
const isHostRoot = (el: Element) =>
  el === el.ownerDocument.body || el === el.ownerDocument.documentElement

const resolve = (mode?: string) =>
  mode === "dark"
    ? true
    : mode === "light"
      ? false
      : mode === "system"
        ? (window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ??
          false)
        : undefined

/**
 * Puts `dark-mode` on the mount element, the parent of a hidden span rendered
 * before the App. It records whether the element had the class before Swagger
 * UI rendered, sets the class from the theme state (else `theme.defaultMode`)
 * on mount and when the mode changes, puts back what was shown on a Suspense
 * reveal or StrictMode replay, and restores the recorded state on cleanup.
 * With the state and the mode both unset it leaves the class alone.
 *
 * While the mode follows the OS (`followsSystem`: `system`, until a choice) it
 * listens for `prefers-color-scheme` changes and stores them as a mode change.
 * The listener is its own effect, so it never takes part in a replay.
 */
const ThemeAppWrapper = (Original: Component) => {
  const ThemeApp = (props: ThemeAppProps) => {
    const { themeSelectors, themeActions, getConfigs } = props
    const span = useRef<HTMLSpanElement | null>(null)
    const hostHad = useRef<boolean>()
    const last = useRef<{ effective: boolean | undefined; shown: boolean }>()
    // Rendered before the App, so its ref attaches before any child's
    // componentDidMount (the toggle's) can add the class. Only the first
    // attach records: a Suspense reveal or a ref replay must not.
    const spanRef = useCallback((el: HTMLSpanElement | null) => {
      if (el && hostHad.current === undefined) {
        hostHad.current =
          el.parentElement?.classList.contains("dark-mode") ?? false
      }
      span.current = el
    }, [])
    const effective =
      themeSelectors?.isDarkMode?.() ??
      resolve(getConfigs?.().theme?.defaultMode)
    const follows = themeSelectors?.followsSystem?.() === true

    useEffect(() => {
      if (!follows) return
      const mql = window.matchMedia?.("(prefers-color-scheme: dark)")
      // Catch up a change made before this effect ran or while hidden.
      if (
        mql &&
        themeSelectors?.followsSystem?.() &&
        mql.matches !== themeSelectors.isDarkMode()
      ) {
        themeActions?.setSystemDarkMode?.(mql.matches)
      }
      // Read live: a change that lands after a choice but before this effect
      // is cleaned up must not cancel the choice.
      const onChange = (e: MediaQueryListEvent) => {
        if (themeSelectors?.followsSystem?.())
          themeActions?.setSystemDarkMode?.(e.matches)
      }
      mql?.addEventListener?.("change", onChange)
      return () => mql?.removeEventListener?.("change", onChange)
    }, [follows])

    useLayoutEffect(() => {
      // An unconnected App has no theme bindings: leave it as it was.
      if (!themeSelectors || !themeActions || !getConfigs) return
      // Read live: a child's componentDidMount may have set it in this commit.
      const current = themeSelectors.isDarkMode()
      const value = current ?? resolve(getConfigs().theme?.defaultMode)
      if (value === undefined) return
      if (current === undefined) {
        const set =
          getConfigs().theme?.defaultMode === "system"
            ? (themeActions.setSystemDarkMode ?? themeActions.setDarkMode)
            : themeActions.setDarkMode
        set(value)
      }
      const parent = span.current?.parentElement
      if (!parent || isHostRoot(parent)) return
      // A re-run with the mode unchanged is a Suspense reveal or a StrictMode
      // replay: put back what was shown, so a toggle that keeps its own state
      // (a bare DarkModeToggle) still matches the page.
      const shown =
        last.current && last.current.effective === effective
          ? last.current.shown
          : value
      parent.classList.toggle("dark-mode", shown)
      return () => {
        last.current = {
          effective,
          shown: parent.classList.contains("dark-mode"),
        }
        parent.classList.toggle("dark-mode", !!hostHad.current)
      }
    }, [effective])

    return (
      <>
        <span hidden ref={spanRef} />
        <Original {...props} />
      </>
    )
  }
  ThemeApp.displayName = `ThemeApp(${Original.displayName || Original.name || "Component"})`
  return ThemeApp
}

export default ThemeAppWrapper
