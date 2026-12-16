---
paths:
  - "src/style/**"
  - "src/**/*.{scss,css,tsx}"
  - "webpack/stylesheets.js"
  - "test/build-artifacts/tailwind-isolation.ts"
---

# Styles

`swagger-ui.css` is loaded into other people's pages, so styles must not reach outside Swagger UI.

- Existing styles are SCSS in `src/style/`, scoped under `.swagger-ui`. Don't migrate them to Tailwind
  in passing.
- Dark mode lives in `src/style/_dark-mode.scss`. A new or changed colour needs checking in both modes.

## Tailwind

New UI code may use Tailwind.

- Prefix every utility with `sui:`, as in `sui:flex` or `sui:dark:bg-black`. `dark:` matches anything
  inside `.dark-mode`.
- Write class names as static strings, or as values in a static map. The scanner never sees a name
  built at runtime, such as `` `sui:text-${color}` ``.
- The `animate-*` utilities emit global keyframes and fail the isolation test.
- Before changing the isolation setup (`src/style/tailwind.css`, `webpack/stylesheets.js`), read
  "Styling with Tailwind" in `src/core/components/SPEC.md`. `npm run build && npm run test:artifact`
  checks it.
