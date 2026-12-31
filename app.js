const CATS=["همه","عمومی","رمان و ادبیات","علمی","تاریخ","آموزشی","کودک","مذهبی","زبان","هنر","تجاری"];
let activeCat="همه", selectedFile=null, pdfDoc=null, page=1, scale=1.3, rot=0, currentId=null, bookmarks={};
const $=id=>document.getElementById(id);
if(window.APP_CONFIG) $("adText").textContent=APP_CONFIG.adBannerText;
pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

// --- IndexedDB برای حالت محلی آفلاین ---
function db(){return new Promise((res,rej)=>{let r=indexedDB.open("ketabkhane-ma",1);r.onupgradeneeded=()=>r.result.createObjectStore("books",{keyPath:"id"});r.onsuccess=()=>res(r.result);r.onerror=rej})}
async function idbPut(b){let d=await db();return new Promise((res,rej)=>{let t=d.transaction("books","readwrite");t.objectStore("books").put(b);t.oncomplete=res;t.onerror=rej})}
async function idbAll(){let d=await db();return new Promise(res=>{let q=d.transaction("books").objectStore("books").getAll();q.onsuccess=()=>res(q.result||[]);q.onerror=()=>res([])})}
async function idbDel(id){let d=await db();d.transaction("books","readwrite").objectStore("books").delete(id)}
function getBooks(){return JSON.parse(localStorage.getItem("kb_books")||"[]")}
function saveBooks(b){localStorage.setItem("kb_books",JSON.stringify(b))}
// کتاب‌های ابری (Firebase/Firestore) — شامل کتاب‌های رسیده از ربات تلگرام
async function fetchCloudBooks(){
 try{
  const cfg=window.FIREBASE_CONFIG; if(!cfg?.projectId||!cfg?.apiKey) return [];
  const r=await fetch(`https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/books?key=${cfg.apiKey}`);
  if(!r.ok) return []; const j=await r.json();
  return (j.documents||[]).map(d=>{const o={id:d.name.split("/").pop()};for(const[k,v]of Object.entries(d.fields||{}))o[k]=v.integerValue!==undefined?+v.integerValue:(v.stringValue||"");return o}).filter(b=>b.fileUrl);
 }catch(e){return[]}
}

