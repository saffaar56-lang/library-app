// ===== تنظیمات فضای ابری رایگان (Firebase) =====
// اگر خالی بماند، اپ در حالت آفلاین/محلی کار می‌کند (کتاب‌ها روی همین دستگاه ذخیره می‌شوند).
// راهنمای ساخت رایگان در README.md
window.FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  appId: ""
};
window.APP_CONFIG = {
  maxBookMB: 20,
  adsEnabled: true, // تبلیغات: بعداً شناسه AdMob/تبلیغات داخلی را اینجا بگذارید
  adBannerText: "📢 حامی این کتابخانه رایگان باشید — تبلیغات شما اینجا"
};
