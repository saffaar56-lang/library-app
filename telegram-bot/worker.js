// کتابخانه ما — Telegram Bot Webhook روی Cloudflare Worker (رایگان)
// وقتی در کانال/گروه فایل PDF بیاید: دانلود از تلگرام -> آپلود در Firebase Storage -> ثبت در Firestore
// تنظیمات (wrangler secret / داشبورد Cloudflare):
//   TELEGRAM_TOKEN, TELEGRAM_SECRET, FIREBASE_API_KEY, FIREBASE_PROJECT_ID, FIREBASE_STORAGE_BUCKET, FIREBASE_APP_ID
// راهنمای کامل: TELEGRAM.md

const MAX = 20 * 1024 * 1024;
async function send(chat_id, text) {
  await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id, text, parse_mode: "HTML" })
  });
}
async function tgFileUrl(file_id) {
  const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${file_id}`);
  const j = await r.json();
  return `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${j.result.file_path}`;
}
// آپلود در Firebase Storage با REST API (بدون SDK): POST /upload/storage/v1/b/{bucket}/o?uploadType=media&name=books/{id}.pdf
async function fbUpload(fileId, bytes, name) {
  const url = `https://firebasestorage.googleapis.com/v0/b/${FIREBASE_STORAGE_BUCKET}/o?uploadType=media&name=${encodeURIComponent("books/" + fileId + ".pdf")}`;
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/pdf", "x-goog-api-key": FIREBASE_API_KEY }, body: bytes });
  if (!r.ok) throw new Error("Firebase upload failed: " + await r.text());
  const token = (await r.json()).downloadTokens;
  return `https://firebasestorage.googleapis.com/v0/b/${FIREBASE_STORAGE_BUCKET}/o/${encodeURIComponent("books/" + fileId + ".pdf")}?alt=media&token=${token}`;
}
async function fbSaveBook(book) {
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/books/${book.id}`;
  const fields = {};
  for (const [k, v] of Object.entries(book)) fields[k] = typeof v === "number" ? { integerValue: String(v) } : { stringValue: String(v ?? "") };
  const r = await fetch(url, { method: "PATCH", headers: { "content-type": "application/json", "x-goog-api-key": FIREBASE_API_KEY }, body: JSON.stringify({ fields }) });
  if (!r.ok) throw new Error("Firestore save failed: " + await r.text());
}

export default {
  async fetch(req, env) {
    // تزریق secretها به متغیرهای سراسری
    Object.assign(globalThis, {
      TELEGRAM_TOKEN: env.TELEGRAM_TOKEN, TELEGRAM_SECRET: env.TELEGRAM_SECRET,
      FIREBASE_API_KEY: env.FIREBASE_API_KEY, FIREBASE_PROJECT_ID: env.FIREBASE_PROJECT_ID,
      FIREBASE_STORAGE_BUCKET: env.FIREBASE_STORAGE_BUCKET, FIREBASE_APP_ID: env.FIREBASE_APP_ID
    });
    if (req.headers.get("x-telegram-bot-api-secret-token") !== env.TELEGRAM_SECRET)
      return new Response("Forbidden", { status: 403 });

    const up = (await req.json()) || {};
    const msg = up.channel_post || up.message || up.edited_message;
    if (!msg) return new Response("ok");

    const doc = msg.document;
    const chatId = msg.chat.id;
    if (!doc || !/pdf$/i.test(doc.file_name || "") || doc.mime_type !== "application/pdf") return new Response("ok");
    if (doc.file_size > MAX) { await send(chatId, "⚠️ این PDF بیش از ۲۰ مگابایت است و به کتابخانه اضافه نشد."); return new Response("ok"); }

    try {
      const url = await tgFileUrl(doc.file_id);
      const bytes = await (await fetch(url)).arrayBuffer();
      if (bytes.byteLength > MAX) { await send(chatId, "⚠️ حجم فایل بیش از ۲۰ مگابایت است."); return new Response("ok"); }

      const id = "tg" + doc.file_id.replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
      const cleanName = (doc.file_name || "کتاب").replace(/\.pdf$/i, "");
      // عنوان از کپشن پیام (اگر باشد) وگرنه نام فایل
      const title = (msg.caption || cleanName).slice(0, 200);
      const fileUrl = await fbUpload(id, bytes, cleanName);
      await fbSaveBook({
        id, title, author: "", cat: "عمومی", desc: (msg.caption || "").slice(0, 500),
        sizeMB: (bytes.byteLength / 1048576).toFixed(2), dl: 0,
        fileUrl, source: "telegram", telegramChat: String(msg.chat.title || msg.chat.username || chatId),
        date: new Date().toISOString()
      });
      await send(chatId, `✅ کتاب «<b>${title}</b>» به کتابخانه ما اضافه شد 📚`);
    } catch (e) {
      await send(chatId, "❌ خطا در افزودن کتاب: " + e.message);
    }
    return new Response("ok");
  }
};
