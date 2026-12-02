// Frontend settings. Change values here instead of editing the other files.
window.METATRONICS_CONFIG = {
  // Where the Nest.js backend is running, including the /api prefix.
  API_BASE_URL: "http://localhost:3000/api",

  // How many products the home page teaser shows, and how they are ordered.
  HOME_TEASER_COUNT: 4,
  HOME_TEASER_QUERY: "sortBy=model&order=asc",

  // When true, items with stock 0 show a disabled "Out of stock" button.
  // Leave this false until the team confirms the starting stock values,
  // otherwise every product could look sold out.
  ENFORCE_STOCK: false,
};
