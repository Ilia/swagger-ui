---
paths:
  - "test/e2e-playwright/**"
  - "playwright.config.ts"
---

# E2E tests

- Import `test` and `expect` from `test/e2e-playwright/support/fixtures.ts`. Import only types from
  `@playwright/test`.
- Specs go in `a11y`, `bugs`, `features` or `security`, and are named `*.spec.ts`. Test documents go in
  `static/documents/`.
- Playwright doesn't check types. Run `npm run e2e:typecheck`.

## Projects

- `chromium` runs every spec.
- `unified-json-schema` runs the specs listed in `playwright.config.ts` again with
  `unifiedJSONSchemaEnabled=true`. Those specs must find schema elements through the `schemaUi` fixture
  or `schemaLocators`, never through the classic class names. A guard fails any test whose page didn't
  render the unified view.
- `webkit-unified` runs the `json-schema-unified` plugin's own specs in WebKit. It needs
  `npx playwright install webkit`.

Run one project with `npm run e2e -- --project=<name>`.
