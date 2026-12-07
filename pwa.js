if (import.meta.env.PROD && window.isSecureContext && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const worker = new URL('./sw.js', document.baseURI);
    navigator.serviceWorker.register(worker).catch((error) => {
      console.warn('Offline setup failed.', error);
    });
  }, { once: true });
}
