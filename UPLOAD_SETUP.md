# فعال‌سازی آپلود عمومی کاربران (Worker واسط)

پالیسی آروان باید فقط **خواندن عمومی** باشد. کاربران مستقیماً به صندوقچه آپلود نمی‌کنند؛
سایت فایل را به Cloudflare Worker می‌فرستد و Worker — با کلید محرمانه آروان که فقط روی سرور است —
PDF و `books.json` را در آروان می‌نویسد.

## ۱) ساخت کلید دسترسی آروان
در پنل آروان: **مدیریت دسترسی ← کلیدهای دسترسی ← ساخت کلید**.
`Access Key` و `Secret Key` را فقط نزد خودتان نگه دارید و در GitHub/چت قرار ندهید.

## ۲) استقرار Worker
```bash
cd telegram-bot
npm i -g wrangler   # یا از طریق داشبورد Cloudflare: Workers & Pages ← Create Worker و چسباندن محتوای worker.js
wrangler secret put ARVAN_ACCESS_KEY
wrangler secret put ARVAN_SECRET_KEY
wrangler deploy
```
نشانی خروجی مثل این است: `https://ketabkhane-ma-upload.YOURNAME.workers.dev`

اختیاری برای تلگرام: `TELEGRAM_TOKEN` و `TELEGRAM_SECRET` را هم ثبت کنید (بخش TELEGRAM.md).

## ۳) اتصال سایت
در `config.js` مقدار `uploadEndpoint` را با نشانی Worker + `/upload` پر کنید:
```js
uploadEndpoint: "https://....workers.dev/upload"
```
سپس فایل‌های سایت را در GitHub به‌روزرسانی کنید. از این پس دکمه «انتشار کتاب» فایل را عمومی در آروان منتشر می‌کند.

> امنیت: برای جلوگیری از سوءاستفاده، در آینده Turnstile/کپچا و محدودسازی نرخ درخواست روی Worker اضافه کنید.
