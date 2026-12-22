/**
 * @prettier
 */
import { createContext } from "react"

import type { ThemeAppProps } from "./wrap-components/app"

// The theme bindings the App wrapper hands to a bare `DarkModeToggle` inside
// it. Internal: not exported from the plugin or from `SwaggerUI`.
export type ThemeBindings = Pick<
  ThemeAppProps,
  "themeSelectors" | "themeActions"
>

export const ThemeContext = createContext<ThemeBindings | null>(null)
