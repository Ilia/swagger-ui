// Builds the GitHub Pages preview: the built dist/ plus a dropdown of sample documents.
// Usage: npm run build && node pages/build.mjs <out dir>
import fs from "node:fs"
import path from "node:path"
import * as specs from "../test/dark-mode-check/specs.mjs"

const out = path.resolve(process.argv[2] || "_site"), root = new URL("..", import.meta.url).pathname
const docs = path.join(root, "test/e2e-playwright/static/documents")
fs.rmSync(out, { recursive: true, force: true })
fs.cpSync(path.join(root, "dist"), out, { recursive: true })
fs.mkdirSync(path.join(out, "samples"))

const urls = []
const add = (name, file, body) => {
  fs.writeFileSync(path.join(out, "samples", file), typeof body === "string" ? body : JSON.stringify(body, null, 2))
  urls.push({ name, url: `samples/${file}` })
}
const broken = (s) => {
  const b = structuredClone(s), op = Object.values(Object.values(b.paths)[0])[0]
  op.responses[200] = b.swagger
    ? { description: "x", schema: { $ref: "#/definitions/Nope" } }
    : { description: "x", content: { "application/json": { schema: { $ref: "#/components/schemas/Nope" } } } }
  return b
}
const oas20 = structuredClone(specs.oas20)
delete oas20.host // the check's local host; here requests go to the page's own host
const kitchen = { "2.0": oas20, "3.0": specs.oas30, "3.1": specs.oas31, "3.2": specs.oas32 }

for (const [v, s] of Object.entries(kitchen)) add(`Kitchen sink, OpenAPI ${v}`, `kitchen-${v}.json`, s)
for (const [v, s] of Object.entries(kitchen)) add(`Errors panel, OpenAPI ${v}`, `errors-${v}.json`, broken(s))
const t = (title) => ({ title, version: "1" })
add("Boolean schemas, OpenAPI 3.1", "boolean-schemas.json",
  { openapi: "3.1.0", info: t("Boolean schemas"), paths: {}, components: { schemas: { Yes: true, No: false } } })
add("schema: true in a parameter and a request body, OpenAPI 3.1", "schema-true.json", {
  openapi: "3.1.0", info: t("schema: true"),
  paths: { "/x": { post: {
    parameters: [{ name: "q", in: "query", schema: true }],
    requestBody: { content: { "application/json": { schema: true } } },
    responses: { 200: { description: "ok", content: { "application/json": { schema: true } } } },
  } } },
})
add("No version field", "no-version.json", { info: t("No version") })
add("Request body examples, OpenAPI 3.2", "examples-3.2.json", fs.readFileSync(path.join(root, "test/dark-mode-check/doc32.json"), "utf8"))
add("Standalone JSON Schema document", "person.yaml", fs.readFileSync(path.join(root, "test/dark-mode-check/person.yaml"), "utf8"))

for (const f of ["petstore.swagger.yaml", "petstore-expanded.openapi.yaml", "features/oas3-complex-spec.json",
  "features/oas3-callbacks.yaml", "features/oas3-xml.json", "features/models.openapi.yaml",
  "features/auth-code-flow-pkce-without-secret.yaml", "features/oas31-webhook-examples.yaml",
  "features/json-schema-2020-12-examples.yaml", "features/oas32-additional-operations.yaml",
  "features/oas32-json-schema-rendering.yaml"])
  add(`Test document: ${path.basename(f)}`, path.basename(f), fs.readFileSync(path.join(docs, f), "utf8"))

fs.writeFileSync(path.join(out, "swagger-initializer.js"), `window.onload = function () {
  window.ui = SwaggerUIBundle({
    urls: ${JSON.stringify(urls, null, 2).replace(/\n/g, "\n    ")},
    dom_id: "#swagger-ui",
    deepLinking: true,
    queryConfigEnabled: true,
    validatorUrl: null,
    presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
    plugins: [SwaggerUIBundle.plugins.DownloadUrl],
    layout: "StandaloneLayout",
  })
}
`)
process.stdout.write(`${urls.length} samples written to ${out}\n`)
