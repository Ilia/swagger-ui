/**
 * @prettier
 */
import { Map } from "immutable"
import {
  themeState,
  SET_DARK_MODE,
  SET_SYSTEM_DARK_MODE,
} from "core/plugins/theme/theme-state"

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

describe("theme state: following the system", () => {
  const { actions, reducers, selectors } = themeState

  it("does not follow the system until told to", () => {
    expect(selectors.followsSystem(Map())).toBe(false)
  })

  it("setSystemDarkMode stores the mode and follows the system", () => {
    const state = reducers[SET_SYSTEM_DARK_MODE](
      Map(),
      actions.setSystemDarkMode(1)
    )

    expect(selectors.isDarkMode(state)).toBe(true)
    expect(selectors.followsSystem(state)).toBe(true)
  })

  it("setDarkMode is a choice: it stops following", () => {
    const following = reducers[SET_SYSTEM_DARK_MODE](
      Map(),
      actions.setSystemDarkMode(true)
    )
    const state = reducers[SET_DARK_MODE](following, actions.setDarkMode(false))

    expect(selectors.isDarkMode(state)).toBe(false)
    expect(selectors.followsSystem(state)).toBe(false)
  })
})
