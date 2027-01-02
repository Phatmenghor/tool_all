import { expect, it } from "vitest";
import { Opts } from "../../shared/opts";
import { ARRAY_TOOLS } from "../array-tools";

const run = (name: string, input: string, options: Record<string, unknown> = {}) =>
  ARRAY_TOOLS["json-array-" + name](new Opts({ input, ...options })).text;

const cases: [string, string, unknown, Record<string, unknown>?][] = [
  ["intersection", '[["A","A",1],["a",1]]', [1]],
  ["intersection", '[["A"],["a"]]', ["A"], { ignoreCase: true }],
  ["union", '[["A"],["a",1]]', ["A","a",1]],
  ["union", '[["A"],["a",1]]', ["A",1], { ignoreCase: true }],
  ["difference", '[["A",1,1],["a"],[2]]', ["A",1]],
  ["difference", '[["A",1],["a"]]', [1], { ignoreCase: true }],
  ["distinct", '[null,null,{},[],[]]', [null,{},[]]],
  ["distinct", '["A","a"]', ["A"], { ignoreCase: true }],
  ["frequency", '[1,null,null]', [{value:null,count:2},{value:1,count:1}]],
  ["frequency", '[1,"A","a"]', [{value:1,count:1},{value:"A",count:2}], { mostFirst:false, ignoreCase:true }],
  ["chunk", "[1,2,3]", [[1,2],[3]]],
  ["chunk", "[1,2]", [[1],[2]], {size:1}],
  ["shuffle", "[1,2,3,4]", [4,3,2,1]],
  ["shuffle", "[1,2,3,4]", [3,4,1,2], {seed:42}],
  ["slice", "[1,2,3]", [2,3]],
  ["slice", "[1,2,3]", [2], {start:-2,end:-1}],
  ["reverse", '[null,["ខ្មែរ😀"]]', [["ខ្មែរ😀"],null]],
  ["zip", "[[1,2],[3]]", [[1,3]]],
  ["zip", "[[1,2],[3]]", [[1,3],[2,null]], {pad:true}],
  ["transpose", "[[1,2],[3,4]]", [[1,3],[2,4]]],
  ["transpose", "[[1],[2,3]]", [[1,2],[null,3]], {pad:true}],
  ["statistics", "[5,1,2,4]", {sum:12,average:3,min:1,max:5,median:3}],
  ["statistics", '[null,"3",2]', {sum:2,average:2,min:2,max:2,median:2}, {skipOther:true}],
  ["statistics", "[]", {sum:0,average:null,min:null,max:null,median:null}],
];

it.each(cases)("%s on %s", (name,input,result,options) => {
  expect(run(name,input,options)).toBe(JSON.stringify(result,null,2));
  expect(run(name,input,{...options,compact:true})).toBe(JSON.stringify(result));
});

it("joins raw strings and JSON values", () => {
  expect(run("join",'["តែ😀",null,{}]')).toBe("តែ😀, null, {}");
  expect(run("join",'["a",null,2]',{separator:"|",skipNull:true})).toBe("a|2");
  expect(run("join","[1,2]",{separator:""})).toBe("12");
});

it("compares nested objects irrespective of key order", () => {
  const item = '{"__proto__":[1],"constructor":null}';
  expect(run("distinct",'['+item+',{"constructor":null,"__proto__":[1]}]',{compact:true})).toBe("["+item+"]");
});

it("rejects invalid inputs", () => {
  for (const input of ["", "[", "{}", "null", "[9007199254740993]"]) expect(() => run("reverse",input)).toThrow();
  expect(() => run("transpose","[[1],[]]")).toThrow();
  expect(() => run("chunk","[]",{size:0})).toThrow();
  expect(() => run("statistics","[null]")).toThrow();
  expect(() => run("union","[1]")).toThrow();
});
