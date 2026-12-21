// Light and dark screenshots of a Swagger UI build, served by the dark mode check's server with the same config
// (the standalone layout is what turns dark mode on from the colour scheme).
// node shots.mjs <dist> <outdir> [spec=oas30] [css selector]   (PORT, default 8199)
import fs from "node:fs"
import { page, start, server, engines } from "./server.mjs" // reads the dist path from argv[2]
const [dist, out, spec = "oas30", sel] = process.argv.slice(2)
if (!dist || !out) { console.error("usage: shots.mjs <dist> <outdir> [spec] [selector]"); process.exit(2) }
await start(); fs.mkdirSync(out, { recursive: true })
const browser = await engines.chromium.launch()
for (const scheme of ["light", "dark"]) {
  const p = await browser.newPage({ colorScheme: scheme, viewport: { width: 1280, height: 900 } })
  await p.goto(page({ cfg: { url: `/spec/${spec}`, layout: "StandaloneLayout", docExpansion: "full", defaultModelsExpandDepth: 1, defaultModelExpandDepth: 5 } })); await p.waitForTimeout(1800)
  const file = `${out}/${scheme}.png`
  await (sel ? p.locator(sel).first().screenshot({ path: file }) : p.screenshot({ path: file, fullPage: true }))
  console.log(file)
}
await browser.close(); server.close()
