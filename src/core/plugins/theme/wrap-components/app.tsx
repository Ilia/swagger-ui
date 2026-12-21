/**
 * @prettier
 */
import React, { useLayoutEffect, useRef } from "react"

type Component = React.ComponentType<Record<string, unknown>>

export interface ThemeAppProps {
  getConfigs?: () => { theme?: { defaultMode?: string } }
  themeSelectors?: { isDarkMode: () => boolean | undefined }
  themeActions?: { setDarkMode: (isDarkMode: boolean) => void }
  [prop: string]: unknown
}

// Never write on <body> or <html> (of the element's own document, which may be
// an iframe's): the class belongs to the element that Swagger UI is mounted in,
// so the host page keeps its own colours.
const isHostRoot = (el: Element) =>
  el === el.ownerDocument.body || el === el.ownerDocument.documentElement

/**
 * Resolves `theme.defaultMode` and puts `dark-mode` on the mount element, the
 * parent of a hidden span rendered next to the App. A layout effect writes it
 * before first paint. `theme.defaultMode` unset leaves the mode, and the class,
 * alone. Only a class that the wrapper added is removed on unmount.
 */
const ThemeAppWrapper = (Original: Component) => {
  const ThemeApp = (props: ThemeAppProps) => {
    const { themeSelectors, themeActions, getConfigs } = props
    const ref = useRef<HTMLSpanElement>(null)
    // The class is Swagger UI's to remove if the wrapper added it, or if the
    // theme state was set during this mount (by the toggle, which adds the class
    // in its own componentDidMount). One the host had before stays the host's.
    const ownsClass = useRef(false)
    // The mode the wrapper itself dispatched: the re-run that follows its own
    // dispatch must not write again, or it would overwrite a toggle that
    // resolved the mode differently in its componentDidUpdate.
    const dispatched = useRef<boolean>()
    const isDarkMode = themeSelectors?.isDarkMode?.()

    useLayoutEffect(() => {
      // An unconnected App has no theme bindings: leave it as it was.
      if (!themeSelectors || !themeActions || !getConfigs) return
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
      if (current === undefined) {
        themeActions.setDarkMode(value)
        dispatched.current = value
      } else if (dispatched.current === current) {
        if (isDarkMode === current) return
      } else {
        dispatched.current = undefined
      }
      // Set while mounting by a child: not before this App rendered, and not
      // by this wrapper.
      const setByChild =
        current !== undefined &&
        isDarkMode === undefined &&
        dispatched.current === undefined
      const parent = ref.current?.parentElement
      if (parent && !isHostRoot(parent)) {
        const had = parent.classList.contains("dark-mode")
        parent.classList.toggle("dark-mode", value)
        if (value && (!had || setByChild)) ownsClass.current = true
        if (!value) ownsClass.current = false
      }
    }, [isDarkMode])

    // Separate from the mode effect: React detaches `ref.current` before
    // cleanups run, so the parent is captured when this effect runs. A layout
    // effect, so that when a new App replaces this one in the same host, this
    // cleanup runs before the new App's layout effect adds the class again.
    useLayoutEffect(() => {
      const parent = ref.current?.parentElement
      return () => {
        if (parent && ownsClass.current && !isHostRoot(parent)) {
          parent.classList.remove("dark-mode")
          ownsClass.current = false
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
