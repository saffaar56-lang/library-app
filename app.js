// ===== book-gift-library/app.js =====
// Complete working app.js — navigation, show(), upload, reader, IndexedDB, cloud fetch

const CATS = ["همه","عمومی","رمان و ادبیات","علمی","تاریخ","آموزشی","کودک","مذهبی","زبان","هنر","تجاری"];
let activeCat = "همه", selectedFile = null, pdfDoc = null, page = 1, scale = 1.3, rot = 0, currentId = null, bookmarks = {};
let renderTask = null, openSeq = 0, listSeq = 0, uploading = false;
try { bookmarks = JSON.parse(localStorage.getItem("kb_bm") || "{}") || {}; } catch { bookmarks = {}; }
const $ = id => document.getElementById(id);

// Set up PDF.js worker (اول نسخهٔ محلی، در صورت نبود آن CDN)
if (typeof pdfjsLib !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = (typeof window.PDFJS_WORKER_SRC === "string" && window.PDFJS_WORKER_SRC) || "pdfjs/pdf.worker.min.js";
}

// ---- نگاشت آدرس مستقیم آروان به پروکسی Worker (رفع CORS) ----
function resolveFileUrl(u) {
  const cfg = window.ARVAN_CONFIG || {};
  const proxy = (cfg.proxyBase || "").replace(/\/$/, "");
  if (!u || !proxy) return u;
  const pb = (cfg.publicBase || "").replace(/\/$/, "");
  if (pb && u.startsWith(pb + "/")) {
    return proxy + "/file?key=" + encodeURIComponent(u.slice(pb.length + 1));
  }
  return u;
}
window.resolveFileUrl = resolveFileUrl;

