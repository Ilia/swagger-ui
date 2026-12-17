/**
 * @prettier
 */
export const THEME_MODES = ["system", "light", "dark"]

const themeModeTypeCaster = (value, defaultValue = "system") =>
  THEME_MODES.includes(value) ? value : defaultValue

export default themeModeTypeCaster
