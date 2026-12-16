# Swagger UI

React and Redux app that renders OpenAPI 2.0, 3.0.x, 3.1.x and 3.2.x definitions as interactive
documentation. Every feature is a plugin.

Before changing an area, read:

- `architecture.md`: modules, presets, invariants and build outputs
- the area's `SPEC.md`, linked from the Modules table in `architecture.md`
- `goal-and-requirements.md`: scope and principles, when adding or changing a feature

## Commands

Use the Node version in `.nvmrc`.

```bash
npm ci
npx husky                  # install the git hooks; `npx husky init` would overwrite .husky/pre-commit
npm run dev                # http://localhost:3200

npm run test:unit -- test/unit/core/utils.js                         # one unit test file
npm run test:unit                                                    # all unit tests
npm run e2e -- test/e2e-playwright/features/deep-linking.spec.ts     # one E2E spec, starts its own servers

npm run type-check         # src/; CI doesn't run this, and Babel doesn't check types
npm run e2e:typecheck      # E2E specs
npm run lint-errors        # what CI runs
npm run lint-styles        # SCSS and CSS; CI doesn't run this, the pre-commit hook does
npm run build && npm run test:artifact    # bundles and swagger-ui.css
```

- The unit test config hides console output. Add `--silent=false` to see it.
- To try a local definition in the dev server, put it in `dev-helpers/examples/` (ignored by git) and
  set `url` in `dev-helpers/dev-helper-initializer.js`. Don't commit that change.

## Before opening a PR

1. `npm run lint-errors`, `npm run type-check` and `npm run test:unit` pass.
2. The E2E specs for the area you changed pass.
3. If you changed styles, the build or exports: `npm run build && npm run test:artifact` passes, and
   the rebuilt `dist/` files are not committed. `dist/` is tracked, but only release commits update it.

A bug fix starts with a test that fails without it.

## Conventions

- New source and test files are TypeScript: `.tsx` if they contain JSX, otherwise `.ts`. Much of the
  code is still `.js` and `.jsx`. Edit those files as they are; don't convert them in passing.
- Start every new file with the pragma below. Prettier skips files without it.

  ```js
  /**
   * @prettier
   */
  ```

- No semicolons, double quotes. ESLint and Prettier enforce both.
- New components are functions with a TypeScript props type, not PropTypes.
- Get components with `getComponent("Name")`, not `import`, so plugins can replace them.
- State is Immutable.js. `.toJS()` is expensive; avoid it in render and selectors.
- Keep the public API backward compatible: config options, `SwaggerUI.*` exports and the plugin API,
  including component names.
- A new config option needs a default in `src/core/config/defaults.js`, a type cast in
  `src/core/config/type-cast/mappings.js` and an entry in `docs/usage/configuration.md`.

## Cross-Plugin Import Guidelines

A plugin in `src/core/plugins/` must not import from another plugin. It reaches others through the
System (`specSelectors`, `fn`, `getComponent`), so that any plugin can be replaced.

- When `oas3`, `oas31` and `oas32` need the same code, each keeps its own copy. The duplication is
  deliberate.
- A plugin's `wrap-components` import from that plugin's own `components`.
- Imports from `src/core/utils/` and `src/core/components/` are fine.
- The few existing exceptions are listed in `architecture.md`. Don't add more.

## Security

Definitions are untrusted input.

- Render Markdown from a definition only through the `Markdown` component.
- Pass every URL from a definition through `sanitizeUrl` (`src/core/utils/url.js`).
- Use `dangerouslySetInnerHTML` only with DOMPurify output.
- Add a regression test in `test/unit/xss/` when you touch any of these.

## Git

- Branch from `main`, or from `next` for work on the next version. Never push to either.
- Conventional Commits, checked by commitlint: the header is at most 69 characters, and the scope is
  camelCase, kebab-case or UPPER-CASE.
- Fill in `.github/pull_request_template.md`. Add screenshots for visual changes.

## More instructions

- `.claude/rules/` holds rules for styles, plugins and E2E tests. Each loads with the files it covers.
- `.claude/skills/README.md` covers adding an OpenAPI version, standalone JSON Schema and spec reviews.
- `docs/customization/plugin-api.md` documents the plugin API.

Add to this file only what can't be worked out from the code.
