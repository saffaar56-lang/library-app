#!/usr/bin/env python3
"""
واردکننده کتاب‌های قبلی کانال تلگرام به کتابخانه ما (Firebase)
فقط یک بار اجرا می‌شود: پیام‌های گذشته کانال را می‌خواند، PDFهای زیر ۲۰MB را
دانلود و در Firebase آپلود می‌کند و در Firestore ثبت می‌کند.

پیش‌نیاز: یک API ID و Hash از https://my.telegram.org و نصب telethon
    pip install telethon requests

استفاده:
    TELEGRAM_API_ID=12345 TELEGRAM_API_HASH=xxxx python3 import_channel.py @CHANNEL_USERNAME
احراز هویت با شماره موبایل و کد تلگرام انجام می‌شود (یک بار، بعد در فایل session ذخیره می‌شود).
تنظیمات Firebase از config.js سایت خوانده می‌شود.
"""
import os, sys, json, re, pathlib
import requests

MAX = 20 * 1024 * 1024

def load_firebase_config():
    p = pathlib.Path(__file__).parent.parent / "config.js"
    t = p.read_text(encoding="utf-8")
    cfg = {}
    for k in ["apiKey", "projectId", "storageBucket", "appId"]:
        m = re.search(rf"{k}\s*:\s*\"([^\"]*)\"", t)
        cfg[k] = m.group(1) if m else ""
    if not cfg["apiKey"]:
        sys.exit("❌ اول config.js را با تنظیمات Firebase پر کنید (مرحله اتصال Firebase).")
    return cfg

def fb_upload(cfg, book_id, data: bytes):
    bucket = cfg["storageBucket"]
    name = f"books/{book_id}.pdf"
    url = f"https://firebasestorage.googleapis.com/v0/b/{bucket}/o?uploadType=media&name={requests.utils.quote(name, safe='')}"
    r = requests.post(url, data=data, headers={"content-type": "application/pdf", "x-goog-api-key": cfg["apiKey"]})
    r.raise_for_status()
    token = r.json().get("downloadTokens", "")
    return f"https://firebasestorage.googleapis.com/v0/b/{bucket}/o/{requests.utils.quote(name, safe='')}?alt=media&token={token}"

def fb_save(cfg, book):
    url = f"https://firestore.googleapis.com/v1/projects/{cfg['projectId']}/databases/(default)/documents/books/{book['id']}"
    fields = {k: ({"integerValue": str(v)} if isinstance(v, int) else {"stringValue": str(v)}) for k, v in book.items()}
    r = requests.patch(url, json={"fields": fields}, headers={"content-type": "application/json", "x-goog-api-key": cfg["apiKey"]})
    r.raise_for_status()

async def main():
    from telethon import TelegramClient
    channel = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("CHANNEL")
    if not channel:
        sys.exit("استفاده: python3 import_channel.py @channel_username")
    api_id = int(os.environ["TELEGRAM_API_ID"]); api_hash = os.environ["TELEGRAM_API_HASH"]
    cfg = load_firebase_config()
    client = TelegramClient("ketabkhane_import", api_id, api_hash)
    await client.start()
    done = skipped = 0
    async for msg in client.iter_messages(channel):
        doc = msg.file
        if not doc or not (doc.name or "").lower().endswith(".pdf"):
            continue
        if doc.size and doc.size > MAX:
            skipped += 1; print(f"⏭ رد شد (بزرگ‌تر از ۲۰MB): {doc.name}"); continue
        data = await msg.download_media(file=bytes) if False else None
        # دانلود با telethon
        path = await msg.download_media(file="/tmp/tgbook.pdf")
        data = pathlib.Path(path).read_bytes()
        if len(data) > MAX:
            skipped += 1; continue
        title = ((msg.text or doc.name).split("\n")[0] or doc.name).replace(".pdf", "")[:200]
        book_id = "tg" + str(msg.id)
        url = fb_upload(cfg, book_id, data)
        fb_save(cfg, {"id": book_id, "title": title, "author": "", "cat": "عمومی",
                       "desc": (msg.text or "")[:500], "sizeMB": f"{len(data)/1048576:.2f}",
                       "dl": 0, "fileUrl": url, "source": "telegram-import", "date": msg.date.isoformat()})
        done += 1; print(f"✅ اضافه شد: {title}")
    print(f"\nتمام شد. اضافه‌شده: {done} | ردشده: {skipped}")
    await client.disconnect()

if __name__ == "__main__":
    import asyncio; asyncio.run(main())
