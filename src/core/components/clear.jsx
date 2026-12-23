import React, { Component } from "react"
import PropTypes from "prop-types"

export default class Clear extends Component {

  onKeyDown = () => {
    this.lastInput = "keyboard"
  }

  onPointerDown = () => {
    this.lastInput = "pointer"
  }

  onClick = (event) => {
    // Clear unmounts, which would drop focus to <body>. Not after a pointer: a mouse user
    // did not ask for a ring. A click with no pointerdown before it counts as keyboard.
    const keyboard = this.lastInput !== "pointer"
    this.lastInput = null
    if (keyboard) {
      const execute = event.currentTarget.closest(".opblock")?.querySelector(".btn.execute")
      if (execute && !execute.disabled) execute.focus({ focusVisible: true })
    }
    let { specActions, path, method } = this.props
    specActions.clearResponse( path, method )
    specActions.clearRequest( path, method )
  }

  render(){
    return (
      <button
        className="btn btn-clear opblock-control__btn"
        onKeyDown={ this.onKeyDown }
        // eslint-disable-next-line react/no-unknown-property -- a real React 16.4+ prop; .eslintrc.js sets react.version 15.0
        onPointerDown={ this.onPointerDown }
        onClick={ this.onClick }
      >
        Clear
      </button>
    )
  }

  static propTypes = {
    specActions: PropTypes.object.isRequired,
    path: PropTypes.string.isRequired,
    method: PropTypes.string.isRequired,
  }
}
