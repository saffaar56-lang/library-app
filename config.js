// ===== book-gift-library/config.js =====
// تنظیمات فضای ابری — صندوقچه Arvan (Object Storage سازگار با S3)
//
// ⚠️ نکته مهم: باکت آروان هدر CORS نمی‌دهد، بنابراین مرورگر از دامنهٔ دیگر
// (مثل GitHub Pages) نمی‌تواند مستقیم از آروان فایل بخواند. به همین دلیل
// خواندن فهرست و فایل از مسیر پروکسی Worker انجام می‌شود:
//   GET {proxyBase}/books            → books.json با CORS
//   GET {proxyBase}/file?key=books/… → استریم PDF با CORS و Range
// اگر Worker پروکسی فعال نباشد، برنامه خودش به آدرس مستقیم آروان برمی‌گردد.

window.ARVAN_CONFIG = {
  bucket: "ketabkhane-ma",
  endpoint: "https://s3.ir-tbz-sh1.arvanstorage.ir",
  publicBase: "https://s3.ir-tbz-sh1.arvanstorage.ir/ketabkhane-ma",
  // آدرس ریشهٔ Worker (بدون / انتهایی)
  proxyBase: "https://ketabkhane-ma-upload.saffaarzadeh.workers.dev",
  // فهرست کتاب‌ها: اول پروکسی، در صورت خطا مستقیم آروان
  booksUrl: "https://ketabkhane-ma-upload.saffaarzadeh.workers.dev/books",
  booksUrlFallback: "https://s3.ir-tbz-sh1.arvanstorage.ir/ketabkhane-ma/books.json",
  uploadEndpoint: "https://ketabkhane-ma-upload.saffaarzadeh.workers.dev/upload"
};

window.APP_CONFIG = {
  maxBookMB: 20,
  adsEnabled: true,
  adBannerText: "📢 حامی این کتابخانه رایگان باشید — تبلیغات شما اینجا"
};

// backward-compat: keep CONFIG object for any legacy code
const CONFIG = window.ARVAN_CONFIG;

if (typeof module !== "undefined" && module.exports) {
  module.exports = CONFIG;
}
