// کتابخانه ما — ربات تلگرام روی Cloudflare Worker (رایگان)
// PDF در کانال/گروه -> آپلود در آروان (S3) -> به‌روزرسانی books.json
// Secretهای لازم (wrangler secret put):
//   TELEGRAM_TOKEN, TELEGRAM_SECRET, ARVAN_ACCESS_KEY, ARVAN_SECRET_KEY
// اختیاری: ARVAN_ENDPOINT (پیش‌فرض https://s3.ir-tbz-sh1.arvanstorage.ir) ARVAN_BUCKET=ketabkhane-ma ARVAN_REGION
const MAX = 20 * 1024 * 1024;
const enc = new TextEncoder();
async function sha256hex(buf){const h=await crypto.subtle.digest("SHA-256",buf);return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,"0")).join("")}
async function hmac(key,data){const k=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return await crypto.subtle.sign("HMAC",k,enc.encode(data))}
async function s3Put(env,key,body,type){
  const endpoint=(env.ARVAN_ENDPOINT||"https://s3.ir-tbz-sh1.arvanstorage.ir").replace(/\/$/,"");
  const bucket=env.ARVAN_BUCKET||"ketabkhane-ma", region=env.ARVAN_REGION||"ir-tbz-sh1";
  const url=`${endpoint}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
  const now=new Date(), amz=now.toISOString().replace(/[:-]|\.\d{3}/g,""), day=amz.slice(0,8);
  const payloadHash=await sha256hex(body);
  const headers={host:new URL(endpoint).host,"content-type":type,"x-amz-content-sha256":payloadHash,"x-amz-date":amz};
  const signed=Object.keys(headers).sort().join(";");
  const canon=`PUT\n/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}\n\nhost:${headers.host}\ncontent-type:${type}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amz}\n\n${signed}\n${payloadHash}`;
  const scope=`${day}/${region}/s3/aws4_request`;
  const toSign=`AWS4-HMAC-SHA256\n${amz}\n${scope}\n${await sha256hex(enc.encode(canon))}`;
  let k=await hmac(enc.encode("AWS4"+env.ARVAN_SECRET_KEY),day);
  k=await hmac(k,region); k=await hmac(k,"s3"); k=await hmac(k,"aws4_request");
  const sig=[...new Uint8Array(await hmac(k,toSign))].map(b=>b.toString(16).padStart(2,"0")).join("");
  const r=await fetch(url,{method:"PUT",headers:{...headers,Authorization:`AWS4-HMAC-SHA256 Credential=${env.ARVAN_ACCESS_KEY}/${scope}, SignedHeaders=${signed}, Signature=${sig}`},body});
  if(!r.ok) throw new Error("Arvan upload failed: "+await r.text());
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
export default{
  async fetch(req,env){
    const url=new URL(req.url);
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
