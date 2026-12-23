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
  chosen definition through `specActions.updateUrl`/`download`. After a definition finishes
  loading, successfully or not, focus returns to the control that started it, unless the last input
  in the top bar was a pointer or the user has moved focus elsewhere. It also hosts the dark-mode
  toggle.
- **stadalone-layout** (directory name misspelled; import paths depend on it):
  `StandaloneLayout`, which wraps the core `BaseLayout` with skip-to-operations, the top bar,
  and the online validator badge.
- configs, plus a `SafeRender` instance (`fullOverride`) that covers `Topbar`,
  `StandaloneLayout`, and `onlineValidatorBadge`.

## Contracts

- **Dark mode.** The core `theme` plugin owns the `theme` state (`isDarkMode`, `setDarkMode`, `followsSystem`, `setSystemDarkMode`) and puts
  `dark-mode` on the element Swagger UI is mounted in, never on `<html>` or `<body>`, so the host page keeps
  its own colours ([ui-shell](../core/components/SPEC.md)). When that element is `<body>` or `<html>`, the core puts
  the class on Swagger UI's own outermost element instead. The toggle reads and writes that state and sets
  the class on the same element, which it finds as the parent of the layout's container, its nearest
  `.swagger-ui`, or on that `.swagger-ui` itself when the parent is `<body>` or `<html>`. It resolves an unset mode to the user's
  saved choice (`localStorage["swagger-ui-theme"]`, `"light"` or `"dark"`, written only when the toggle is
  clicked and shared by every instance on the origin), then to the `theme.defaultMode` option, then to
  `prefers-color-scheme` when that is unset or `system` (`light` and `dark` ignore it). That last step is
  how the standalone layout follows the OS. It then follows clicks. Blocked or full storage counts as no
  saved choice. The dark-mode styles ship in the core CSS (`src/style/_dark-mode.scss`) under
  `.swagger-ui:is(.dark-mode, .dark-mode *, html.dark-mode *)` in `@media not print`, so embedders without this preset get dark mode from
  `theme.defaultMode`, or by setting that class themselves, on any ancestor of `.swagger-ui` or on `.swagger-ui` itself (`<html>`,
  `<body>`, a wrapper or the mount element). The shipped `dist/index.css` gives `body` the dark
  background, and sets `color-scheme: dark` on `<html>` (the window scrollbar), when `#swagger-ui` has
  the class, on screens only.
  While no choice was made (the OS decided the mode), the page follows OS changes live: with the container
  props the core's App listens, and the toggle stores the OS mode with `setSystemDarkMode`; a click, a saved
  choice, `light` / `dark` and `setDarkMode` stop it.
  Rendered without the container flag (`getComponent("DarkModeToggle")`) inside an App, the toggle reads and
  writes the same `theme` state: the core theme plugin wraps `DarkModeToggle` and hands it the bindings
  through an internal context, so a click, the OS and `themeActions.setDarkMode` all agree, and the App's
  listener follows the OS, not the toggle. It still resolves an unset mode from the saved choice, then
  `prefers-color-scheme`, not `theme.defaultMode`. Outside any App, or when the preset is passed in `plugins`
  instead of `presets` (the wrap does not apply), it keeps the mode in its own state, starting from the saved
  choice, then `prefers-color-scheme`, and listens to OS changes itself until a click or a saved choice.
  When the element Swagger UI is mounted in is `<body>` or `<html>`, it writes on its nearest `.swagger-ui`
  instead, and nothing when that is `<body>` itself. A toggle that keeps its
  own state gives that element back the class state it had before the toggle first mounted, on unmount and
  during a Suspense hide, and its OS listener removes itself on the first change after the element left the
  document without an unmount.
  The default top bar, a toggle rendered with the container props (`getComponent("DarkModeToggle", true)`),
  the base layout and `light` / `dark` modes work as before.
