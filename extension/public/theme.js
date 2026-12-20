// Runs before the first paint, so that a chosen theme never flashes. The setting itself is in chrome.storage.
document.documentElement.dataset.theme = localStorage.getItem('theme') ?? 'auto';
