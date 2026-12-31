// book-gift-library/app.js
// FIX: Strictly use cfg.booksUrl (worker proxy). Never fetch from Arvan S3 directly.
const WORKER_URL = "https://ketabkhane-ma-worker.YOUR_SUBDOMAIN.workers.dev";

async function fetchCloudBooks() {
  try {
    // Strictly use booksUrl from config; fallback to worker URL if missing
    const cfg = (typeof CONFIG !== "undefined") ? CONFIG : (typeof config !== "undefined" ? config : {});
    const url = (cfg.booksUrl && cfg.booksUrl.trim()) ? cfg.booksUrl.trim() : WORKER_URL + "/books";
    
    console.log("[fetchCloudBooks] Using URL:", url);
    const response = await fetch(url);
    if (!response.ok) throw new Error("Failed to fetch books: " + response.status + " " + response.statusText);
    const data = await response.json();
    return data.books || (Array.isArray(data) ? data : []);
  } catch (err) {
    console.error("Error fetching cloud books:", err);
    return [];
  }
}

async function uploadBookViaWorker(file, formData) {
  try {
    const cfg = (typeof CONFIG !== "undefined") ? CONFIG : (typeof config !== "undefined" ? config : {});
    const uploadUrl = (cfg.uploadEndpoint && cfg.uploadEndpoint.startsWith("http"))
      ? cfg.uploadEndpoint
      : WORKER_URL + "/upload";
    
    const form = new FormData();
    form.append("file", file);
    form.append("title", formData.title || "");
    form.append("author", formData.author || "");
    form.append("cat", formData.cat || "عمومی");
    form.append("desc", formData.desc || "");
    
    const response = await fetch(uploadUrl, { method: "POST", body: form });
    if (!response.ok) throw new Error("Upload failed: " + response.status);
    return await response.json();
  } catch (err) {
    console.error("Upload error:", err);
    throw err;
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { fetchCloudBooks, uploadBookViaWorker, WORKER_URL };
}
