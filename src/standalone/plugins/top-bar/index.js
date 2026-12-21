/**
 * @prettier
 */
import TopBar from "./components/TopBar"
import Logo from "./components/Logo"
import DarkModeToggle from "./components/DarkModeToggle"
import { themeState } from "./theme-state"

const TopBarPlugin = () => ({
  components: { Topbar: TopBar, Logo, DarkModeToggle },
  statePlugins: { theme: themeState },
})

export default TopBarPlugin
