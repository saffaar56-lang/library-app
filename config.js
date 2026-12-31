// ===== book-gift-library/config.js =====
// تنظیمات فضای ابری — صندوقچه Arvan (Object Storage سازگار با S3)
// فایل‌های عمومی با نشانی publicBase خوانده می‌شوند؛ آپلود امن فقط از طریق Worker انجام می‌شود
// و کلید محرمانه هرگز در مرورگر قرار نمی‌گیرد.

window.ARVAN_CONFIG = {
  bucket: "ketabkhane-ma",
  endpoint: "https://s3.ir-tbz-sh1.arvanstorage.ir",
  publicBase: "https://s3.ir-tbz-sh1.arvanstorage.ir/ketabkhane-ma",
  // فهرست کتاب‌ها همان books.json است که ربات تلگرام و Worker آپلود می‌نویسند
  booksUrl: "https://s3.ir-tbz-sh1.arvanstorage.ir/ketabkhane-ma/books.json",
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
