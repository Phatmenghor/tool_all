"use client";

/** Free api component (components area). */
import { getFreeApiUrl, getPublicApiUrl } from "@/config/env";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { getToken } from "@/utils/local-storage/token";
import contract from "./free-api-contract.json";

const origin=getFreeApiUrl();
const platform=getPublicApiUrl() || "";
const products="get_api_v1_ecommerce_products";
type Operation=typeof contract[number];
type Key={id:number; name:string;maskedKey:string;status:string;expiresAt:string;remainingHours:number;totalRequests:number;records:number};
const panel="min-w-0 rounded-2xl border bg-card p-5 space-y-4";
const button="inline-block rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary";
const primary="inline-block rounded-lg bg-primary px-4 py-2 text-primary-foreground font-semibold";
const input="w-full rounded-lg border bg-background p-2";
const colors:Record<string,string>={GET:"text-emerald-700 dark:text-emerald-300",POST:"text-blue-700 dark:text-blue-300",PUT:"text-orange-700 dark:text-orange-300",PATCH:"text-purple-700 dark:text-purple-300",DELETE:"text-red-700 dark:text-red-300"};
const format=(v:unknown)=>JSON.stringify(v,null,2);
function download(name:string,content:string){
  const a=document.createElement("a");
  a.download=name;a.href=URL.createObjectURL(new Blob([content],{type:"application/json"}));a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function account(path:string,method="GET",body?:unknown){
  const token=getToken();
  if(!token)throw Error("Sign in to ShadowTools");
  const res=await fetch(platform+"/api/v1/"+path,{method,cache:"no-store",redirect:"error",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
  const result=await res.json().catch(()=>null);
  if(!res.ok||!result)throw Error(result?.message||String(res.status));
  return result;
}

export default function FreeApi({tab,kh}:{tab:string;kh:boolean}){
  const t=(en:string,km:string)=>kh?km:en;
  const [selected,select]=useState(products);
  const [live,setLive]=useState<boolean|null>(null);
  useEffect(()=>{
    function sync(){select(new URLSearchParams(location.search).get("op")||products)}
    sync();window.addEventListener("popstate",sync);
    fetch(origin+"/v3/api-docs",{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(6000)}).then(r=>setLive(r.ok)).catch(()=>setLive(false));
    return ()=>window.removeEventListener("popstate",sync);
  },[]);
  const [search,setSearch]=useState("");
  const op=contract.find(x=>x.id===selected)||contract.find(x=>x.id===products)!;
  const groups=Object.groupBy(contract.filter(x=>(x.method+" "+x.path).toLowerCase().includes(search.toLowerCase())),x=>x.path.split("/").slice(3,["movie","ecommerce"].includes(x.path.split("/")[3])?5:4).join("/"));
  const [key,setKey]=useState("");
  const [history,setHistory]=useState<string[]>([]);
  const nav=[["",t("Overview","ទិដ្ឋភាពទូទៅ")],["docs",t("Documentation","ឯកសារ")],["playground",t("Playground","សាកល្បង")],["my-keys",t("My API Keys","សោ API របស់ខ្ញុំ")],["dashboard",t("Dashboard","ផ្ទាំងព័ត៌មាន")]];
  if(tab==="admin")return <Management kh={kh}/>;
  return <section className="space-y-5 py-5">
    <nav className="flex gap-2 overflow-x-auto whitespace-nowrap" aria-label="Free API">
      {nav.map(([path,label])=><Link className={tab===path?primary:button} key={path} href={"/free-api"+(path?"/"+path:"")+(["docs","playground"].includes(path)?"?op="+op.id:"")}>{label}</Link>)}
      <Link className={button} href="/login">{t("Sign in","ចូល")}</Link>
    </nav>
    {live===false&&<p role="alert">{t("API unavailable. Showing the saved contract.","API មិនអាចប្រើបាន។ កំពុងបង្ហាញឯកសារដែលបានរក្សាទុក។")}</p>}
    {!tab?<div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">{[["E-commerce",products,"Products · Categories · Orders"],["Movie","get_api_v1_movie_movies","Movies · Actors · Genres"]].map(([title,id,subtitle])=><Link className={panel} href={"/free-api/docs?op="+id} key={id}><strong className="text-xl">{title}</strong><p>{subtitle}</p></Link>)}</div>
      <p>{t("Guest reads use shared samples. Keep your key on your server. Personal changes expire after 7 days by default.","ភ្ញៀវអាចអានទិន្នន័យគំរូ។ រក្សាសោនៅម៉ាស៊ីនមេ។ ទិន្នន័យផ្ទាល់ខ្លួនផុតកំណត់ក្រោយ ៧ ថ្ងៃ។")}</p>
      <Link className={primary} href="/free-api/playground">{t("Try API","សាកល្បង API")}</Link>
      <pre className={panel+" overflow-auto"}>curl {origin}/api/v1/ecommerce/products</pre>
    </div>:["dashboard","my-keys"].includes(tab)?<Management kh={kh} owner/>:
    <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className={panel+" max-h-[55vh] overflow-auto lg:max-h-[80vh]"}>
        <input className={input} aria-label="Search endpoints" placeholder={t("Search endpoints","ស្វែងរក API")} value={search} onChange={e=>setSearch(e.target.value)}/>
        {Object.entries(groups).map(([name,ops])=><details key={name} open={!!search||ops?.includes(op)}><summary className="cursor-pointer text-sm font-semibold">{name}</summary>
          {ops?.map(o=><button key={o.id} className={"block w-full break-words rounded p-2 text-left text-xs hover:bg-muted "+(op===o?"bg-muted":"")} onClick={()=>{window.history.pushState(null,"","?op="+o.id);select(o.id)}}><b className={colors[o.method]}>{o.method}</b> {o.path.slice(8)}</button>)}
        </details>)}
      </aside>
      <div className="min-w-0 space-y-4">
        <Experiment key={op.id} op={op} docs={tab==="docs"} secret={key} setSecret={setKey} kh={kh} record={()=>setHistory(prev=>[op.id,...prev].slice(0,20))}/>
        {history.length>0&&<details><summary>{t("History","ប្រវត្តិ")}</summary><button className={button} onClick={()=>setHistory([])}>Clear</button>{history.map((id,i)=><p key={i}>{id}</p>)}</details>}
      </div>
    </div>}
  </section>
}

function Experiment({op,docs,secret,setSecret,kh,record}:{op:Operation;docs:boolean;secret:string;setSecret:(s:string)=>void;kh:boolean;record:()=>void}){
  const t=(en:string,km:string)=>kh?km:en;
  const [id,setId]=useState("1"),[params,setParams]=useState<Record<string,string>>({});
  const [body,setBody]=useState(format(op.example)),[token,setToken]=useState("");
  const [files,setFiles]=useState<FileList|null>(null);
  const [raw,setRaw]=useState(""),[info,setInfo]=useState(""),[view,setView]=useState("JSON"),[headers,setHeaders]=useState("");
  const [media,setMedia]=useState(""),[busy,setBusy]=useState(false),[lang,setLang]=useState("cURL");
  const abort=useRef<AbortController|null>(null);
  useEffect(()=>()=>abort.current?.abort(),[]);
  useEffect(()=>()=>{if(media)URL.revokeObjectURL(media)},[media]);
  const accountOnly=op.path.startsWith("/api/v1/api-keys");
  const path=op.path.replace("{id}",/^\d+$/.test(id)?id:"0");
  const qs=new URLSearchParams(Object.entries(params).filter(([,v])=>v)).toString();
  const url=(accountOnly?platform:origin)+path+(qs?"?"+qs:"");
  const json=["POST","PUT","PATCH"].includes(op.method)&&!op.upload;
  const sample=(accountOnly?platform:origin)+op.path.replace("{id}","1");
  const snippet=lang==="cURL"?"curl -X "+op.method+" '"+sample+"'"+(json?" -H 'Content-Type: application/json' -d '"+format(op.example)+"'":""):lang==="Python"?'requests.request("'+op.method+'", "'+sample+'")':lang==="Java"?'HttpRequest.newBuilder(URI.create("'+sample+'")).method("'+op.method+'", HttpRequest.BodyPublishers.noBody()).build()':'fetch("'+sample+'", {method:"'+op.method+'"})';
  let parsed:unknown;try{parsed=JSON.parse(raw)}catch{}
  const rows=parsed&&typeof parsed==="object"&&"data" in parsed&&Array.isArray(parsed.data)?parsed.data:[];
  async function send(){
    if(busy||op.method==="DELETE"&&!confirm(t("Delete this record?","លុបទិន្នន័យនេះ?")))return;
    setBusy(true);setInfo("…");setRaw("");setMedia("");setHeaders("");
    const started=performance.now();abort.current=new AbortController();
    try{
      if(op.path.includes("{id}")&&!/^[1-9]\d*$/.test(id))throw Error("Invalid ID");
      const h:Record<string,string>={};
      if(accountOnly){const jwt=getToken();if(!jwt)throw Error("Sign in");h.Authorization="Bearer "+jwt}
      else {if(secret)h["X-API-Key"]=secret;if(token)h.Authorization="Bearer "+token}
      let payload:FormData|string|undefined;
      if(op.upload){
        if(!files?.length)throw Error("Choose a PNG or JPEG");
        const form=new FormData();for(const file of Array.from(files))form.append(path.endsWith("multiple")?"files":"file",file);payload=form;
      }else if(json){payload=JSON.stringify(JSON.parse(body));h["Content-Type"]="application/json"}
      const r=await fetch(url,{method:op.method,headers:h,body:payload,redirect:"error",credentials:"omit",cache:"no-store",signal:AbortSignal.any([abort.current.signal,AbortSignal.timeout(30000)])});
      const blob=await r.blob();
      setInfo(r.status+" · "+Math.round(performance.now()-started)+" ms · "+blob.size+" B");record();
      setHeaders(format(Object.fromEntries(r.headers)));
      if(/^(image|video)\//.test(blob.type))setMedia(URL.createObjectURL(blob));
      else setRaw(await blob.text());
    }catch(e){setInfo(e instanceof Error?e.message:"Unavailable")}finally{setBusy(false)}
  }
  return <div className="space-y-4">
    <h2 className="break-all font-mono"><b className={colors[op.method]}>{op.method}</b> {url}</h2>
    <button className={button} onClick={()=>navigator.clipboard.writeText(url)}>Copy URL</button>
    <p>{op.description}</p>
    <div className="grid gap-4 xl:grid-cols-2">
      <div className={panel}>
        {!docs&&!accountOnly&&<>
          <strong>{secret?"Personal":"Guest"}</strong>
          <input type="password" autoComplete="off" className={input} value={secret} placeholder="X-API-Key" aria-label="API key" onChange={e=>setSecret(e.target.value)}/>
          <input type="password" autoComplete="off" className={input} value={token} placeholder="Practice bearer token" aria-label="Practice token" onChange={e=>setToken(e.target.value)}/>
        </>}
        {op.path.includes("{id}")&&<label>ID *<input className={input} value={id} onChange={e=>setId(e.target.value)}/></label>}
        <div className="grid grid-cols-2 gap-2">{op.query.map(k=><label key={k} className="text-xs">{k}<input className={input} value={params[k]||""} onChange={e=>setParams({...params,[k]:e.target.value})}/></label>)}</div>
        {json&&<textarea aria-label="Request JSON" className={input+" min-h-56 font-mono text-sm"} readOnly={docs} value={body} onChange={e=>setBody(e.target.value)}/>}
        {op.upload&&<input type="file" accept="image/png,image/jpeg" multiple={path.endsWith("multiple")} onChange={e=>setFiles(e.target.files)}/>}
        {docs?<Link className={primary} href={"/free-api/playground?op="+op.id}>{t("Try API","សាកល្បង API")}</Link>:<div className="flex flex-wrap gap-2">
          <button disabled={busy} className={primary} onClick={send}>{t("Send","ផ្ញើ")}</button>
          {busy&&<button className={button} onClick={()=>abort.current?.abort()}>Cancel</button>}
          <button className={button} onClick={()=>{setParams({});setBody(format(op.example));setId("1");setRaw("");setInfo("");setMedia("");setToken("")}}>Reset</button>
        </div>}
      </div>
      {docs?<div className={panel}>
        <select aria-label="Language" className={input} value={lang} onChange={e=>setLang(e.target.value)}>{["cURL","JavaScript","Python","Java"].map(x=><option key={x}>{x}</option>)}</select>
        <pre className="overflow-auto text-xs">{snippet}</pre>
        <button className={button} onClick={()=>navigator.clipboard.writeText(snippet)}>Copy request</button>
        <p>400 Invalid input · 401 Credentials required · 429 Rate limit</p>
        <a className={button} href={origin+"/v3/api-docs"}>OpenAPI</a>
        <button className={button} onClick={()=>download("playground.postman_collection.json",format({info:{name:"ShadowTools",schema:"https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},item:contract.map(o=>({name:o.id,request:{method:o.method,url:(o.path.includes("/api-keys")?platform:origin)+o.path.replace("{id}","1")}}))}))}>Postman</button>
      </div>:<div className={panel+" resize overflow-auto"}>
        <p role="status">{info||t("Ready to send","រួចរាល់")}</p>
        {media&&(path.endsWith("stream")||path.endsWith("video")||path.endsWith("trailer")?<video src={media} controls/>:<img src={media} alt="API response"/>)}
        {raw&&<>
          <select className={input} aria-label="View" value={view} onChange={e=>setView(e.target.value)}>{["JSON","Raw","Headers","Table"].map(x=><option key={x}>{x}</option>)}</select>
          <div className="max-h-[60vh] overflow-auto text-xs">{view==="Table"&&rows.length?<table><thead><tr>{Object.keys(rows[0]).map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{Object.keys(rows[0]).map(k=><td className="p-2" key={k}>{String(row[k]??"")}</td>)}</tr>)}</tbody></table>:<pre>{view==="Headers"?headers:view==="JSON"&&parsed?format(parsed):raw}</pre>}</div>
          {!accountOnly&&!path.includes("/auth/")&&<><button className={button} onClick={()=>navigator.clipboard.writeText(raw)}>Copy</button><button className={button} onClick={()=>download("response.json",raw)}>Download</button></>}
        </>}
      </div>}
    </div>
  </div>
}

function Management({owner=false,kh}:{owner?:boolean;kh:boolean}){
  const [keys,setKeys]=useState<Key[]>([]),[secret,setSecret]=useState("");
  const [policy,setPolicy]=useState<Record<string,number|boolean>>({});
  const [name,setName]=useState(""),[description,setDescription]=useState(""),[days,setDays]=useState(7);
  const [message,status]=useState(""),[busy,setBusy]=useState(false);
  async function refresh(){
    if(owner)setKeys((await account("api-keys/all")).data);
    else setPolicy((await account("admin/free-api")).policy);
  }
  useEffect(()=>{refresh().catch(e=>status(e.message))},[owner]);
  async function change(path:string,method:string,body?:unknown){
    if(busy)return;
    setBusy(true);setSecret("");status("");
    try{
      const result=await account(path,method,body);
      if(result.data?.secret)setSecret(result.data.secret);
      await refresh();status(kh?"បានរក្សាទុក":"Saved");
    }catch(e){status(e instanceof Error?e.message:"Unavailable")}finally{setBusy(false)}
  }
  return <section className={panel}>
    <h2 className="text-xl font-semibold">{owner?(kh?"សោ API របស់ខ្ញុំ":"My API Keys"):"Free API Management"}</h2>
    <p role="status">{message}</p>
    {!owner?<div className="space-y-4">
      <Link className={button} href="/admin/tools/free-api/edit">Listing visibility and ordering</Link>
      {Object.entries(policy).map(([k,v])=><label className="block" key={k}>{k.replaceAll("_"," ")} {typeof v==="boolean"?<input type="checkbox" checked={v} onChange={e=>setPolicy({...policy,[k]:e.target.checked})}/>:<input type="number" className={input} value={v} min={1} onChange={e=>setPolicy({...policy,[k]:Number(e.target.value)})}/>}</label>)}
      {!!Object.keys(policy).length&&<button disabled={busy} className={primary} onClick={()=>change("admin/free-api","PUT",policy)}>Save</button>}
    </div>:<>
      <p>{keys.length} keys · {keys.reduce((n,k)=>n+k.totalRequests,0)} requests · {keys.reduce((n,k)=>n+k.records,0)} records</p>
      <p>Your personal data will be stored for 7 days by default. You can extend the storage period before expiration.</p>
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();change("api-keys","POST",{name,description,retentionDays:days})}}>
        <input className={input} required maxLength={100} aria-label="Name" placeholder="Key name" value={name} onChange={e=>setName(e.target.value)}/>
        <input className={input} maxLength={500} aria-label="Description" placeholder="Description" value={description} onChange={e=>setDescription(e.target.value)}/>
        <select aria-label="Retention" className={input} value={days} onChange={e=>setDays(Number(e.target.value))}>{[1,3,7,14,30,60,90].map(d=><option value={d} key={d}>{d} days</option>)}</select>
        <button className={primary} disabled={busy}>{kh?"បង្កើតសោ":"Create API Key"}</button>
      </form>
      {secret&&<div className={panel}><p>Copy now. This secret appears once.</p><code className="break-all">X-API-Key: {secret}</code><button className={button} onClick={()=>navigator.clipboard.writeText(secret)}>Copy</button><button className={button} onClick={()=>setSecret("")}>Dismiss</button></div>}
      {keys.map(k=><article className={panel} key={k.id}><h3>{k.name} · {k.maskedKey} · {k.status}</h3>
        <p>{k.expiresAt} · {k.remainingHours} h · {k.totalRequests} requests · {k.records} records</p>
        <div className="flex flex-wrap gap-2">{["edit","extend","regenerate",k.status==="DISABLED"?"enable":"disable","reset","revoke","delete"].map(a=><button key={a} className={button} disabled={busy} onClick={()=>{
          const path="api-keys/"+k.id;
          if(a==="edit"){const name=prompt("Name",k.name);if(name)change(path,"PATCH",{name});return}
          if(!confirm(a+" "+k.name+(a==="extend"?" by 7 days":"")+"?"))return;
          if(a==="delete")change(path,"DELETE");else change(path+"/"+a,"POST",a==="extend"?{extendDays:7}:undefined);
        }}>{a}</button>)}</div></article>)}
    </>}
  </section>
}
