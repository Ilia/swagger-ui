/**
 * @prettier
 */
import type { Map } from "immutable"

export const SET_DARK_MODE = "theme_set_dark_mode"
export const SET_SYSTEM_DARK_MODE = "theme_set_system_dark_mode"

// `isDarkMode` is undefined until a mode has been applied, by the core from
// `theme.defaultMode` or by the toggle. `followsSystem` is true while that
// mode comes from the OS and not from a choice: `setSystemDarkMode` sets it,
// every `setDarkMode` call (a click, a saved or configured mode) clears it.
export const themeState = {
  actions: {
    setDarkMode: (isDarkMode: unknown) => ({
      type: SET_DARK_MODE,
      payload: Boolean(isDarkMode),
    }),
    setSystemDarkMode: (isDarkMode: unknown) => ({
      type: SET_SYSTEM_DARK_MODE,
      payload: Boolean(isDarkMode),
    }),
  },
  reducers: {
    [SET_DARK_MODE]: (
      state: Map<string, unknown>,
      action: { payload: boolean }
    ) => state.set("isDarkMode", action.payload).set("followsSystem", false),
    [SET_SYSTEM_DARK_MODE]: (
      state: Map<string, unknown>,
      action: { payload: boolean }
    ) => state.set("isDarkMode", action.payload).set("followsSystem", true),
  },
  selectors: {
    isDarkMode: (state: Map<string, unknown>) =>
      state.get("isDarkMode") as boolean | undefined,
    followsSystem: (state: Map<string, unknown>) =>
      state.get("followsSystem") === true,
  },
}
