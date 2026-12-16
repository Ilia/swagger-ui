---
paths:
  - "src/core/plugins/**"
  - "src/core/presets/**"
---

# Plugins

The plugin contract is in `src/core/SPEC.md`.

- Register a core plugin in `src/core/presets/base/index.js`, or in `src/core/presets/apis/index.js` if
  it depends on an OpenAPI version.
- Order matters: a later plugin replaces an earlier one's keys, and later wrappers go outermost. In the
  apis preset, the newest OpenAPI plugin comes last among the OpenAPI plugins, and
  `json-schema-unified` comes after all of them.
- Call `getSystem()` when you need it. Don't keep its result, because the System is rebuilt each time a
  plugin registers.
- Code for one OpenAPI version goes in that version's plugin, not in shared components.
- `node .claude/skills/add-oas-support/scripts/check-plugin-conventions.mjs --base main` checks the
  branch for imports between plugins, missing pragmas, new JavaScript files and preset order.