// ===================== IndexedDB helpers =====================
function db() {
  return new Promise((res, rej) => {
    let r = indexedDB.open("ketabkhane-ma", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("books", { keyPath: "id" }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbPut(b) {
  let d = await db();
  return new Promise((res, rej) => {
    let t = d.transaction("books", "readwrite");
    t.objectStore("books").put(b);
    t.oncomplete = res;
    t.onerror = rej;
  });
}
async function idbAll() {
  let d = await db();
  return new Promise(res => {
    let q = d.transaction("books").objectStore("books").getAll();
    q.onsuccess = () => res(q.result || []);
    q.onerror = () => res([]);
  });
}
async function idbDel(id) {
  let d = await db();
  return new Promise((res, rej) => {
    let t = d.transaction("books", "readwrite");
    t.objectStore("books").delete(id);
    t.oncomplete = res;
    t.onerror = rej;
  });
}

// ===================== LocalStorage helpers =====================
function getBooks() {
  try { return JSON.parse(localStorage.getItem("kb_books") || "[]"); } catch { return []; }
}
function saveBooks(b) {
  localStorage.setItem("kb_books", JSON.stringify(b));
}

// آدرس نمونه (YOUR_SUBDOMAIN) یعنی سرور هنوز تنظیم نشده
function realUrl(u) { return u && !u.includes("YOUR_SUBDOMAIN") ? u : ""; }

// شناسه برای استفاده امن داخل onclick
function arg(v) { return esc(JSON.stringify(String(v))); }

// یکسان‌سازی حروف عربی/فارسی و بزرگ/کوچک برای جستجو
function norm(s) { return String(s || "").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\u200c/g, " ").toLowerCase(); }

// ===================== Cloud fetch =====================
async function fetchCloudBooks() {
  try {
    const cfg = window.ARVAN_CONFIG || (typeof CONFIG !== "undefined" ? CONFIG : {});
    const urls = [];
    if (realUrl(cfg.booksUrl)) urls.push(cfg.booksUrl);
    if (realUrl(cfg.booksUrlFallback)) urls.push(cfg.booksUrlFallback);
    else if (realUrl(cfg.publicBase)) urls.push(cfg.publicBase.replace(/\/$/, "") + "/books.json");
    for (const u of urls) {
      try {
        const r = await fetch(u + (u.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" });
        if (!r.ok) continue;
        const j = await r.json();
        const arr = Array.isArray(j) ? j : (j.books || []);
        return arr.filter(b => b && (b.fileUrl || b.id)).map(b => b.fileUrl ? { ...b, fileUrl: resolveFileUrl(b.fileUrl) } : b);
      } catch (e) {
        console.warn("fetchCloudBooks از", u, "ناموفق:", e);
      }
    }
    return [];
  } catch (e) {
    console.warn("fetchCloudBooks error:", e);
    return [];
  }
}

// ===================== Navigation — show() =====================
// This is the CRITICAL function: toggles visibility of home/upload/mine sections.
function show(id) {
  ["home", "upload", "mine"].forEach(x => {
    const el = $(x);
    if (el) {
      if (x === id) {
        el.classList.remove("hidden");
      } else {
        el.classList.add("hidden");
      }
    }
  });
  if (id === "mine") renderMine();
  if (id === "upload") resetUploadForm();
  window.scrollTo(0, 0);
}

// Expose show globally so inline onclick handlers work
window.show = show;

// ===================== Category & Search =====================
function renderCats() {
  const catsEl = $("cats");
  if (!catsEl) return;
  catsEl.innerHTML = CATS.map(c =>
    `<button class="${c === activeCat ? 'act' : ''}" onclick="setCat('${c}', this)">${c}</button>`
  ).join("");
}

function setCat(c, el) {
  activeCat = c;
  document.querySelectorAll(".cats button").forEach(b => b.classList.remove("act"));
  if (el) el.classList.add("act");
  renderBooks();
}

function doSearch() {
  renderBooks();
  const booksEl = $("books");
  if (booksEl) booksEl.scrollIntoView({ behavior: "smooth" });
}

window.doSearch = doSearch;
window.setCat = setCat;

// ===================== Render books grid =====================
async function renderBooks() {
  const seq = ++listSeq;
  const q = norm(($("q") ? $("q").value || "" : "").trim());
  let cloud = await fetchCloudBooks();
  if (seq !== listSeq) return; // نتیجه قدیمی را نادیده بگیر
  const cloudIds = new Set(cloud.map(b => b.id));
  let local = getBooks().filter(b => !b.fileUrl && !cloudIds.has(b.id));
  let all = [...cloud, ...local];
  window._allBooks = all;

  let list = all.filter(b =>
    (activeCat === "همه" || b.cat === activeCat) &&
    (!q || norm([b.title, b.author, b.cat, b.desc].join(" ")).includes(q))
  );

  const emptyEl = $("empty");
  const booksEl = $("books");
  if (emptyEl) emptyEl.style.display = list.length ? "none" : "block";

  if (booksEl) {
    booksEl.innerHTML = list.map(b => `
      <div class="card">
        <span class="badge">${esc(b.cat || "عمومی")}</span>
        <h3>${esc(b.title || "بدون عنوان")}</h3>
        <p>✍️ ${esc(b.author || "نامشخص")}</p>
        <p>${esc((b.desc || "").slice(0, 90))}</p>
        <small>${esc(b.sizeMB || "?")} MB • ⬇ ${Number(b.dl) || 0}</small>
        <button onclick="openBook(${arg(b.id)})">📖 خواندن آنلاین</button>
        <button onclick="downloadBook(${arg(b.id)})" style="background:#ffb703;color:#000">⬇ دانلود</button>
      </div>
    `).join("");
  }
}

function esc(s) {
  return String(s || "").replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

window.esc = esc;

// ===================== My Books (downloaded locally) =====================
async function renderMine() {
  const myBooksEl = $("myBooks");
  if (!myBooksEl) return;
  let all = await idbAll();
  myBooksEl.innerHTML = all.length
    ? all.map(b => `
        <div class="card">
          <h3>${esc(b.title)}</h3>
          <small>${((b.blob ? b.blob.size : 0) / 1048576).toFixed(1)} MB</small>
          <button onclick="openLocal(${arg(b.id)})">📖 خواندن</button>
          <button onclick="delLocal(${arg(b.id)})" style="background:#c0392b;color:#fff">حذف</button>
        </div>
      `).join("")
    : `<p class="pad">کتابی دانلود نکرده‌اید.</p>`;
}

async function delLocal(id) {
  if (!confirm("این کتاب از دستگاه حذف شود؟")) return;
  await idbDel(id);
  saveBooks(getBooks().filter(b => b.id !== id));
  renderMine();
  renderBooks();
}

window.renderMine = renderMine;
window.delLocal = delLocal;
window.openLocal = openLocal;

// ===================== Upload =====================
function resetUploadForm() {
  if (uploading) return;
  selectedFile = null;
  ["file", "title", "author", "desc"].forEach(x => { if ($(x)) $(x).value = ""; });
  ["fileInfo", "upStatus"].forEach(x => { if ($(x)) $(x).textContent = ""; });
  if ($("prog")) $("prog").classList.add("hidden");
}

function uploadBook() {
  if (uploading) return; // جلوگیری از ارسال دوباره
  if (!selectedFile) { alert("یک فایل PDF انتخاب کنید"); return; }
  if (!$("title") || !$("title").value.trim()) { alert("عنوان کتاب را بنویسید"); return; }

  const prog = $("prog");
  const upStatus = $("upStatus");
  if (prog) { prog.classList.remove("hidden"); prog.value = 30; }
  if (upStatus) upStatus.textContent = "در حال آماده‌سازی…";

  let id = "b" + Date.now();
  let meta = {
    id: id,
    title: $("title").value,
    author: $("author") ? $("author").value : "",
    cat: $("cat") ? $("cat").value : "عمومی",
    desc: $("desc") ? $("desc").value : "",
    sizeMB: (selectedFile.size / 1048576).toFixed(2),
    dl: 0,
    date: new Date().toISOString()
  };

  uploading = true;
  (async function doUpload() {
    try {
      const cfg = window.ARVAN_CONFIG || {};
      const endpoint = realUrl(cfg.uploadEndpoint);

      if (endpoint) {
        const fd = new FormData();
        fd.append("file", selectedFile);
        fd.append("title", meta.title);
        fd.append("author", meta.author);
        fd.append("cat", meta.cat);
        fd.append("desc", meta.desc);

        const r = await fetch(endpoint, { method: "POST", body: fd });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "خطا در آپلود ابری");
        meta = (j && j.book) || meta;
        if (upStatus) upStatus.textContent = "✅ کتاب با موفقیت در کتابخانه عمومی منتشر شد 📚";
      } else {
        // Fallback: save locally in IndexedDB
        await idbPut({ id: id, title: meta.title, author: meta.author, cat: meta.cat, blob: selectedFile });
        meta.local = true;
        if (upStatus) upStatus.textContent = "✅ روی این دستگاه ذخیره شد (سرور آپلود هنوز تنظیم نشده)";
      }

      let all = getBooks();
      all.unshift(meta);
      saveBooks(all);
      if (prog) prog.value = 100;
      if (prog) prog.classList.add("hidden");
      resetUploadForm();
      renderBooks();
      setTimeout(() => show("home"), 1200);
    } catch (e) {
      if (upStatus) upStatus.textContent = "خطا: " + e.message;
    } finally {
      uploading = false;
    }
  })();
}

window.uploadBook = uploadBook;

// ===================== File picker =====================
function pick(f) {
  if (!f) return;
  if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) { alert("❌ فقط فایل PDF مجاز است"); return; }
  const maxMB = (window.APP_CONFIG && APP_CONFIG.maxBookMB) || 20;
  if (f.size > maxMB * 1024 * 1024) {
    alert("❌ حجم فایل بیش از " + maxMB + " مگابایت است: " + (f.size / 1048576).toFixed(1) + "MB");
    return;
  }
  selectedFile = f;
  const fi = $("fileInfo");
  if (fi) fi.textContent = `📄 ${f.name} — ${(f.size / 1048576).toFixed(2)} MB`;
  if ($("title") && !$("title").value) {
    $("title").value = f.name.replace(/\.pdf$/i, "");
  }
}

window.pick = pick;

// ===================== PDF Reader =====================
let fitWidth = false, renderSeq = 0, lastPageW = 0;

async function loadPdf(data, seq) {
  if (typeof pdfjsLib === "undefined") throw new Error("کتاب‌خانهٔ PDF بارگذاری نشد؛ اتصال اینترنت را بررسی کنید");
  // isEvalSupported:false آسیب‌پذیری CVE-2024-4367 در این نسخه PDF.js را می‌بندد
  const doc = await pdfjsLib.getDocument({ data: data, isEvalSupported: false }).promise;
  if (seq !== openSeq) { doc.destroy(); return; }
  pdfDoc = doc;
  page = Math.min(doc.numPages, Math.max(1, bookmarks[currentId] || 1));
  await renderPage();
  buildOutline();
}

// آماده‌سازی خواننده و پاک کردن کتاب قبلی
function startReader(id, title) {
  currentId = id;
  if (renderTask) { try { renderTask.cancel(); } catch {} renderTask = null; }
  if (pdfDoc) { try { pdfDoc.destroy(); } catch {} }
  pdfDoc = null;
  if ($("rTitle")) $("rTitle").textContent = title || "بدون عنوان";
  if ($("pageInfo")) $("pageInfo").textContent = "در حال بارگذاری…";
  if ($("outline")) $("outline").innerHTML = "";
  if ($("textLayer")) $("textLayer").innerHTML = "";
  const cv = $("cv");
  if (cv) { cv.width = 0; cv.height = 0; cv.style.width = ""; cv.style.height = ""; }
  if ($("reader")) $("reader").classList.remove("hidden");
  return ++openSeq;
}

async function fetchOk(url) {
  let r;
  try {
    r = await fetch(url, { mode: "cors", credentials: "omit" });
  } catch (e) {
    throw new Error("دسترسی به فایل ممکن نشد (احتمالاً به‌خاطر محدودیت CORS یا نبود اینترنت)");
  }
  if (!r.ok) throw new Error("دریافت فایل ناموفق بود (" + r.status + ")");
  return r;
}

async function openBook(id) {
  let b = (window._allBooks || []).find(x => x.id === id) || getBooks().find(x => x.id === id);
  const seq = startReader(id, b && b.title);
  try {
    let buf;
    if (b && b.fileUrl) {
      buf = await (await fetchOk(resolveFileUrl(b.fileUrl))).arrayBuffer();
    } else {
      let l = (await idbAll()).find(x => x.id === id);
      if (!l) throw new Error("فایل این کتاب روی این دستگاه نیست");
      buf = await l.blob.arrayBuffer();
    }
    if (seq !== openSeq) return;
    await loadPdf(buf, seq);
    // Increment download counter (فقط برای کتاب‌های محلی)
    if (b && seq === openSeq) {
      const local = getBooks();
      const i = local.findIndex(x => x.id === id);
      if (i >= 0) { local[i].dl = (local[i].dl || 0) + 1; saveBooks(local); }
    }
  } catch (e) {
    if (seq !== openSeq) return;
    console.error("openBook error:", e);
    closeReader();
    alert("خطا در باز کردن کتاب: " + e.message);
  }
}

async function openLocal(id) {
  let l = (await idbAll()).find(x => x.id === id);
  if (!l) { alert("فایل یافت نشد"); return; }
  const seq = startReader(id, l.title);
  try {
    await loadPdf(await l.blob.arrayBuffer(), seq);
  } catch (e) {
    if (seq !== openSeq) return;
    closeReader();
    alert("خطا در باز کردن کتاب: " + e.message);
  }
}

function fitScaleFor(p) {
  const reader = $("reader");
  const w = (reader ? reader.clientWidth : 800) - 32; // حاشیه
  const vp1 = p.getViewport({ scale: 1, rotation: (p.rotate + rot) % 360 });
  return Math.max(0.5, Math.min(4, w / vp1.width));
}

async function renderPage() {
  const cv = $("cv");
  const tl = $("textLayer");
  if (!pdfDoc || !cv) return;
  const doc = pdfDoc, num = page, mySeq = ++renderSeq;
  try {
    const p = await doc.getPage(num);
    if (doc !== pdfDoc || num !== page || mySeq !== renderSeq) return;
    if (renderTask) { try { renderTask.cancel(); } catch {} renderTask = null; }

    if (fitWidth) scale = fitScaleFor(p);
    const rotation = (p.rotate + rot) % 360;
    const vp = p.getViewport({ scale: scale, rotation });
    const dpr = Math.min(window.devicePixelRatio || 1, 2); // رندر تیز روی موبایل/رتینا
    const hd = p.getViewport({ scale: scale * dpr, rotation });

    // حفظ موقعیت اسکرول نسبی هنگام زوم/چرخش
    const reader = $("reader");
    const oldW = lastPageW || vp.width;
    const ratio = reader ? (reader.scrollTop + reader.clientHeight / 2) / Math.max(1, (cv.clientHeight || 1)) : 0;

    cv.width = Math.floor(hd.width);
    cv.height = Math.floor(hd.height);
    cv.style.width = vp.width + "px";
    cv.style.height = vp.height + "px";
    lastPageW = vp.width;

    const ctx = cv.getContext("2d", { alpha: false });
    renderTask = p.render({ canvasContext: ctx, viewport: hd });
    await renderTask.promise;
    renderTask = null;
    if (doc !== pdfDoc || mySeq !== renderSeq) return;

    // ---- لایهٔ متن (انتخاب و کپی متن) ----
    if (tl) {
      tl.innerHTML = "";
      tl.style.width = vp.width + "px";
      tl.style.height = vp.height + "px";
      try {
        const tc = await p.getTextContent();
        if (doc === pdfDoc && mySeq === renderSeq && pdfjsLib.renderTextLayer) {
          const task = pdfjsLib.renderTextLayer({
            textContentSource: tc, textContent: tc, container: tl, viewport: vp, textDivs: []
          });
          if (task && task.promise) await task.promise;
        }
      } catch (e) { /* بعضی PDFها متن ندارند */ }
    }

    if ($("pageInfo")) $("pageInfo").textContent = `صفحه ${num} از ${doc.numPages}`;
    if (reader && mySeq === renderSeq) {
      reader.scrollTop = Math.max(0, ratio * (cv.clientHeight || 1) - reader.clientHeight / 2);
    }
    // ذخیرهٔ خودکار آخرین صفحه (مثل نشانک) تا دفعهٔ بعد همان‌جا باز شود
    if (currentId) {
      bookmarks[currentId] = num;
      try { localStorage.setItem("kb_bm", JSON.stringify(bookmarks)); } catch {}
    }
  } catch (e) {
    if (e.name !== "RenderingCancelledException" && doc === pdfDoc) {
      console.error("renderPage:", e);
      if ($("pageInfo")) $("pageInfo").textContent = "خطا در نمایش صفحه؛ دوباره تلاش کنید";
    }
  }
}

function fitWidthToggle() {
  fitWidth = !fitWidth;
  if (fitWidth && $("cv")) { /* scale در renderPage تنظیم می‌شود */ }
  renderPage();
}

async function buildOutline() {
  const doc = pdfDoc;
  try {
    const o = await doc.getOutline();
    const el = $("outline");
    if (!el || doc !== pdfDoc) return;
    el.innerHTML = "";
    (o || []).forEach(x => {
      if (!x || !x.dest) return;
      const a = document.createElement("a");
      a.href = "#";
      a.textContent = x.title || "";
      a.onclick = ev => { ev.preventDefault(); jumpDest(x.dest); };
      el.append(a, " ");
    });
  } catch (e) { /* no outline */ }
}

async function jumpDest(dest) {
  const d = typeof dest === "string" ? await pdfDoc.getDestination(dest) : dest;
  if (d) {
    page = (await pdfDoc.getPageIndex(d[0])) + 1;
    renderPage();
  }
}

function go(d) {
  if (!pdfDoc) return;
  page = Math.min(pdfDoc.numPages, Math.max(1, page + d));
  const reader = $("reader");
  if (reader) reader.scrollTop = 0;
  renderPage();
}

function zoomBy(d) {
  fitWidth = false;
  scale = Math.max(0.5, Math.min(4, scale + d));
  renderPage();
}

function rotate() {
  rot = (rot + 90) % 360;
  renderPage();
}

function toggleNight() {
  const reader = $("reader");
  if (reader) reader.classList.toggle("night");
}

function closeReader() {
  openSeq++;
  if (renderTask) { try { renderTask.cancel(); } catch {} renderTask = null; }
  if (pdfDoc) { try { pdfDoc.destroy(); } catch {} pdfDoc = null; }
  const reader = $("reader");
  if (reader) reader.classList.add("hidden");
}

function bookmark() {
  if (!currentId) return;
  bookmarks[currentId] = page;
  localStorage.setItem("kb_bm", JSON.stringify(bookmarks));
  alert("🔖 صفحه " + page + " نشان شد");
}

function saveFile(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = String(name || "book").replace(/[\\/:*?"<>|]/g, " ").trim() + ".pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function blobOf(id) {
  let b = (window._allBooks || getBooks()).find(x => x.id === id);
  if (b && b.fileUrl) return await (await fetchOk(resolveFileUrl(b.fileUrl))).blob();
  return (await idbAll()).find(x => x.id === id)?.blob;
}

async function downloadBook(id, title) {
  try {
    const bl = await blobOf(id);
    if (!bl) { alert("فایل در دسترس نیست"); return; }
    const b = (window._allBooks || getBooks()).find(x => x.id === id);
    saveFile(bl, title || (b && b.title) || id);
  } catch (e) {
    alert("خطا در دانلود: " + e.message);
  }
}

function downloadCurrent() {
  return downloadBook(currentId, $("rTitle") ? $("rTitle").textContent : "");
}

// Expose all functions globally so inline onclick="..." works without ReferenceError
window.show = show;
window.doSearch = doSearch;
window.setCat = setCat;
window.openBook = openBook;
window.openLocal = openLocal;
window.closeReader = closeReader;
window.go = go;
window.zoomBy = zoomBy;
window.rotate = rotate;
window.toggleNight = toggleNight;
window.bookmark = bookmark;
window.fitWidthToggle = fitWidthToggle;
window.downloadCurrent = downloadCurrent;
window.downloadBook = downloadBook;
window.delLocal = delLocal;
window.uploadBook = uploadBook;
window.pick = pick;
window.renderBooks = renderBooks;
window.renderMine = renderMine;

// ===================== Event listeners & init =====================
document.addEventListener("DOMContentLoaded", () => {
  const cfg = window.APP_CONFIG, ad = $("adText");
  if (cfg && ad) {
    ad.textContent = cfg.adBannerText;
    ad.hidden = !cfg.adsEnabled;
  }

  renderCats();
  renderBooks();

  // Set up drop zone and file input
  const drop = $("drop");
  const fileInput = $("file");

  if (drop) {
    drop.addEventListener("click", () => { if (fileInput) fileInput.click(); });

    ["dragover", "dragleave", "drop"].forEach(e => {
      drop.addEventListener(e, ev => {
        ev.preventDefault();
        drop.style.background = e === "dragover" ? "#e9f5db" : "";
      });
    });

    drop.addEventListener("drop", ev => pick(ev.dataTransfer.files[0]));
  }

  if (fileInput) {
    fileInput.addEventListener("change", ev => {
      pick(ev.target.files[0]);
      ev.target.value = ""; // تا انتخاب دوبارهٔ همان فایل هم trigger شود
    });
  }

  // Keyboard navigation for reader
  document.addEventListener("keydown", e => {
    const reader = $("reader");
    if (!reader || reader.classList.contains("hidden")) return;
    const tag = (e.target && e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key === "ArrowLeft") go(1);
    if (e.key === "ArrowRight") go(-1);
  });

  // Register service worker
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
});
