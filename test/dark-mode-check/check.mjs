// Usage: node check.mjs <path to a built dist/> [--save-baseline] [--all] | node check.mjs --self-check
// Compares text contrast, focus visibility, host page leaks and crashes with baseline.json, which you save from the base build with --save-baseline.
// Exit 0: nothing new. Exit 1: a new problem, or a page that didn't render what the check expects. Exit 2: no swagger-ui.css in the dist, or the self-check failed.
import fs from "node:fs"; import {createRequire} from "node:module"; import {start, page, server, engines, DIST} from "./server.mjs"
const here = f => new URL(f, import.meta.url), axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js")
// A contrast row is named from the element and its parent: tag and classes, without the sui:dark: and sui:not-dark: ones. axe's own selector depends on the whole page, so it can't name a row.
const nm = e => e ? e.tagName.toLowerCase() + [...e.classList].filter(c => !/^sui:(not-)?dark:/.test(c)).sort().map(c => "." + c).join("") : ""
const rowName = n => __nm(n.element.parentElement) + " > " + __nm(n.element)
const naming = "window.__nm = " + nm + "; window.__rowName = " + rowName
// Fails (throws) if rowName follows axe's selector choice instead of the element.
const selfCheck = async b => {
  const el = x => `<span class="t-a t-b${x}" style="color:#999;background:#fff">low</span>`
  const A = `<div class="box"><span>x</span><span>y</span>${el("")}</div>`
  const B = A + `<div class="box"><span class="t-a">d1</span><span class="t-a">d2</span><span class="t-a">d3</span></div>`
  const probe = async doc => {
    const p = await b.newPage()
    try {
      await p.setContent(`<body style="background:#fff">${doc}</body>`); await p.addScriptTag({path: axe}); await p.addScriptTag({content: naming})
      return await p.evaluate(async () => {
        const n = (await axe.run(document, {runOnly: ["color-contrast"], elementRef: true})).violations.flatMap(v => v.nodes)
        if (n.length !== 1) return {count: n.length}
        const name = __rowName(n[0]), e = n[0].element, decoy = document.querySelectorAll(".box")[1]?.querySelector("span")
        e.classList.add("sui:dark:text-x", "sui:not-dark:text-x")
        // The decoy has no axe node, so a name built from n.target throws here; (b) must still be the one that reports it.
        let other; try { other = __rowName({element: decoy}) } catch {}
        return {count: 1, target: n[0].target.join(" "), name, dark: __rowName(n[0]), decoy: other}
      })
    } finally { await p.close() }
  }
  const [a, c] = [await probe(A), await probe(B)]
  if (a.count !== 1 || c.count !== 1) throw new Error(`fixture should have 1 contrast violation in each document, got ${a.count} and ${c.count}`)
  console.log(`Self-check: axe targets "${a.target}" and "${c.target}", row name "${a.name}"`)
  if (a.target === c.target) throw new Error("fixture no longer exercises axe's selector choice")
  if (a.name !== c.name) throw new Error(`(b) the name changed with unrelated classes: "${a.name}" vs "${c.name}"`)
  if (a.dark !== a.name) throw new Error(`(c) sui:dark: and sui:not-dark: classes changed the name: "${a.name}" vs "${a.dark}"`)
  if (!c.decoy || c.decoy === c.name) throw new Error(`(d) two different elements got the name "${c.name}"`)
}
// Any failure, a thrown error included, exits 2.
const guard = async f => { try { await f() } catch (e) { console.error("Self-check failed: " + e.message); process.exit(2) } }
if (process.argv[2] === "--self-check") { await guard(async () => { const b = await engines.chromium.launch(); try { await selfCheck(b) } finally { await b.close() } }); console.log("Self-check passed"); process.exit(0) }
if (!fs.existsSync(DIST + "/swagger-ui.css")) { console.error("No swagger-ui.css in " + DIST); process.exit(2) }
const full = (url, x = {}) => ({url, layout: "StandaloneLayout", docExpansion: "full", showExtensions: true, showCommonExtensions: true, defaultModelsExpandDepth: 1, defaultModelExpandDepth: 5, ...x})
const expand = async p => { for (let i = 0; i < 4; i++) { await p.evaluate(() => document.querySelectorAll(".model-toggle.collapsed,.json-schema-2020-12-accordion[aria-expanded=false],[data-json-schema-unified] button[aria-expanded=false],section.models button[aria-expanded=false]").forEach(e => e.click())); await p.waitForTimeout(250) } }
const run = async p => { for (const b of (await p.locator(".btn.execute").all()).slice(0, 2)) await b.click(); await p.waitForTimeout(900) }
const doc32 = JSON.parse(fs.readFileSync(here("doc32.json")))
// state: [config, action, selector that proves the page rendered, minimum count]
const S = {}
for (const v of ["oas20", "oas30", "oas31", "oas32"]) {
  const min = v === "oas20" ? 2 : 10
  for (const unified of [false, true]) S[`${v}-schemas${unified ? "-unified" : ""}`] = [full(`/spec/${v}`, {defaultModelRendering: "model", unifiedJSONSchemaEnabled: unified}), expand, unified ? "[data-json-schema-unified]" : ".model,.json-schema-2020-12", 5]
  S[`${v}-tryit`] = [full(`/spec/${v}`, {tryItOutEnabled: true}), run, ".opblock", min]
  S[`${v}-errors`] = [full(`/spec/bad_${v}`), async p => p.waitForTimeout(800), ".errors-wrapper", 1]
}
S.examples = [full(undefined, {spec: doc32, tryItOutEnabled: true}), null, ".examples-select__section-label", 1]
S.auth = [full("/spec/oas30", {docExpansion: "none"}), async p => { await p.click(".btn.authorize"); await p.waitForTimeout(300) }, ".modal-ux .auth-container", 3]
S.person = [full("/jsd/person.yaml"), expand, ".json-schema-2020-12-keyword--description", 1]
S.noversion = [full(undefined, {spec: {info: {title: "t"}}}), null, ".version-pragma code", 1]
S.boolean = [full(undefined, {defaultModelsExpandDepth: 2, spec: {openapi: "3.1.0", info: {title: "b", version: "1"}, paths: {}, components: {schemas: {Yes: true, No: false}}}}), null, ".json-schema-2020-12", 1]

