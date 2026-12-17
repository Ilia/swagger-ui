/**
 * @prettier
 */
export const SET_DARK_MODE = "theme_set_dark_mode"

// `isDarkMode` is undefined until the toggle has resolved the configured mode.
export const themeState = {
  actions: {
    setDarkMode: (isDarkMode) => ({
      type: SET_DARK_MODE,
      payload: Boolean(isDarkMode),
    }),
  },
  reducers: {
    [SET_DARK_MODE]: (state, action) => state.set("isDarkMode", action.payload),
  },
  selectors: {
    isDarkMode: (state) => state.get("isDarkMode"),
  },
}
