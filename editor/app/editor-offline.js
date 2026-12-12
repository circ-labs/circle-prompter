'use strict';

if (!window.__TAURI__ && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./editor-worker.js').catch(() => {
    document.getElementById('library-message').textContent =
      'Офлайн-копия сайта недоступна. Скачайте файл сценария перед выходом.';
  });
}
