# 🤖 اتصال ربات تلگرام به «کتابخانه ما»

**بله، کاملاً شدنی است.** از این به بعد هر فایلی که در کانال/گروه بفرستید، خودکار وارد سایت می‌شود.
دو بخش دارد:

| بخش | برای چه؟ | وضعیت |
|---|---|---|
| **A) ربات خودکار** (`worker.js`) | فایل‌های **جدید** از این لحظه به بعد | با Webhook روی Cloudflare Worker رایگان |
| **B) واردکننده** (`import_channel.py`) | فایل‌های **قدیمیِ موجود** در کانال | یک بار اجرا می‌شود |

> ⚠️ محدودیت تلگرام: بات‌ها نمی‌توانند پیام‌های **قبل از عضویتشان** در کانال را ببینند؛ برای همین بخش B وجود دارد.

---

## پیش‌نیاز (مشترک هر دو بخش)
1. سایت باید به **Firebase** وصل شده باشد (`config.js` پر شده باشد) — فایل‌ها آنجا ذخیره می‌شوند.
2. در تلگرام به **@BotFather** پیام بدهید ← `/newbot` ← یک اسم و یوزرنیم برای بات انتخاب کنید ← **TOKEN** را نگه دارید.
3. بات را **ادمین کانال** کنید (دسترسی Post Messages کافی است).

## بخش A — ربات خودکار (فایل‌های جدید)

روی کامپیوتر:
```bash
cd telegram-bot
npm install
npx wrangler login
npx wrangler deploy
```
بعد این secretها را وارد کنید (`npx wrangler secret put <NAME>` برای هر کدام):
```
TELEGRAM_TOKEN          توکن بات از BotFather
TELEGRAM_SECRET         یک رمز دلخواه که خودتان انتخاب می‌کنید (مثلاً یک رشته تصادفی)
FIREBASE_API_KEY        از config.js پروژه Firebase
FIREBASE_PROJECT_ID
FIREBASE_STORAGE_BUCKET
FIREBASE_APP_ID
```
در پایان، آدرس Worker را به تلگرام معرفی کنید:
```
https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://ketabkhane-ma-telegram.<شما>.workers.dev&secret_token=<TELEGRAM_SECRET>
```
✅ تمام. از حالا هر PDF زیر ۲۰MB که در کانال بیاید: دانلود ← آپلود در Firebase ← ثبت در کتابخانه ← پیام تأیید در کانال.
عنوان کتاب از **کپشن پیام** برداشته می‌شود؛ اگر کپشن نداشت، از نام فایل.

## بخش B — واردکردن کتاب‌های قدیمی کانال (یک بار)
1. از https://my.telegram.org یک **API ID** و **API Hash** بگیرید.
2. در `config.js` مطمئن شوید تنظیمات Firebase وارد شده.
3. اجرا کنید:
```bash
cd telegram-bot
pip install telethon requests
TELEGRAM_API_ID=12345 TELEGRAM_API_HASH=xxxx python3 import_channel.py @your_channel
```
4. کد تأیید تلگرام را وارد کنید؛ اسکریپت همه PDFهای کانال را یکی‌یکی منتقل می‌کند.
   (فایل‌های بالای ۲۰MB رد می‌شوند — طبق قانون کتابخانه.)

## نکات مهم
- هزینه هر دو بخش: **صفر** (Cloudflare Worker رایگان: روزی ۱۰۰هزار درخواست؛ Firebase رایگان).
- کتاب‌های با کپی‌رایت را منتشر نکنید؛ قانون حذف سریع بگذارید.
- اگر بات پیام تأیید نفرستاد: اول مطمئن شوید بات ادمین کانال است و Webhook درست ست شده (`getWebhookInfo`).
