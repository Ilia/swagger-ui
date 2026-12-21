const md = `# Heading one
## Heading two
### Heading three
Paragraph with **bold**, *em*, ~~del~~, \`inline code\` and a [link](http://example.com).

- item one
- item two

1. first

| Col A | Col B |
|-------|-------|
| cell  | cell  |

> A block quote

---

\`\`\`
code block line
\`\`\`
`
const sec = {
  basic:{type:"http",scheme:"basic",description:"Basic auth"}, bearer:{type:"http",scheme:"bearer",bearerFormat:"JWT"},
  key:{type:"apiKey",in:"header",name:"X-Key"}, oidc:{type:"openIdConnect",openIdConnectUrl:"http://x.test/oidc"},
  oauth:{type:"oauth2",description:"OAuth **desc**",flows:{authorizationCode:{authorizationUrl:"http://x.test/a",tokenUrl:"http://x.test/t",scopes:{"read:a":"read things","write:a":"write things"}},password:{tokenUrl:"http://x.test/t",scopes:{"read:a":"read"}}}}}
const Pet = {type:"object",title:"Pet",description:"A **pet** with a [link](http://e.com)",required:["id","name"],"x-ext":"v",externalDocs:{url:"http://e.com",description:"docs"},properties:{id:{type:"integer",format:"int64",example:1,minimum:1},name:{type:"string",pattern:"^a",description:"the `name`"},status:{type:"string",enum:["a","b"],default:"a"},old:{type:"string",deprecated:true},ro:{type:"string",readOnly:true},tags:{type:"array",items:{$ref:"#/components/schemas/Tag"}},map:{type:"object",additionalProperties:{type:"string"}},either:{oneOf:[{type:"string"},{type:"integer"}]}},xml:{name:"pet"}}
const schemas = {Pet,Tag:{type:"object",properties:{id:{type:"integer"},label:{type:"string"}}},Enum:{type:"string",enum:["x","y"]},All:{allOf:[{$ref:"#/components/schemas/Tag"},{type:"object",properties:{extra:{type:"number"}}}]},Old:{type:"object",deprecated:true,properties:{a:{type:"string"}}}}
const params=[{name:"req",in:"query",required:true,description:"Required **string** param",schema:{type:"string",minLength:2,default:"hello"}},{name:"en",in:"query",description:"enum",schema:{type:"string",enum:["one","two"]}},{name:"multi",in:"query",description:"multi enum",schema:{type:"array",items:{type:"string",enum:["m1","m2","m3"]}}},{name:"arr",in:"query",description:"array",schema:{type:"array",items:{type:"string"},default:["one"]}},{name:"bool",in:"header",schema:{type:"boolean"}},{name:"obj",in:"query",content:{"application/json":{schema:{$ref:"#/components/schemas/Tag"}}}},{name:"ex",in:"query",schema:{type:"string"},examples:{A:{summary:"Example A",value:"a"},B:{value:"b"}}},{name:"dep",in:"cookie",deprecated:true,schema:{type:"string",format:"date"},"x-p":1,allowEmptyValue:true}]
const ok={description:"**OK** response",headers:{"X-Rate":{description:"rate",schema:{type:"integer"}}},content:{"application/json":{schema:{$ref:"#/components/schemas/Pet"},examples:{one:{summary:"First",description:"ex *desc*",value:{id:1,name:"abc",ok:true,n:null,f:1.5}},two:{value:{id:2}}}},"application/xml":{schema:{$ref:"#/components/schemas/Pet"}}},links:{L:{operationId:"getAll",parameters:{id:"$response.body#/id"},description:"link"}}}
const op=(id,x={})=>({operationId:id,summary:`Summary of ${id}`,description:"Operation description with `code` and [link](http://e.com)",tags:["main"],responses:{200:{description:"ok"},default:{description:"unexpected"}},...x})
const base=(v)=>({openapi:v,info:{title:"Kitchen sink",version:"1.0.0",description:md,termsOfService:"http://e.com/t",contact:{name:"C",email:"c@e.com",url:"http://e.com"},license:{name:"MIT",url:"http://e.com/l"}},externalDocs:{description:"Find out more",url:"http://e.com"},
 servers:[{url:"/api",description:"local"},{url:"https://{env}.e.com:{port}",description:"vars",variables:{env:{default:"dev",enum:["dev","prod"],description:"environment"},port:{default:"443"}}}],
 tags:[{name:"main",description:"Main *tag*",externalDocs:{description:"tag docs",url:"http://e.com"}},{name:"body",description:"Bodies"}],security:[{basic:[]}],
 paths:{"/all":{get:op("getAll",{parameters:params,externalDocs:{description:"op docs",url:"http://e.com"},responses:{200:ok,404:{description:"not found"}},security:[{oauth:["read:a"]}],"x-op":"ext"}),put:op("putAll"),post:op("postAll",{tags:["body"],requestBody:{required:true,description:"Body **desc**",content:{"application/json":{schema:{$ref:"#/components/schemas/Pet"}},"application/xml":{schema:{$ref:"#/components/schemas/Pet"}}}},responses:{200:ok},callbacks:{cb:{"{$request.query.url}":{post:{responses:{200:{description:"cb ok"}}}}}}}),delete:op("delAll"),options:op("optAll"),head:op("headAll"),patch:op("patchAll"),trace:op("traceAll")},
 "/form":{post:op("form",{tags:["body"],requestBody:{content:{"multipart/form-data":{schema:{type:"object",required:["file"],properties:{file:{type:"string",format:"binary",description:"file"},txt:{type:"string"},list:{type:"array",items:{type:"string"}},en:{type:"string",enum:["a","b"]}}}}}}})},
 "/old":{get:op("oldOp",{deprecated:true})},"/img":{get:op("img",{responses:{200:{description:"img",content:{"image/png":{schema:{type:"string",format:"binary"}}}}}})},"/fail":{get:op("fail")}},components:{schemas,securitySchemes:sec}})
