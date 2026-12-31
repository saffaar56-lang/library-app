// book-gift-library/app.js
const config = require('./config');

async function fetchCloudBooks() {
  try {
    const url = config.booksUrl || (config.publicBase + "/books.json");
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch books: ' + response.status);
    const data = await response.json();
    return data.books || [];
  } catch (err) {
    console.error('Error fetching cloud books:', err);
    return [];
  }
}

module.exports = { fetchCloudBooks };
