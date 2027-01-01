// ===== book-gift-library/app.js =====
// Complete working app.js — navigation, show(), upload, reader, IndexedDB, cloud fetch

const CATS = ["همه","عمومی","رمان و ادبیات","علمی","تاریخ","آموزشی","کودک","مذهبی","زبان","هنر","تجاری"];
let activeCat = "همه", selectedFile = null, pdfDoc = null, page = 1, scale = 1.3, rot = 0, currentId = null, bookmarks = {}, useNative = true;
const $ = id => document.getElementById(id);

// Apply ad banner text from config if available
if (window.APP_CONFIG) {
  const adEl = document.getElementById("adText");
  if (adEl) adEl.textContent = APP_CONFIG.adBannerText;
}

// Set up PDF.js worker
if (typeof pdfjsLib !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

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
  d.transaction("books", "readwrite").objectStore("books").delete(id);
}

// ===================== LocalStorage helpers =====================
function getBooks() {
  try { return JSON.parse(localStorage.getItem("kb_books") || "[]"); } catch { return []; }
}
function saveBooks(b) {
  localStorage.setItem("kb_books", JSON.stringify(b));
}

// ===================== Cloud fetch =====================
async function fetchCloudBooks() {
  try {
    const cfg = window.ARVAN_CONFIG || (typeof CONFIG !== "undefined" ? CONFIG : {});
    if (!cfg || !cfg.booksUrl) return [];
    const r = await fetch(cfg.booksUrl + "?t=" + Date.now());
    if (!r.ok) return [];
    const j = await r.json();
    const arr = Array.isArray(j) ? j : (j.books || []);
    return arr.filter(b => b.fileUrl || b.id);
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
  const q = ($("q") ? $("q").value || "" : "").trim();
  let cloud = await fetchCloudBooks();
  let local = getBooks().filter(b => !b.fileUrl);
  let all = [...cloud, ...local];
  window._allBooks = all;

  let list = all.filter(b =>
    (activeCat === "همه" || b.cat === activeCat) &&
    (!q || (b.title + (b.author || "") + (b.cat || "") + (b.desc || "")).includes(q))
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
        <small>${b.sizeMB || "?"} MB • ⬇ ${b.dl || 0}</small>
        <button onclick="openBook('${b.id}')">📖 خواندن آنلاین</button>
        <button onclick="downloadBook('${b.id}')" style="background:#ffb703;color:#000">⬇ دانلود</button>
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
          <button onclick="openLocal('${b.id}')">📖 خواندن</button>
          <button onclick="delLocal('${b.id}')" style="background:#c0392b;color:#fff">حذف</button>
        </div>
      `).join("")
    : `<p class="pad">کتابی دانلود نکرده‌اید.</p>`;
}

async function delLocal(id) {
  await idbDel(id);
  renderMine();
}

window.renderMine = renderMine;
window.delLocal = delLocal;
window.openLocal = openLocal;

// ===================== Upload =====================
function resetUploadForm() {
  // Optionally reset upload form fields — can be expanded
}

function uploadBook() {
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

  (async function doUpload() {
    try {
      const cfg = window.ARVAN_CONFIG || {};
      const endpoint = cfg.uploadEndpoint;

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
        meta = j.book || meta;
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
      renderBooks();
      setTimeout(() => show("home"), 1200);
    } catch (e) {
      if (upStatus) upStatus.textContent = "خطا: " + e.message;
    }
  })();
}

window.uploadBook = uploadBook;

// ===================== File picker =====================
function pick(f) {
  if (!f) return;
  if (f.type !== "application/pdf") { alert("❌ فقط فایل PDF مجاز است"); return; }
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
async function loadPdf(data) {
  const cv = $("cv");
  const iframe = $("nativePDF");
  const outline = $("outline");
  
  if (useNative) {
     // Native Mode
     if (cv) cv.classList.add('hidden');
     if (outline) outline.classList.add('hidden');
     if (iframe) {
        iframe.classList.remove('hidden');
        iframe.src = data;
     }
     // Disable PDF.js document to free memory if any
     pdfDoc = null;
     // Update page info manually since we don't have pdfDoc
     const pageInfo = $("pageInfo");
     if (pageInfo) pageInfo.textContent = "حالت نمایش استاندارد (Native PDF)";
  } else {
     // PDF.js Mode
     if (iframe) {
        iframe.classList.add('hidden');
        iframe.src = "";
     }
     if (cv) cv.classList.remove('hidden');
     if (outline) outline.classList.remove('hidden');
     
     pdfDoc = await pdfjsLib.getDocument({ data: data }).promise;
     page = 1;
     renderPage();
     buildOutline();
  }
}

async function openBook(id) {
  let all = window._allBooks || getBooks();
  let b = all.find(x => x.id === id) || getBooks().find(x => x.id === id);
  currentId = id;
  const rTitle = $("rTitle");
  if (rTitle && b) rTitle.textContent = b.title || "بدون عنوان";

  const reader = $("reader");
  if (reader) reader.classList.remove("hidden");

  try {
    if (b && b.fileUrl) {
      if (useNative) {
         await loadPdf(b.fileUrl);
      } else {
         let buf = await (await fetch(b.fileUrl)).arrayBuffer();
         await loadPdf(buf);
      }
    } else {
      let localBooks = await idbAll();
      let l = localBooks.find(x => x.id === id);
      if (!l) { alert("فایل در این دستگاه نیست؛ در حالت ابری آن را فعال کنید"); closeReader(); return; }
      // For local files, we create a blob URL to avoid loading entire file into memory if native
      if (useNative) {
         const blobUrl = URL.createObjectURL(l.blob);
         await loadPdf(blobUrl);
      } else {
         await loadPdf(await l.blob.arrayBuffer());
      }
    }
    // Increment download counter
    if (b) {
      b.dl = (b.dl || 0) + 1;
      let books = getBooks().map(x => x.id === id ? b : x);
      saveBooks(books);
    }
  } catch (e) {
    console.error("openBook error:", e);
    alert("خطا در باز کردن کتاب: " + e.message);
  }
}

async function openLocal(id) {
  let all = await idbAll();
  let l = all.find(x => x.id === id);
  if (!l) { alert("فایل یافت نشد"); return; }
  currentId = id;
  const rTitle = $("rTitle");
  if (rTitle) rTitle.textContent = l.title || "بدون عنوان";
  const reader = $("reader");
  if (reader) reader.classList.remove("hidden");
  if (useNative) {
     const blobUrl = URL.createObjectURL(l.blob);
     await loadPdf(blobUrl);
  } else {
     await loadPdf(await l.blob.arrayBuffer());
  }
}

async function renderPage() {
  if (!pdfDoc) return;
  let p = await pdfDoc.getPage(page);
  let vp = p.getViewport({ scale: scale, rotation: rot });
  let cv = $("cv");
  if (!cv) return;
  cv.width = vp.width;
  cv.height = vp.height;
  await p.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
  const pageInfo = $("pageInfo");
  if (pageInfo) pageInfo.textContent = `صفحه ${page} از ${pdfDoc.numPages}`;
  window.scrollTo(0, 0);
}

async function buildOutline() {
  try {
    let o = await pdfDoc.getOutline();
    const outlineEl = $("outline");
    if (outlineEl) {
      outlineEl.innerHTML = o
        ? o.map(x => `<a href="#" onclick="jumpDest('${x.dest}');return false">${esc(x.title)}</a>`).join(" ")
        : "";
    }
  } catch (e) { /* no outline */ }
}

async function jumpDest(dest) {
  let d = typeof dest === "string" ? await pdfDoc.getDestination(dest) : dest;
  if (d) {
    page = (await pdfDoc.getPageIndex(d[0])) + 1;
    renderPage();
  }
}

function go(d) {
  if (!pdfDoc) return;
  page = Math.min(pdfDoc.numPages, Math.max(1, page + d));
  renderPage();
}

function zoomBy(d) {
  if (useNative) return; 
  scale = Math.max(0.5, Math.min(3, scale + d));
  renderPage();
}

function rotate() {
  if (useNative) return;
  rot = (rot + 90) % 360;
  renderPage();
}

function toggleNight() {
  const reader = $("reader");
  if (reader) reader.classList.toggle("night");
}

function closeReader() {
  const reader = $("reader");
  if (reader) reader.classList.add("hidden");
}

function bookmark() {
  if (useNative) { alert("در حالت نمایش استاندارد (Native)، امکان نشان‌گذاری خودکار وجود ندارد."); return; }
  bookmarks[currentId] = page;
  localStorage.setItem("kb_bm", JSON.stringify(bookmarks));
  alert("🔖 صفحه " + page + " نشان شد");
}

async function blobOf(id) {
  let b = (window._allBooks || getBooks()).find(x => x.id === id);
  if (b && b.fileUrl) return await (await fetch(b.fileUrl)).blob();
  let all = await idbAll();
  return all.find(x => x.id === id)?.blob;
}

async function downloadCurrent() {
  // Find book object to get correct URL or use blob
  // In native mode we don't have blob in memory necessarily
  let book = (window._allBooks || []).find(x => x.id === currentId);
  
  if (book && book.fileUrl) {
      // It's a cloud book
      window.open(book.fileUrl); // Open in new tab to trigger download/view
      return;
  }
  
  // Fallback to original logic for local books
  let bl = await blobOf(currentId);
  if (!bl) { alert("فایل در دسترس نیست"); return; }
  let a = document.createElement("a");
  a.href = URL.createObjectURL(bl);
  a.download = ($("rTitle") ? $("rTitle").textContent : "book") + ".pdf";
  a.click();
}

async function downloadBook(id) {
  let bl = await blobOf(id);
  if (!bl) {
    alert("ابتدا حالت ابری را فعال کنید یا کتاب را روی همین دستگاه آپلود کرده باشید");
    return;
  }
  let a = document.createElement("a");
  a.href = URL.createObjectURL(bl);
  a.download = id + ".pdf";
  a.click();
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
window.downloadCurrent = downloadCurrent;
window.downloadBook = downloadBook;
window.delLocal = delLocal;
window.uploadBook = uploadBook;
window.pick = pick;
window.renderBooks = renderBooks;
window.renderMine = renderMine;

// ===================== Event listeners & init =====================
document.addEventListener("DOMContentLoaded", () => {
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
        drop.style.background = e === "drop" ? "#e9f5db" : "";
      });
    });

    drop.addEventListener("drop", ev => pick(ev.dataTransfer.files[0]));
  }

  if (fileInput) {
    fileInput.addEventListener("change", ev => pick(ev.target.files[0]));
  }

  // Keyboard navigation for reader
  document.addEventListener("keydown", e => {
    const reader = $("reader");
    if (!reader || reader.classList.contains("hidden")) return;
    if (e.key === "ArrowLeft") go(1);
    if (e.key === "ArrowRight") go(-1);
  });

  // Register service worker
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
});
</script>