export const oas30=base("3.0.3")
const s31={Everything:{$id:"https://e.com/s",$comment:"a comment",$anchor:"anc",title:"Everything",description:"**desc** with `code`",type:"object",deprecated:true,required:["str"],properties:{str:{type:"string",minLength:1,maxLength:9,pattern:"^a",format:"email",examples:["a@b.c"]},num:{type:["number","null"],minimum:1,exclusiveMaximum:10,multipleOf:2},en:{enum:["a","b"]},c:{const:"z"},arr:{type:"array",prefixItems:[{type:"string"}],items:{type:"integer"},contains:{type:"integer"},minItems:1,uniqueItems:true},ro:{type:"string",readOnly:true,default:"d"},wo:{type:"string",writeOnly:true}},patternProperties:{"^x-":{type:"string"}},additionalProperties:{type:"string"},dependentRequired:{str:["num"]},dependentSchemas:{num:{type:"object"}},if:{type:"object"},then:{type:"object"},else:{type:"object"},not:{type:"string"},oneOf:[{type:"object"},{type:"string"}],$defs:{d:{type:"string"}},"x-ext":{a:1,b:["c"]},externalDocs:{url:"http://e.com"},xml:{name:"e"},discriminator:{propertyName:"en"}},Voc:{$schema:"https://json-schema.org/draft/2020-12/schema",$vocabulary:{"https://e.com/v":true},type:"string"},Never:false}
export const oas31={...base("3.1.0"),jsonSchemaDialect:"https://spec.openapis.org/oas/3.1/dialect/base",webhooks:{hook:{post:op("hook")}}}
oas31.info={...oas31.info,summary:"Info summary"}; oas31.components={...oas31.components,schemas:{...schemas,...s31},securitySchemes:{...sec,mtls:{type:"mutualTLS"}}}
export const oas32={...structuredClone(oas31),openapi:"3.2.0"}; oas32.paths["/q"]={query:op("queryOp"),additionalOperations:{COPY:op("copyOp")}}
export const oas20={swagger:"2.0",info:{title:"Swagger two",version:"1",description:md},host:"localhost:"+(process.env.PORT||8199),basePath:"/api",schemes:["http","https"],consumes:["application/json"],produces:["application/json","application/xml"],securityDefinitions:{b:{type:"basic"},k:{type:"apiKey",in:"query",name:"k"},o:{type:"oauth2",flow:"implicit",authorizationUrl:"http://x.test/a",scopes:{"r":"read"}}},paths:{"/p":{post:{summary:"post",parameters:[{name:"body",in:"body",required:true,schema:{$ref:"#/definitions/T"}},{name:"q",in:"query",type:"array",items:{type:"string",enum:["a","b"]},collectionFormat:"multi"}],responses:{200:{description:"ok",schema:{$ref:"#/definitions/T"},examples:{"application/json":{a:1}},headers:{H:{type:"string",description:"h"}}}}},put:{parameters:[{name:"f",in:"formData",type:"file"},{name:"t",in:"formData",type:"string",required:true}],consumes:["multipart/form-data"],responses:{200:{description:"ok"}}}}},definitions:{T:{type:"object",required:["a"],properties:{a:{type:"integer",example:1},b:{type:"string",enum:["x"]}}}}}
export const broken=structuredClone(oas30); broken.paths["/all"].get.responses[200].content["application/json"].schema={$ref:"#/components/schemas/Nope"}; broken.paths["/all"].put.requestBody={$ref:"#/nope"}
