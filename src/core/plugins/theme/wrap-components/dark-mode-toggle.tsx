/**
 * @prettier
 */
import React, { useContext } from "react"

import { ThemeContext } from "../theme-context"

type Component = React.ComponentType<Record<string, unknown>>

/**
 * Gives a `DarkModeToggle` rendered without the container props (a bare
 * `getComponent("DarkModeToggle")` in a custom top bar) the theme bindings of
 * the App above it, so it reads and writes the shared `theme` state. Props
 * passed by a container win. Outside any App there is no context and the
 * toggle keeps its own state.
 */
const DarkModeToggleWrapper = (Original: Component) => {
  const ThemeDarkModeToggle = (props: Record<string, unknown>) => {
    const bindings = useContext(ThemeContext)
    return <Original {...(bindings ?? {})} {...props} />
  }
  ThemeDarkModeToggle.displayName = `ThemeDarkModeToggle(${Original.displayName || Original.name || "Component"})`
  return ThemeDarkModeToggle
}

export default DarkModeToggleWrapper
