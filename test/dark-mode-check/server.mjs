import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import * as specs from "./specs.mjs"
import pw from "playwright"
export const DIST=path.resolve(process.argv[2]||"dist"), PORT=+(process.env.PORT||8199), URL0=`http://localhost:${PORT}`
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC","base64")
export const html=(o)=>`<!DOCTYPE html><html lang="en" class="${o.htmlClass||""}" ${o.htmlAttr||""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>h</title><link rel="stylesheet" href="/dist/swagger-ui.css">${o.noIndexCss?"":'<link rel="stylesheet" href="/dist/index.css">'}${o.head||""}</head><body class="${o.bodyClass||""}">${o.before||""}<div id="swagger-ui"></div>${o.after||""}<script src="/dist/swagger-ui-bundle.js"></script><script src="/dist/swagger-ui-standalone-preset.js"></script><script>
const o=${JSON.stringify(o.cfg||{})};window.mk=(id,extra={})=>SwaggerUIBundle({dom_id:id,presets:[SwaggerUIBundle.presets.apis,SwaggerUIStandalonePreset],validatorUrl:null,...o,...extra});${o.noInit?"":'window.ui=mk("#swagger-ui");'}${o.script||""}</script></body></html>`
const pages=new Map(); let n=0
export const page=(o)=>{const k=`/h/${++n}`;pages.set(k,html(o));return URL0+k}
export const server=http.createServer((q,r)=>{const u=new URL(q.url,URL0),p=u.pathname
 const send=(b,t,c=200,h={})=>{r.writeHead(c,{"content-type":t,...h});r.end(b)}
 if(pages.has(p))return send(pages.get(p),"text/html")
 if(p.startsWith("/dist/")){const f=path.join(DIST,path.normalize(p.slice(6)));const t={".js":"text/javascript; charset=utf-8",".css":"text/css",".html":"text/html",".png":"image/png"}[path.extname(f)]||"application/octet-stream";return fs.existsSync(f)?send(fs.readFileSync(f),t):send("","text/plain",404)}
 if(p.startsWith("/jsd/")){const f=new URL(path.basename(p),import.meta.url);return fs.existsSync(f)?send(fs.readFileSync(f),p.endsWith("json")?"application/json":"text/yaml"):send("","text/plain",404)}
 if(p.startsWith("/spec/bad_")){const s=structuredClone(specs[p.slice(10)]);const o=Object.values(Object.values(s.paths)[0])[0];o.responses[200]=s.swagger?{description:"x",schema:{$ref:"#/definitions/Nope"}}:{description:"x",content:{"application/json":{schema:{$ref:"#/components/schemas/Nope"}}}};return send(JSON.stringify(s),"application/json")}
 if(p.startsWith("/spec/")){const k=p.slice(6);if(k==="slow")return setTimeout(()=>send("{}","application/json"),15000);const s=specs[k];return s?send(JSON.stringify(s),"application/json"):send("nope","text/plain",404)}
 if(p==="/api/img")return send(png,"image/png")
 if(p==="/api/fail")return send(JSON.stringify({error:"boom",code:500}),"application/json",500)
 if(p.startsWith("/api/"))return send(JSON.stringify({id:1,name:"abc",ok:true,none:null,f:1.5}),"application/json",200,{"x-rate":"5"})
 send("","text/plain",404)})
export const start=()=>new Promise(r=>server.listen(PORT,r))
export const engines={chromium:pw.chromium,firefox:pw.firefox,webkit:pw.webkit}
