/**
 * @prettier
 */
import React, { Component } from "react"

import LightBulb from "../assets/lightbulb.svg"
import LightBulbOff from "../assets/lightbulb-off.svg"

class DarkModeToggle extends Component {
  constructor(props) {
    super(props)
    this.rootRef = React.createRef()
    this.state = {
      isDarkMode: false,
    }
    this.toggleIsDarkMode = this.toggleIsDarkMode.bind(this)
  }

  // The element Swagger UI is mounted in, i.e. the parent of the `.swagger-ui` root.
  getMountElement() {
    let root = this.rootRef.current?.closest(".swagger-ui")
    // `.swagger-ui` is nested (the App root contains the layout's own `.swagger-ui`)
    while (root?.parentElement?.closest(".swagger-ui")) {
      root = root.parentElement.closest(".swagger-ui")
    }
    return root?.parentElement
  }

  componentDidMount() {
    if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
      this.getMountElement()?.classList.add("dark-mode")
      this.setState({ isDarkMode: true })
    }
  }

  toggleIsDarkMode() {
    this.getMountElement()?.classList.toggle("dark-mode")
    this.setState((prevState) => ({ isDarkMode: !prevState.isDarkMode }))
  }

  render() {
    const { isDarkMode } = this.state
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
