// book-gift-library/config.js
const CONFIG = {
  // Worker proxy URL — books are fetched via this worker, NOT directly from Arvan S3
  booksUrl: "https://ketabkhane-ma-worker.YOUR_SUBDOMAIN.workers.dev/books",
  uploadEndpoint: "https://ketabkhane-ma-worker.YOUR_SUBDOMAIN.workers.dev/upload",
  // publicBase is kept for backward compat but NEVER used for fetching books
  publicBase: "https://cdn.example.com"
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = CONFIG;
}