await start(); const b = await engines.chromium.launch(), found = {}, add = (k, where, note) => { (found[k] ??= {where: [], note}).where.push(where) }
await guard(() => selfCheck(b))
const open = async (scheme, o) => { const p = await b.newPage({colorScheme: scheme, viewport: {width: 1280, height: 900}}); await p.goto(page(o)); await p.waitForTimeout(1800); return p }
for (const scheme of ["light", "dark"]) for (const [name, [cfg, act, sel, min]] of Object.entries(S)) {
  const p = await open(scheme, {cfg})
  try { if (act) await act(p) } catch (e) { add(`render|${name}|action failed`, scheme, e.message.split("\n")[0]) }
  const n = await p.locator(sel).count(), crash = await p.evaluate(() => document.body.innerText.match(/Could not render \w+/)?.[0])
  if (crash || n < min) add(`render|${name}`, scheme, crash || `${n} of at least ${min} ${sel}`)
  await p.addScriptTag({path: axe}); await p.addScriptTag({content: naming})
  for (const x of await p.evaluate(async () => (await axe.run(document, {runOnly: ["color-contrast"], elementRef: true})).violations.flatMap(v => v.nodes.map(n => ({r: __rowName(n), ...n.any[0].data})))))
    add(`contrast|${scheme}|${name}|${x.r}|${x.fgColor} on ${x.bgColor}`, name, x.contrastRatio + ":1")
  await p.close()
}
// Focus: compare pixels of each control with and without keyboard focus.
for (const scheme of ["light", "dark"]) {
  const p = await open(scheme, {cfg: full("/spec/oas30", {docExpansion: "list", tryItOutEnabled: true, filter: true})}), seen = new Set()
  await p.locator(".opblock-summary-control").first().click(); await p.waitForTimeout(500)
  await p.addStyleTag({content: "*{transition:none!important;animation:none!important;caret-color:transparent!important}"}); await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0) })
  for (let i = 0; i < 140; i++) {
    await p.keyboard.press("Tab")
    const r = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const nm = x => x.tagName.toLowerCase() + [...x.classList].slice(0, 3).map(c => "." + c).join(""), q = e.getBoundingClientRect(); window.__a = e; return {k: nm(e.parentElement) + " > " + nm(e), x: q.x, y: q.y, w: q.width, h: q.height} })
    if (!r || seen.has(r.k) || r.w < 1 || r.y > 880) continue
    seen.add(r.k); const clip = {x: Math.max(0, r.x - 6), y: Math.max(0, r.y - 6), width: Math.min(1270, r.w + 12), height: Math.min(300, r.h + 12)}
    const on = await p.screenshot({clip}); await p.evaluate(() => window.__a.blur()); const off = await p.screenshot({clip}); await p.evaluate(() => window.__a.focus({focusVisible: true, preventScroll: true}))
    const px = await p.evaluate(async s => { const d = await Promise.all(s.map(async v => { const i = new Image(); i.src = "data:image/png;base64," + v; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data })); let n = 0; for (let i = 0; i < d[0].length; i += 4) if (Math.max(...[0, 1, 2].map(k => Math.abs(d[0][i + k] - d[1][i + k]))) > 12) n++; return n }, [on.toString("base64"), off.toString("base64")])
    if (px < 8) add(`focus|${scheme}|${r.k}`, "oas30", `${px} px change`)
  }
  if (seen.size < 25) add(`render|focus-${scheme}`, scheme, `only ${seen.size} controls reached`); await p.close()
}
// Host page: nothing outside Swagger UI may differ between light and dark.
{ const before = '<div id="host"><h2>App</h2><p>Text</p><input value="x"><button>B</button><div style="background:#fff">Card</div></div>', get = async s => { const p = await open(s, {cfg: full("/spec/oas30"), before, noIndexCss: true}); const r = await p.evaluate(() => [document.documentElement, document.body, ...document.querySelectorAll("#host, #host *")].map(e => { const c = getComputedStyle(e); return [e.tagName, c.color, c.backgroundColor, c.colorScheme].join(" ") })); await p.close(); return r }
  const [l, d] = [await get("light"), await get("dark")]; l.forEach((x, i) => { if (x !== d[i]) add(`host|${x.split(" ")[0]}|${i}`, "oas30", `${x} -> ${d[i]}`) }) }
await b.close(); server.close()

const file = here("baseline.json")
if (process.argv.includes("--save-baseline")) { fs.writeFileSync(file, JSON.stringify(found, null, 1)); console.log("Saved", Object.keys(found).length, "known problems"); process.exit() }
const base = JSON.parse(fs.readFileSync(file)), K = Object.keys, show = (t, l, src) => { console.log(`\n${t} (${l.length})`); l.sort().forEach(k => console.log(`  ${k}  [${src[k].note}]  ${[...new Set(src[k].where)].join(", ")}`)) }
const fresh = K(found).filter(k => !base[k]), fixed = K(base).filter(k => !found[k])
show("FIXED", fixed, base); show("NEW", fresh, found); if (process.argv.includes("--all")) show("STILL FAILING", K(found).filter(k => base[k]), found)
console.log(`\n${fresh.length ? "FAIL" : "PASS"}: ${fixed.length} fixed, ${fresh.length} new, ${K(found).filter(k => base[k]).length} known`); process.exit(fresh.length ? 1 : 0)
