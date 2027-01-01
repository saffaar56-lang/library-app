import './vendor-foliate/view.js';
const cfg = window.LIBRARY_CONFIG;
const grid = document.getElementById('grid');
const msg = document.getElementById('msg');
let books = [], currentView = null;

async function loadBooks(){
  try{
    const r = await fetch(cfg.catalogUrl + '?t=' + Date.now());
    books = await r.json();
  }catch(e){ msg.textContent = 'فهرست کتاب‌ها بارگذاری نشد.'; return; }
  render();
}
function render(){
  const q = document.getElementById('q').value.trim();
  const fmt = document.getElementById('fmt').value;
  const list = books.filter(b =>
    (!fmt || b.format === fmt) &&
    (!q || (b.title + ' ' + b.author).includes(q)));
  if(document.getElementById('ad')) document.getElementById('ad').style.display = cfg.adsEnabled ? '' : 'none';
  grid.innerHTML = list.length ? '' : '<p>کتابی پیدا نشد.</p>';
  list.forEach(b=>{
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<span class="fmt">${b.format.toUpperCase()}</span><h3></h3><p></p><p class="desc"></p>`;
    card.querySelector('h3').textContent = b.title;
    card.querySelector('p').textContent = b.author + (b.category ? ' • ' + b.category : '');
    card.querySelector('.desc').textContent = b.description || '';
    const read = document.createElement('button'); read.textContent = 'خواندن آنلاین';
    read.onclick = ()=>openBook(b);
    const dl = document.createElement('a'); dl.className='dl'; dl.href=b.fileUrl; dl.download=''; dl.textContent='دانلود';
    card.append(read, dl); grid.appendChild(card);
  });
}
async function openBook(b){
  const dlg = document.getElementById('reader');
  const body = document.getElementById('readerBody');
  document.getElementById('readerTitle').textContent = b.title;
  document.getElementById('dlLink').href = b.fileUrl;
  body.innerHTML = ''; currentView = null;
  if(!dlg.open) dlg.showModal();
  try{
    if(b.format === 'pdf'){
      const f = document.createElement('iframe'); f.src = b.fileUrl; body.appendChild(f);
    } else if(b.format === 'txt'){
      const t = await (await fetch(b.fileUrl)).text();
      const pre = document.createElement('pre'); pre.textContent = t; body.appendChild(pre);
    } else if(b.format === 'epub' || b.format === 'mobi'){
      const view = document.createElement('foliate-view'); body.appendChild(view);
      try{ await view.open(b.fileUrl); currentView = view; }catch(err){ body.innerHTML='<p>AUTOTEST-ERR '+String(err)+' '+ (err.stack||'') +'</p>'; throw err; }
    } else { msg.textContent = 'فرمت پشتیبانی نمی‌شود.'; }
  }catch(e){ body.innerHTML = '<p style="padding:20px">بازکردن کتاب ناموفق بود. ممکن است فایل روی سرور اجازه دسترسی مرورگر (CORS) نداشته باشد.</p>'; }
}
document.getElementById('searchBtn').addEventListener('click', render);
document.getElementById('q').addEventListener('keydown', e=>{ if(e.key==='Enter') render(); });
document.getElementById('fmt').addEventListener('change', render);
document.getElementById('closeReader').addEventListener('click', ()=>document.getElementById('reader').close());
document.getElementById('nextBtn').addEventListener('click', async()=>{ try{ await currentView?.next?.(); }catch(e){} });
document.getElementById('prevBtn').addEventListener('click', async()=>{ try{ await currentView?.prev?.(); }catch(e){} });
loadBooks();
