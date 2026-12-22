/**
 * @prettier
 */
import React, { Component } from "react"
import PropTypes from "prop-types"

import LightBulb from "../assets/lightbulb.svg"
import LightBulbOff from "../assets/lightbulb-off.svg"
import { readSavedMode, saveMode } from "../saved-mode"

// The mode lives in the `theme` state (`isDarkMode`) when the container props are passed, and in the
// component's own state when it is rendered without them. The class on the mount element follows it.
// Until a choice, the mode follows the OS: the core's App listens when the state is connected, and a bare
// toggle listens itself.
const OS_DARK = "(prefers-color-scheme: dark)"

class DarkModeToggle extends Component {
  static propTypes = {
    getConfigs: PropTypes.func,
    themeActions: PropTypes.object,
    themeSelectors: PropTypes.object,
  }

  constructor(props) {
    super(props)
    this.rootRef = React.createRef()
    this.state = { isDarkMode: undefined, followsSystem: false }
    this.toggleIsDarkMode = this.toggleIsDarkMode.bind(this)
    this.onSystemChange = (e) => {
      // The element left the document without an unmount: stop listening.
      if (this.rootRef.current?.isConnected === false) {
        this.unsubscribeSystem()
        return
      }
      this.setState((s) => (s.followsSystem ? { isDarkMode: e.matches } : null))
    }
  }

  // The element Swagger UI is mounted in: the parent of the toggle's nearest `.swagger-ui`,
  // which is the layout's container. Never `<body>` or `<html>`: the class would outlive
  // Swagger UI and turn the host page dark. When that is the parent, the `.swagger-ui`
  // itself; nothing when that is `<body>` or `<html>` too.
  getMountElement() {
    const ui = this.rootRef.current?.closest(".swagger-ui")
    const el = ui?.parentElement
    if (!el) return el
    const isRoot = (e) =>
      e === e.ownerDocument.body || e === e.ownerDocument.documentElement
    if (!isRoot(el)) return el
    return isRoot(ui) ? null : ui
  }

  // `followsSystem` is true when the value comes from the OS and no choice was made.
  getDefaultMode() {
    const saved = readSavedMode()
    if (saved) return { isDarkMode: saved === "dark", followsSystem: false }
    const { getConfigs } = this.props
    const mode = getConfigs?.().theme?.defaultMode
    if (mode === "dark") return { isDarkMode: true, followsSystem: false }
    if (mode === "light") return { isDarkMode: false, followsSystem: false }
    return {
      isDarkMode: window.matchMedia(OS_DARK).matches,
      followsSystem: true,
    }
  }

  // `getComponent("DarkModeToggle")` without the container flag passes no props.
  hasThemeState() {
    const { themeActions, themeSelectors } = this.props
    return (
      typeof themeSelectors?.isDarkMode === "function" &&
      typeof themeActions?.setDarkMode === "function"
    )
  }

  isDarkMode() {
    return this.hasThemeState()
      ? this.props.themeSelectors.isDarkMode()
      : this.state.isDarkMode
  }

  setDarkMode(value) {
    if (this.hasThemeState()) this.props.themeActions.setDarkMode(value)
    else this.setState({ isDarkMode: Boolean(value), followsSystem: false })
  }

  componentDidMount() {
    // A toggle that keeps its own state gives the element back as it found it. The first
    // mount only: a Suspense reveal or a StrictMode replay must not record its own class.
    if (!this.hasThemeState() && this.hostHad === undefined) {
      this.host = this.getMountElement()
      if (this.host) this.hostHad = this.host.classList.contains("dark-mode")
    }
    if (this.isDarkMode() === undefined) {
      const { isDarkMode, followsSystem } = this.getDefaultMode()
      if (!this.hasThemeState()) this.setState({ isDarkMode, followsSystem })
      else {
        const { setDarkMode, setSystemDarkMode } = this.props.themeActions
        ;(followsSystem ? (setSystemDarkMode ?? setDarkMode) : setDarkMode)(
          isDarkMode
        )
      }
    }
    this.syncMountElement()
    this.syncSystemListener()
  }

  componentDidUpdate() {
    this.syncMountElement()
    this.syncSystemListener()
  }

  componentWillUnmount() {
    this.unsubscribeSystem()
    this.host?.classList.toggle("dark-mode", this.hostHad)
  }

  // Only a bare toggle listens itself; with the container props the core's App does.
  syncSystemListener() {
    if (this.hasThemeState() || !this.state.followsSystem) {
      this.unsubscribeSystem()
      return
    }
    if (this.mql) return
    const mql = window.matchMedia?.(OS_DARK)
    if (!mql) return
    // Catch up a change made before the listener attached or while hidden.
    this.setState((s) =>
      s.followsSystem && s.isDarkMode !== mql.matches
        ? { isDarkMode: mql.matches }
        : null
    )
    mql.addEventListener?.("change", this.onSystemChange)
    this.mql = mql
  }

  unsubscribeSystem() {
    this.mql?.removeEventListener?.("change", this.onSystemChange)
    this.mql = undefined
  }

  syncMountElement() {
    this.getMountElement()?.classList.toggle(
      "dark-mode",
      Boolean(this.isDarkMode())
    )
  }

  toggleIsDarkMode() {
    const isDarkMode = !this.isDarkMode()
    this.setDarkMode(isDarkMode)
    saveMode(isDarkMode)
  }

  render() {
    const isDarkMode = Boolean(this.isDarkMode())
    const label = isDarkMode ? "Switch to light mode" : "Switch to dark mode"

    return (
      <div className="dark-mode-toggle" ref={this.rootRef}>
        <button
          aria-label={label}
          title={label}
          type="button"
          aria-pressed={isDarkMode}
          onClick={this.toggleIsDarkMode}
        >
          {!isDarkMode ? (
            <LightBulbOff aria-hidden="true" height="24" />
          ) : (
            <LightBulb aria-hidden="true" height="24" />
          )}
        </button>
      </div>
    )
  }
}

export default DarkModeToggle
