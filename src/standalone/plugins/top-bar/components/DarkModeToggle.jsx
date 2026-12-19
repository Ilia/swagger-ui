/**
 * @prettier
 */
import React, { Component } from "react"
import PropTypes from "prop-types"

import LightBulb from "../assets/lightbulb.svg"
import LightBulbOff from "../assets/lightbulb-off.svg"

// The mode lives in the `theme` state (`isDarkMode`); the class on the mount element follows it.
class DarkModeToggle extends Component {
  static propTypes = {
    getConfigs: PropTypes.func,
    themeActions: PropTypes.object,
    themeSelectors: PropTypes.object,
  }

  constructor(props) {
    super(props)
    this.rootRef = React.createRef()
    this.toggleIsDarkMode = this.toggleIsDarkMode.bind(this)
  }

  // The element Swagger UI is mounted in, i.e. the parent of the outermost `.swagger-ui`.
  getMountElement() {
    let root = this.rootRef.current?.closest(".swagger-ui")
    // `.swagger-ui` is nested (the App root contains the layout's own `.swagger-ui`)
    while (root?.parentElement?.closest(".swagger-ui")) {
      root = root.parentElement.closest(".swagger-ui")
    }
    return root?.parentElement
  }

  getDefaultIsDarkMode() {
    const { getConfigs } = this.props
    const mode = getConfigs?.().theme?.defaultMode
    if (mode === "dark") return true
    if (mode === "light") return false
    return window.matchMedia("(prefers-color-scheme: dark)").matches
  }

  componentDidMount() {
    const { themeActions, themeSelectors } = this.props
    if (themeSelectors.isDarkMode() === undefined) {
      themeActions.setDarkMode(this.getDefaultIsDarkMode())
    }
    this.syncMountElement()
  }

  componentDidUpdate() {
    this.syncMountElement()
  }

  syncMountElement() {
    this.getMountElement()?.classList.toggle(
      "dark-mode",
      Boolean(this.props.themeSelectors.isDarkMode())
    )
  }

  toggleIsDarkMode() {
    const { themeActions, themeSelectors } = this.props
    themeActions.setDarkMode(!themeSelectors.isDarkMode())
  }

  render() {
    const isDarkMode = Boolean(this.props.themeSelectors.isDarkMode())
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
