/**
 * @prettier
 */
import { themeState } from "./theme-state"
import wrapApp from "./wrap-components/app"
import wrapDarkModeToggle from "./wrap-components/dark-mode-toggle"

const ThemePlugin = () => ({
  statePlugins: { theme: themeState },
  wrapComponents: { App: wrapApp, DarkModeToggle: wrapDarkModeToggle },
})

export default ThemePlugin
