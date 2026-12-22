/**
 * @prettier
 */
import { themeState } from "./theme-state"
import wrapApp from "./wrap-components/app"

const ThemePlugin = () => ({
  statePlugins: { theme: themeState },
  wrapComponents: { App: wrapApp },
})

export default ThemePlugin
