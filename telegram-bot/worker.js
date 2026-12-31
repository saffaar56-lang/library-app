// کتابخانه ما — ربات تلگرام روی Cloudflare Worker (رایگان)
// PDF در کانال/گروه -> آپلود در آروان (S3) -> به‌روزرسانی books.json
// Secretهای لازم (wrangler secret put):
//   TELEGRAM_TOKEN, TELEGRAM_SECRET, ARVAN_ACCESS_KEY, ARVAN_SECRET_KEY
// اختیاری: ARVAN_ENDPOINT (پیش‌فرض https://s3.ir-tbz-sh1.arvanstorage.ir) ARVAN_BUCKET=ketabkhane-ma ARVAN_REGION
const MAX = 20 * 1024 * 1024;
const enc = new TextEncoder();
async function sha256hex(buf){const h=await crypto.subtle.digest("SHA-256",buf);return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,"0")).join("")}
async function hmac(key,data){const k=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return await crypto.subtle.sign("HMAC",k,enc.encode(data))}
async function s3Put(env,key,body,type,opts={}){
  const endpoint=(env.ARVAN_ENDPOINT||"https://s3.ir-tbz-sh1.arvanstorage.ir").trim().replace(/\/$/,"");
  const bucket=(env.ARVAN_BUCKET||"ketabkhane-ma").trim(), region=(opts.region||env.ARVAN_REGION||"ir-tbz-sh1").trim().toLowerCase();
  const accessKey=(env.ARVAN_ACCESS_KEY||"").trim(), secretKey=(env.ARVAN_SECRET_KEY||"").trim();
  const url=`${endpoint}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
  const now=new Date(), amz=now.toISOString().replace(/[:-]|\.\d{3}/g,""), day=amz.slice(0,8);
  const payloadHash=opts.unsigned?"UNSIGNED-PAYLOAD":await sha256hex(body);
  const headers={host:new URL(endpoint).host,"x-amz-date":amz};
  if(opts.signContentType) headers["content-type"]=type;
  if(!opts.unsigned) headers["x-amz-content-sha256"]=payloadHash;
  if(opts.signContentType && !opts.unsigned){} // keep
  const signedKeys=opts.minimal?["host","x-amz-date"]:Object.keys(headers).sort();
  const signed=signedKeys.join(";");
  const canonHeaders=signedKeys.map(k=>k+":"+(k==="host"?headers.host:k==="content-type"?type:k==="x-amz-content-sha256"?payloadHash:amz)).join("\n");
  const canon=`PUT\n/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}\n\n${canonHeaders}\n\n${signed}\n${payloadHash}`;
  const scope=`${day}/${region}/s3/aws4_request`;
  const toSign=`AWS4-HMAC-SHA256\n${amz}\n${scope}\n${await sha256hex(enc.encode(canon))}`;
  let k=await hmac(enc.encode("AWS4"+secretKey),day);
  k=await hmac(k,region); k=await hmac(k,"s3"); k=await hmac(k,"aws4_request");
  const sig=[...new Uint8Array(await hmac(k,toSign))].map(b=>b.toString(16).padStart(2,"0")).join("");
  const hdrs={Authorization:`AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signed}, Signature=${sig}`};
  if(opts.signContentType) hdrs["content-type"]=type;
  if(!opts.unsigned) hdrs["x-amz-content-sha256"]=payloadHash;
  hdrs["x-amz-date"]=amz;
  const r=await fetch(url,{method:"PUT",headers:hdrs,body});
  if(!r.ok) throw new Error("Arvan upload failed: "+(await r.text()).slice(0,300));
  return url;
}
async function s3GetJson(env){
  const base=(env.ARVAN_ENDPOINT||"https://s3.ir-tbz-sh1.arvanstorage.ir").replace(/\/$/,"")+"/"+(env.ARVAN_BUCKET||"ketabkhane-ma");
  try{const r=await fetch(base+"/books.json?t="+Date.now()); if(r.ok){const j=await r.json(); return Array.isArray(j)?j:(j.books||[])}}catch(e){}
  return [];
}
async function send(env,chat_id,text){
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id,text,parse_mode:"HTML"})});
}
async function handleUpload(req,env){
  const cors={"access-control-allow-origin":"*","access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"content-type"};
  if(req.method==="OPTIONS") return new Response(null,{headers:cors});
  if(req.method!=="POST") return new Response("Method Not Allowed",{status:405,headers:cors});
  if(!env.ARVAN_ACCESS_KEY||!env.ARVAN_SECRET_KEY) return Response.json({error:"سرور آپلود پیکربندی نشده است"},{status:503,headers:cors});
  let form; try{form=await req.formData()}catch(e){return Response.json({error:"فرم ارسال نشد"},{status:400,headers:cors})}
  const file=form.get("file");
  if(!file||!(file instanceof File)) return Response.json({error:"فایل PDF ارسال نشده است"},{status:400,headers:cors});
  if(file.type!=="application/pdf"||!/\.pdf$/i.test(file.name||"")) return Response.json({error:"فقط PDF مجاز است"},{status:400,headers:cors});
  if(file.size>MAX) return Response.json({error:"حجم فایل بیش از ۲۰ مگابایت است"},{status:413,headers:cors});
  const bytes=await file.arrayBuffer();
  if(new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-") return Response.json({error:"فایل PDF معتبر نیست"},{status:400,headers:cors});
  const id="web"+Date.now()+Math.random().toString(36).slice(2,8);
  const title=String(form.get("title")||file.name.replace(/\.pdf$/i,"")).slice(0,200);
  const fileUrl=await s3Put(env,`books/${id}.pdf`,bytes,"application/pdf");
  const books=await s3GetJson(env);
  const rec={id,title,author:String(form.get("author")||"").slice(0,120),cat:String(form.get("cat")||"عمومی").slice(0,40),desc:String(form.get("desc")||"").slice(0,500),sizeMB:(bytes.byteLength/1048576).toFixed(2),dl:0,fileUrl,source:"web",date:new Date().toISOString()};
  books.unshift(rec);
  await s3Put(env,"books.json",enc.encode(JSON.stringify(books,null,2)),"application/json");
  return Response.json({ok:true,book:rec},{headers:cors});
}
// ====== پروکسی خواندن با CORS (باکت آروان هدر CORS نمی‌دهد) ======
function corsHeaders(extra={}){return {"access-control-allow-origin":"*","access-control-allow-methods":"GET,HEAD,OPTIONS","access-control-allow-headers":"range,content-type","access-control-expose-headers":"content-length,content-range,accept-ranges",...extra}}
function arvanBase(env){return (env.ARVAN_ENDPOINT||"https://s3.ir-tbz-sh1.arvanstorage.ir").replace(/\/$/,"")+"/"+(env.ARVAN_BUCKET||"ketabkhane-ma")}
async function handleBooks(req,env){
  const cors=corsHeaders();
  if(req.method==="OPTIONS") return new Response(null,{headers:cors});
  try{
    const r=await fetch(arvanBase(env)+"/books.json?t="+Date.now(),{cf:{cacheTtl:0}});
    const body=await r.text();
    return new Response(body,{status:r.ok?200:502,headers:corsHeaders({"content-type":"application/json; charset=utf-8","cache-control":"no-store"})});
  }catch(e){return Response.json({error:"دریافت فهرست کتاب‌ها ناموفق بود: "+e.message},{status:502,headers:cors})}
}
async function handleFile(req,env){
  const cors=corsHeaders();
  if(req.method==="OPTIONS") return new Response(null,{headers:cors});
  if(req.method!=="GET"&&req.method!=="HEAD") return new Response("Method Not Allowed",{status:405,headers:cors});
  const u=new URL(req.url);
  const key=(u.searchParams.get("key")||"").replace(/^\/+/, "");
  // فقط کلیدهای داخل باکت (بدون ../ یا http) مجازند
  if(!key||key.includes("..")||/^[a-z]+:/i.test(key)||!key.toLowerCase().endsWith(".pdf")) return Response.json({error:"کلید فایل نامعتبر است"},{status:400,headers:cors});
  const rnd="dr"+Date.now()+Math.random().toString(36).slice(2,8);
  const path=key.split("/").map(encodeURIComponent).join("/");
  const headers={};
  const range=req.headers.get("range"); if(range) headers.range=range;
  const ac=req.headers.get("if-none-match"); if(ac) headers["if-none-match"]=ac;
  const up=await fetch(arvanBase(env)+"/"+path,{method:req.method==="HEAD"?"HEAD":"GET",headers});
  const out=new Headers(cors);
  for(const h of ["content-type","content-length","content-range","accept-ranges","etag","last-modified"]){const v=up.headers.get(h); if(v) out.set(h,v)}
  if(!out.has("content-type")) out.set("content-type","application/pdf");
  out.set("cache-control","public, max-age=86400");
  if(!up.ok&&up.status!==304){return Response.json({error:"فایل در فضای ابری یافت نشد ("+up.status+")"},{status:up.status===404?404:502,headers:cors})}
  return new Response(req.method==="HEAD"?null:up.body,{status:up.status,headers:out});
}
export default{
  async fetch(req,env){
    const url=new URL(req.url);
    if(url.pathname==="/books") return await handleBooks(req,env);
    if(url.pathname==="/file") return await handleFile(req,env);
    if(url.pathname==="/diag"){const variants=[{name:"full-ir",signContentType:true},{name:"minimal-unsigned-ir",minimal:true,unsigned:true},{name:"full-us",signContentType:true,region:"us-east-1"},{name:"minimal-ir",minimal:true}];const out=[];for(const v of variants){try{await s3Put(env,"books/diag.txt",enc.encode("ok-"+v.name),"text/plain",v);out.push(v.name+":OK")}catch(e){out.push(v.name+":FAIL "+String(e.message).slice(0,120))}}return Response.json(out)}
    if(url.pathname==="/envcheck"){const a=(env.ARVAN_ACCESS_KEY||"").trim(),s=(env.ARVAN_SECRET_KEY||"").trim();return Response.json({accessLen:a.length,secretLen:s.length,accessHasSpace:/\s/.test(env.ARVAN_ACCESS_KEY||""),secretHasSpace:/\s/.test(env.ARVAN_SECRET_KEY||""),region:(env.ARVAN_REGION||"(default ir-tbz-sh1)").trim(),endpoint:env.ARVAN_ENDPOINT||"(default)",bucket:env.ARVAN_BUCKET||"(default ketabkhane-ma)"})}
    if(url.pathname==="/upload"){try{return await handleUpload(req,env)}catch(e){return Response.json({error:e.message},{status:500,headers:{"access-control-allow-origin":"*"}})}}
    if(req.headers.get("x-telegram-bot-api-secret-token")!==env.TELEGRAM_SECRET) return new Response("Forbidden",{status:403});
    const up=await req.json().catch(()=>({}));
    const msg=up.channel_post||up.message||up.edited_message; if(!msg) return new Response("ok");
    const doc=msg.document, chatId=msg.chat.id;
    if(!doc||!/pdf$/i.test(doc.file_name||"")||doc.mime_type!=="application/pdf") return new Response("ok");
    if(doc.file_size>MAX){await send(env,chatId,"⚠️ این PDF بیش از ۲۰ مگابایت است و اضافه نشد.");return new Response("ok")}
    try{
      const fr=await (await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/getFile?file_id=${doc.file_id}`)).json();
      const bytes=await (await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_TOKEN}/${fr.result.file_path}`)).arrayBuffer();
      if(bytes.byteLength>MAX){await send(env,chatId,"⚠️ حجم فایل بیش از ۲۰ مگابایت است.");return new Response("ok")}
      const id="tg"+doc.file_id.replace(/[^A-Za-z0-9]/g,"").slice(0,32);
      const clean=(doc.file_name||"کتاب").replace(/\.pdf$/i,"");
      const title=(msg.caption||clean).slice(0,200);
      const fileUrl=await s3Put(env,`books/${id}.pdf`,bytes,"application/pdf");
      const books=await s3GetJson(env);
      books.unshift({id,title,author:"",cat:"عمومی",desc:(msg.caption||"").slice(0,500),sizeMB:(bytes.byteLength/1048576).toFixed(2),dl:0,fileUrl,source:"telegram",date:new Date().toISOString()});
      await s3Put(env,"books.json",enc.encode(JSON.stringify(books,null,2)),"application/json");
      await send(env,chatId,`✅ کتاب «<b>${title}</b>» به کتابخانه ما اضافه شد 📚`);
    }catch(e){await send(env,chatId,"❌ خطا: "+e.message)}
    return new Response("ok");
  }
};
