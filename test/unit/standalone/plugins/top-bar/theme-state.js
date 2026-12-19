/**
 * @prettier
 */
import { Map } from "immutable"
import {
  themeState,
  SET_DARK_MODE,
} from "standalone/plugins/top-bar/theme-state"

describe("theme state", () => {
  it("has no mode until one is set", () => {
    expect(themeState.selectors.isDarkMode(Map())).toBeUndefined()
  })

  it("stores the mode set by the action", () => {
    const action = themeState.actions.setDarkMode(true)
    const state = themeState.reducers[SET_DARK_MODE](Map(), action)

    expect(themeState.selectors.isDarkMode(state)).toBe(true)
    expect(
      themeState.selectors.isDarkMode(
        themeState.reducers[SET_DARK_MODE](
          state,
          themeState.actions.setDarkMode(false)
        )
      )
    ).toBe(false)
  })
})
