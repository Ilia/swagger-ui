/**
 * @prettier
 */
import type { Map } from "immutable"

export const SET_DARK_MODE = "theme_set_dark_mode"

// `isDarkMode` is undefined until a mode has been applied, by the core from
// `theme.defaultMode` or by the toggle.
export const themeState = {
  actions: {
    setDarkMode: (isDarkMode: unknown) => ({
      type: SET_DARK_MODE,
      payload: Boolean(isDarkMode),
    }),
  },
  reducers: {
    [SET_DARK_MODE]: (
      state: Map<string, unknown>,
      action: { payload: boolean }
    ) => state.set("isDarkMode", action.payload),
  },
  selectors: {
    isDarkMode: (state: Map<string, unknown>) =>
      state.get("isDarkMode") as boolean | undefined,
  },
}
