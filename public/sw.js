/* Loga ML Ai Service Worker for reliable mobile & desktop notifications */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'LOGA_NOTIFICATION_CLICK',
            threadId: data.threadId || null,
            actionView: data.actionView || null,
            notificationId: data.notificationId || null,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        const targetUrl = data.threadId
          ? `/?thread=${encodeURIComponent(data.threadId)}`
          : '/';
        return self.clients.openWindow(targetUrl);
      }
    }),
  );
});