// دسته‌ها + کتاب‌ها
$("cats").innerHTML=CATS.map(c=>`<button class="${c==activeCat?'act':''}" onclick="setCat('${c}',this)">${c}</button>`).join("");
function setCat(c,el){activeCat=c;document.querySelectorAll(".cats button").forEach(b=>b.classList.remove("act"));el.classList.add("act");renderBooks()}
function show(id){["home","upload","mine"].forEach(x=>$(x).classList.toggle("hidden",x!==id));if(id==="mine")renderMine();window.scrollTo(0,0)}
async function renderBooks(){
 let q=($("q").value||"").trim();
 let cloud=await fetchCloudBooks();
 let local=getBooks().filter(b=>!b.fileUrl);
 let all=[...cloud,...local];
 window._allBooks=all;
 let list=all.filter(b=>(activeCat==="همه"||b.cat===activeCat)&&(!q||(b.title+b.author+b.cat+b.desc).includes(q)));
 $("empty").style.hidden=list.length?"none":"block";
 $("books").innerHTML=list.map(b=>`<div class="card"><span class="badge">${b.cat}</span><h3>${esc(b.title)}</h3><p>✍️ ${esc(b.author||"نامشخص")}</p><p>${esc((b.desc||"").slice(0,90))}</p><small>${b.sizeMB} MB • ⬇ ${b.dl||0}</small><button onclick="openBook('${b.id}')">📖 خواندن آنلاین</button><button onclick="downloadBook('${b.id}')" style="background:#ffb703;color:#000">⬇ دانلود</button></div>`).join("");
}
function esc(s){return String(s||"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]))}
async function renderMine(){let all=await idbAll();$("myBooks").innerHTML=all.length?all.map(b=>`<div class="card"><h3>${esc(b.title)}</h3><small>${(b.blob.size/1048576).toFixed(1)} MB</small><button onclick="openLocal('${b.id}')">📖 خواندن</button><button onclick="delLocal('${b.id}')" style="background:#c0392b">حذف</button></div>`).join(""):`<p class="pad">کتابی دانلود نکرده‌اید.</p>`}
async function delLocal(id){await idbDel(id);renderMine()}

// آپلود — سقف ۲۰ مگابایت
$("drop").onclick=()=>$("file").click();
["dragover","dragleave","drop"].forEach(e=>$("drop").addEventListener(e,ev=>{ev.preventDefault();$("drop").style.background=e==="drop"?"#e9f5db":""}));
$("drop").addEventListener("drop",ev=>pick(ev.dataTransfer.files[0])); $("file").onchange=ev=>pick(ev.target.files[0]);
function pick(f){if(!f)return; if(f.type!=="application/pdf"){alert("❌ فقط فایل PDF مجاز است");return} if(f.size>20*1024*1024){alert("❌ حجم فایل بیش از ۲۰ مگابایت است: "+(f.size/1048576).toFixed(1)+"MB");return}
 selectedFile=f;$("fileInfo").textContent=`📄 ${f.name} — ${(f.size/1048576).toFixed(2)} MB`;
 if(!$("title").value)$("title").value=f.name.replace(/\.pdf$/i,"");}
async function uploadBook(){
 if(!selectedFile){alert("یک فایل PDF انتخاب کنید");return} if(!$("title").value.trim()){alert("عنوان کتاب را بنویسید");return}
 $("prog").classList.remove("hidden");$("prog").value=30;$("upStatus").textContent="در حال آماده‌سازی…";
 let id="b"+Date.now(), meta={id,title:$("title").value,author:$("author").value,cat:$("cat").value,desc:$("desc").value,sizeMB:(selectedFile.size/1048576).toFixed(2),dl:0,date:new Date().toISOString()};
 try{
   // اگر Firebase تنظیم شده باشد: آپلود ابری عمومی (هزاران کتاب، پلن رایگان)
   if(window.FIREBASE_CONFIG?.apiKey){meta.fileUrl=await firebaseUpload(selectedFile,id);meta.cloud=true;$("upStatus").textContent="✅ روی فضای ابری منتشر شد و برای همه قابل مشاهده است";}
   else{await idbPut({id,title:meta.title,author:meta.author,cat:meta.cat,blob:selectedFile});meta.local=true;$("upStatus").textContent="✅ در حالت محلی ذخیره شد. برای انتشار عمومی Firebase را فعال کنید (README).";}
   let all=getBooks();all.unshift(meta);saveBooks(all);$("prog").value=100;renderBooks();setTimeout(()=>show("home"),1200);
 }catch(e){$("upStatus").textContent="خطا: "+e.message}
}
async function firebaseUpload(file,id){
 const {initializeApp}=await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js");
 const {getStorage,ref,uploadBytesResumable,getDownloadURL}=await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js");
 const app=initializeApp(FIREBASE_CONFIG), st=getStorage(app), r=ref(st,`books/${id}.pdf`);
 return new Promise((res,rej)=>{let t=uploadBytesResumable(r,file);t.on("state_changed",s=>{$("prog").value=s.bytesTransferred/s.totalBytes*100},rej,async()=>res(await getDownloadURL(r)))});
}
// ریدر حرفه‌ای: زوم، چرخش، شب، بوک‌مارک، فهرست، جستجو با Ctrl+F مرورگر روی متن استخراج‌شده
async function loadPdf(data){pdfDoc=await pdfjsLib.getDocument({data}).promise;page=1;renderPage();buildOutline()}
async function openBook(id){let b=(window._allBooks||getBooks()).find(x=>x.id===id)||getBooks().find(x=>x.id===id);currentId=id;$("rTitle").textContent=b.title;$("reader").classList.remove("hidden");
 if(b?.fileUrl){let buf=await (await fetch(b.fileUrl)).arrayBuffer();await loadPdf(buf)}
 else{let all=await idbAll();let l=all.find(x=>x.id===id);if(!l){alert("فایل در این دستگاه نیست؛ در حالت ابری آن را فعال کنید");closeReader();return}await loadPdf(await l.blob.arrayBuffer())}
 b.dl=(b.dl||0)+1;saveBooks(getBooks().map(x=>x.id===id?b:x));}
async function openLocal(id){let all=await idbAll();let l=all.find(x=>x.id===id);currentId=id;$("rTitle").textContent=l.title;$("reader").classList.remove("hidden");await loadPdf(await l.blob.arrayBuffer())}
async function renderPage(){if(!pdfDoc)return;let p=await pdfDoc.getPage(page),vp=p.getViewport({scale,rotation:rot}),cv=$("cv");cv.width=vp.width;cv.height=vp.height;await p.render({canvasContext:cv.getContext("2d"),viewport:vp}).promise;$("pageInfo").textContent=`صفحه ${page} از ${pdfDoc.numPages}`;window.scrollTo(0,0)}
async function buildOutline(){try{let o=await pdfDoc.getOutline();$("outline").innerHTML=o?o.map(x=>`<a href="#" onclick="jumpDest('${x.dest}');return false">${esc(x.title)}</a>`).join(" "):""}catch(e){}}
async function jumpDest(dest){let d=typeof dest==="string"?await pdfDoc.getDestination(dest):dest;if(d){page=(await pdfDoc.getPageIndex(d[0]))+1;renderPage()}}
function go(d){if(!pdfDoc)return;page=Math.min(pdfDoc.numPages,Math.max(1,page+d));renderPage()}
function zoomBy(d){scale=Math.max(0.5,Math.min(3,scale+d));renderPage()}function rotate(){rot=(rot+90)%360;renderPage()}
function toggleNight(){$("reader").classList.toggle("night")}function closeReader(){$("reader").classList.add("hidden")}
function bookmark(){bookmarks[currentId]=page;localStorage.setItem("kb_bm",JSON.stringify(bookmarks));alert("🔖 صفحه "+page+" نشان شد")}
async function blobOf(id){let b=(window._allBooks||getBooks()).find(x=>x.id===id);if(b?.fileUrl)return await (await fetch(b.fileUrl)).blob();let all=await idbAll();return all.find(x=>x.id===id)?.blob}
async function downloadCurrent(){let bl=await blobOf(currentId);let a=document.createElement("a");a.href=URL.createObjectURL(bl);a.download=$("rTitle").textContent+".pdf";a.click()}
async function downloadBook(id){let bl=await blobOf(id);if(!bl){alert("ابتدا حالت ابری را فعال کنید یا کتاب را روی همین دستگاه آپلود کرده باشید");return}let a=document.createElement("a");a.href=URL.createObjectURL(bl);a.download=id+".pdf";a.click()}
document.addEventListener("keydown",e=>{if($("reader").classList.contains("hidden"))return;if(e.key==="ArrowLeft")go(1);if(e.key==="ArrowRight")go(-1)});
renderBooks();
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
