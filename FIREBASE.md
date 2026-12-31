# 🔥 قدم بعدی: اتصال Firebase (رایگان) — کتاب‌ها عمومی می‌شوند

سایت شما الان بالا آمده:
**https://saffaar56-lang.github.io/library-app/**

اما فعلاً کتاب‌ها فقط روی همان دستگاه ذخیره می‌شود. با این قدم، هر کتابی که کسی اضافه کند برای **همه** نمایش داده می‌شود و داخل سایت خوانده/دانلود می‌شود.

> هزینه: رایگان (پلن Spark فایربیس: ۵ گیگ فضای فایل + دیتابیس). برای هزاران کتاب در ۲۰ مگابایت، ۵ گیگ ≈ ۲۵۰ کتاب؛ بعداً می‌توانید به Cloudflare R2 (۱۰ گیگ رایگان) مهاجرت کنید — راهنمایش در README هست.

---

## مرحله ۱ — ساخت پروژه در Firebase (۵ دقیقه)
1. بروید **https://console.firebase.google.com** و با حساب گوگل وارد شوید.
2. روی **Create a project** کلیک کنید، نام بگذارید: `ketabkhane-ma`
3. Google Analytics را خاموش کنید (لازم نیست) ← **Create project**

## مرحله ۲ — فعال‌کردن Storage (ذخیره فایل PDF)
1. از منوی چپ: **Build → Storage**
2. **Get started** ← حالت **Start in test mode** ← **Next → Done**

## مرحله ۳ — فعال‌کردن Firestore (فهرست کتاب‌ها)
1. از منوی چپ: **Build → Firestore Database**
2. **Create database** ← مکان را همان پیش‌فرض بگذارید ← **Start in test mode**

## مرحله ۴ — قوانین امنیتی (الان که تست است باز می‌گذاریم؛ بعداً قفل می‌کنیم)

- در **Storage → Rules** این را بگذارید و Publish کنید:
```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /books/{file} {
      allow read: if true;
      allow write: if request.resource.size < 20 * 1024 * 1024
                   && request.resource.contentType == 'application/pdf';
    }
  }
}
```
- در **Firestore → Rules** این را بگذارید و Publish کنید:
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /books/{id} {
      allow read: if true;
      allow write: if true;
    }
  }
}
```
> ⚠️ چون سایت عمومی است و ورود کاربر نداریم، این قوانین یعنی **هر کسی می‌تواند کتاب اضافه کند**. این دقیقاً مدل «هدیه دادن کتاب» است؛ ولی بعداً اگر سوءاستفاده شد، می‌توانیم ورود با گوگل اضافه کنیم (در مرحله‌های بعد).

## مرحله ۵ — برداشتن اطلاعات اتصال
1. در صفحه اصلی پروژه ⚙️ کنار Project Overview ← **Project settings**
2. پایین صفحه، بخش **Your apps** ← روی آیکون وب `</>` کلیک کنید
3. نام اپ: `ketabkhane-ma-web` ← **Register app**
4. یک آبجکت شبیه این می‌بینید:
```js
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "ketabkhane-ma.firebaseapp.com",
  projectId: "ketabkhane-ma",
  storageBucket: "ketabkhane-ma.firebasestorage.app",
  appId: "1:123456789:web:abc..."
};
```
5. همین مقادیر را در فایل `config.js` (در ریپوی گیت‌هاب) جایگزین کنید و Commit کنید.

## مرحله ۶ — آپلود نسخه جدید سایت (شامل دکمه «اوکی»)
فایل‌های `index.html`، `style.css`، `app.js` (و بعداً `config.js` پرشده) را در گیت‌هاب آپلود/ویرایش کنید:
- در GitHub: ریپو ← روی فایل کلیک ← مداد ✏️ ← متن جدید را بچسبانید ← **Commit changes**
- یا از زیپ `book-gift-library.zip` همه فایل‌ها را روی ریپو آپلود کنید (Add file → Upload files)

بعد از ۱ دقیقه سایت رفرش می‌شود (با Ctrl+F5 کش مرورگر را پاک کنید).

## مرحله ۷ — تست ✅
1. در سایت روی «🎁 کتاب هدیه بده» یک PDF کتاب بگذارید و «انتشار کتاب» را بزنید.
2. صفحه را رفرش کنید — کتاب باید بماند.
3. با یک مرورگر/گوشی دیگر سایت را باز کنید — کتاب آنجا هم دیده می‌شود. یعنی ابری شد!

---

## قدم بعد از Firebase: اتصال تلگرام 🤖
وقتی Firebase وصل شد، ربات تلگرام (`telegram-bot/TELEGRAM.md`) را فعال می‌کنیم:
هر PDF که در کانال بفرستید خودکار وارد سایت می‌شود.

## قدم‌های بعدی (به ترتیب اولویت — هر وقت آماده بود انجام می‌دهیم)
1. **تبلیغات واقعی**: گرفتن حساب از شبکه تبلیغات (مثل یکتانت/مدیااد) و گذاشتن کدش در `config.js` تا درآمد داشته باشید.
2. **جلد خودکار کتاب**: نمایش صفحه اول PDF به‌عنوان جلد در لیست.
3. **ادامه مطالعه**: به یاد سپردن صفحه‌ای که کاربر تا کجا خوانده.
4. **اپ اندروید (APK)**: با PWABuilder از همین سایت خروجی APK/AAB برای کافه‌بازار و مایکت.
5. **صفحه قوانین/کپی‌رایت**: صفحه «حذف کتاب» برای صاحبان آثار.
