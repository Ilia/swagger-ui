---
id: standalone
type: module-design
status: draft
title: Standalone preset — top bar and standalone layout
parent: architecture
depends-on:
  - core-runtime
  - document-lifecycle
  - ui-shell
---

## Responsibility

Provides the chrome for a full-page Swagger UI, as served by `swagger-ui-dist`, the `dist/`
folder, and the Docker image. It is shipped as its own bundle (`SwaggerUIStandalonePreset`) and
is **not** part of the core entry point. Users layer it on top of the apis preset and select
`layout: "StandaloneLayout"` (see `dist/swagger-initializer.js`).

The preset contains:

- **top-bar**: the URL input and the `urls` picker. It honours `urls.primaryName`, including from
  the query string, keeps the selection in the URL via `history.replaceState`, and loads the
  chosen definition through `specActions.updateUrl`/`download`. It also hosts the dark-mode
  toggle.
- **stadalone-layout** (directory name misspelled; import paths depend on it):
  `StandaloneLayout`, which wraps the core `BaseLayout` with skip-to-operations, the top bar,
  and the online validator badge.
- configs, plus a `SafeRender` instance (`fullOverride`) that covers `Topbar`,
  `StandaloneLayout`, and `onlineValidatorBadge`.

## Contracts

- **Dark mode is driven only from here.** The toggle sets `dark-mode` on the element Swagger UI is
  mounted in (the parent of the layout's container, the toggle's nearest `.swagger-ui`), never on
  `<html>`, so the host page keeps its own colours. The mode lives in the `theme` state (`isDarkMode`, `setDarkMode`); the class follows it.
  It starts from the user's saved choice (`localStorage["swagger-ui-theme"]`, `"light"` or `"dark"`,
  written only when the toggle is clicked and shared by every instance on the origin), then the
  `theme.defaultMode` option (`system`, the default, reads `prefers-color-scheme`; `light` and `dark`
  ignore it), and then follows clicks. Blocked or full storage counts as no saved choice. The dark-mode styles
  ship in the core CSS (`src/style/_dark-mode.scss`) under
  `:is(.dark-mode, html.dark-mode) .swagger-ui`, so embedders who don't use this preset get dark
  mode only if they set that class themselves, on any ancestor of `.swagger-ui` (`<html>`, `<body>`, a wrapper or the mount
  element). The shipped
  `dist/index.css` gives `body` the dark background when `#swagger-ui` has the class.
  Rendered without the container flag (`getComponent("DarkModeToggle")`), the toggle keeps the mode in
  its own state, starting from the saved choice, then `prefers-color-scheme`, and neither reads nor writes the `theme` state.
