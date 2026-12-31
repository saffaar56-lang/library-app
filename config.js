// ===== book-gift-library/config.js =====
// تنظیمات فضای ابری — صندوقچه Arvan (Object Storage سازگار با S3)
// فایل‌های عمومی با نشانی publicBase خوانده می‌شوند؛ آپلود امن از طریق Worker انجام می‌شود.
window.ARVAN_CONFIG = {
  bucket: "ketabkhane-ma",
  endpoint: "https://s3.ir-tbz-sh1.arvanstorage.ir",
  publicBase: "https://s3.ir-tbz-sh1.arvanstorage.ir/ketabkhane-ma",
  booksUrl: "https://ketabkhane-ma-worker.YOUR_SUBDOMAIN.workers.dev/books",
  uploadEndpoint: "https://ketabkhane-ma-worker.YOUR_SUBDOMAIN.workers.dev/upload"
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
