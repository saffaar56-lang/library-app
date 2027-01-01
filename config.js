// کتابخانه ما — تنظیمات نسخه GitHub Pages
// نکته امنیتی: هیچ کلید محرمانه‌ای اینجا قرار نمی‌گیرد.
window.LIBRARY_CONFIG = {
  appTitle: "کتابخانه ما",
  // چهار فرمت اصلی نسخه اول
  formats: [".epub", ".pdf", ".mobi", ".txt"],
  maxFileSizeMB: 50,
  // فایل‌های کتاب روی Arvan می‌مانند؛ GitHub فقط صفحه سایت را میزبانی می‌کند.
  storageBase: "https://s3.ir-tbz-sh1.arvanstorage.ir/ketabkhane-ma",
  catalogUrl: "books.json",
  // آپلود عمومی غیرفعال است؛ فقط مدیر کتاب اضافه می‌کند.
  publicUploadEnabled: false,
  adsEnabled: true
};
