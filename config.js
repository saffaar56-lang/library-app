// ===== تنظیمات فضای ابری آروان (Object Storage — سازگار با S3) =====
// صندوقچه: ketabkhane-ma — منطقه ایران-شمال غرب (ir-tbz-sh1)
// فایل‌های عمومی با نشانی publicBase خوانده می‌شوند؛ آپلود امن فقط سمت سرور
// (ربات تلگرام / Storage Client) انجام می‌شود، کلید محرمانه هرگز در مرورگر قرار نمی‌گیرد.
window.ARVAN_CONFIG = {
  bucket: "ketabkhane-ma",
  endpoint: "https://s3.ir-tbz-sh1.arvanstorage.ir",
  publicBase: "https://s3.ir-tbz-sh1.arvanstorage.ir/ketabkhane-ma",
  uploadEndpoint: "https://ketabkhane-ma-upload.saffaarzadeh.workers.dev/upload"
};
window.APP_CONFIG = {
  maxBookMB: 20,
  adsEnabled: true,
  adBannerText: "📢 حامی این کتابخانه رایگان باشید — تبلیغات شما اینجا"
};
