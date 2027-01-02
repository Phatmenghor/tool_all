import { createHash, createHmac } from "node:crypto";
import { expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { SCAN_TOOLS } from "../scan-tools";

function run(name: string, input: string, options = {}) {
  return SCAN_TOOLS["json-" + name](new Opts({ input, ...options })).text;
}
function check(name: string, input: string, expected: unknown, options = {}) {
  expect(run(name,input,options)).toBe(JSON.stringify(expected,null,2));
}
const row = (path: string, kind: string) => ({path,kind});

it("redacts values and names", () => {
  const input = '{"apiKey":"a","token":"b","password":"c","credentials":"d","header":"Bearer example"}';
  const hits = ["key","token","password","credential","token"].map((kind,i)=>({path:"$."+["apiKey","token","password","credentials","header"][i],kind,preview:i===4?"Bea***":"***"}));
  check("secret-detector",input,hits);
  check("secret-detector",input,hits.slice(0,4),{patterns:false});
});
it("limits previews by Unicode character and hides sensitive path segments", () => {
  const secret = "sk-" + "x".repeat(18);
  const input = JSON.stringify({auth:[{apiKey:secret,password:"😀abc",token:"abcdefgh"}], [secret]:{pwd:"abc"}});
  check("secret-detector",input,[
    {path:"$.auth[0].apiKey",kind:"key",preview:"sk-***"},
    {path:"$.auth[0].password",kind:"password",preview:"😀***"},
    {path:"$.auth[0].token",kind:"token",preview:"ab***"},
    {path:'$["***"].pwd',kind:"password",preview:"***"},
  ]);
  const repeated = input.slice(0,-1) + ',"' + secret + '":null}';
  for (const sample of [input,repeated]) {
    expect(JSON.stringify(SCAN_TOOLS["json-secret-detector"](new Opts({input:sample})))).not.toContain(secret);
  }
  expect(()=>run("secret-detector",input+"!")).toThrow("Check the JSON syntax and input size.");
});
it("identifies personal fields", () => {
  const input = '["test@example.invalid","+00000000000"]';
  const email = row("$[0]","email");
  check("pii-detector",input,[email,row("$[1]","phone")]);
  check("pii-detector",input,[email],{phones:false});
});
it("counts repeated keys separately from precision warnings", () => {
  const input = '{"a":9007199254740993,"a":2}';
  check("duplicate-key-detector",input,['The key "a" appears more than once (line 1); the last value is kept.']);
  check("duplicate-key-detector",input,1,{countOnly:true});
});
it("checks prototype keys", () => {
  const input = '{"__proto__":{},"constructor":{"prototype":null}}';
  const first = row("$.__proto__","__proto__");
  check("prototype-pollution-detector",input,[first,row("$.constructor","constructor"),row("$.constructor.prototype","prototype")]);
  check("prototype-pollution-detector",input,[first],{extended:false});
});
it("reports types", () => {
  check("type-detector","[null]",[row("$","array"),row("$[0]","null")]);
  check("type-detector","[null]",[row("$","array")],{nested:false});
});
it("counts fields and distinct scalar types", () => {
  const input = '{"A":"X","a":"x"}';
  check("field-frequency",input,[{field:"A",count:1},{field:"a",count:1}]);
  check("field-frequency",input,[{field:"a",count:2}],{ignoreCase:true});
  check("value-frequency",input,[{value:"X",count:1},{value:"x",count:1}]);
  check("value-frequency",input,[{value:"x",count:2}],{ignoreCase:true});
  expect(()=>run("value-frequency","9007199254740993")).toThrow();
});
it("filters empty values independently", () => {
  const input = '[null,"",[],{}]';
  const rows = ["null","empty string","empty array","empty object"].map((kind,i)=>row("$["+i+"]",kind));
  check("null-field-analyzer",input,rows);
  ["strings","arrays","objects"].forEach((key,i)=>check("null-field-analyzer",input,rows.filter((_,j)=>j!==i+1),{[key]:false}));
});
for (const algorithm of ["sha256","sha384","sha512"]) {
  it("matches independent UTF-8 digests for "+algorithm,()=>{
    const input = '{"z": 1,"a":"ខ្មែរ😀"}';
    const key = " test fixture ";
    for (const canonical of [true,false]) {
      const data = canonical ? '{"a":"ខ្មែរ😀","z":1}' : input;
      expect(run("sha256-hash",input,{algorithm,canonical})).toBe(createHash(algorithm).update(data).digest("hex"));
      expect(run("hmac-generator",input,{algorithm,canonical,key})).toBe(createHmac(algorithm,key).update(data).digest("hex"));
    }
  });
}
it("rejects missing keys and ambiguous canonical inputs",()=>{
  expect(()=>run("hmac-generator","{}")).toThrow();
  expect(()=>run("sha256-hash",'{"a":1,"a":2}',{canonical:true})).toThrow();
});
it.each(Object.keys(SCAN_TOOLS))("%s rejects malformed and blank input", slug=>{
  for (const input of ["{"," "]) expect(()=>SCAN_TOOLS[slug](new Opts({input,key:"fixture"}))).toThrow();
});
