# اتصال به آروان‌کلاد (Object Storage)
صندوقچه: `ketabkhane-ma` — منطقه: ایران-شمال غرب (`ir-tbz-sh1`)
Endpoint: `https://s3.ir-tbz-sh1.arvanstorage.ir`
نشانی عمومی فایل‌ها: `https://s3.ir-tbz-sh1.arvanstorage.ir/ketabkhane-ma/<نام‌فایل>`

## ۱) دسترسی عمومی خواندن
در پنل آروان: صندوقچه ketabkhane-ma → «باکت پالیسی» → خواندن عمومی (Public Read / GetObject برای همه) را فعال کنید تا کتاب‌ها بدون کلید در سایت خوانده شوند.

## ۲) کلید دسترسی (محرمانه — فقط سمت سرور)
«مدیریت دسترسی» → ساخت Access Key. Secret را فقط در ربات تلگرام (Cloudflare Secret)، واردکننده کانال، یا Storage Client خودتان بگذارید. **هرگز در config.js یا گیت‌هاب نذارید.**

## ۳) اضافه‌کردن کتاب
- دستی: با ArvanStorageClient یا پنل، PDF را داخل پوشه `books/` آپلود کنید و در `books.json` (داخل صندوقچه) رکوردش را اضافه کنید — یا از ربات تلگرام/واردکننده استفاده کنید که هر دو کار را خودکار انجام می‌دهند.
- نمونه رکورد در books.json:
```json
{"id":"b1","title":"نام کتاب","author":"نویسنده","cat":"عمومی","desc":"","sizeMB":"2.5","dl":0,"fileUrl":"https://s3.ir-tbz-sh1.arvanstorage.ir/ketabkhane-ma/books/b1.pdf","date":"2026-01-01T00:00:00Z"}
```
سایت فهرست را از همین `books.json` می‌خواند.
