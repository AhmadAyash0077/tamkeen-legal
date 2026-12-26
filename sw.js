/* إشعارات المساعد القانوني: يعرض إشعار طلبات قسم الجملة ويفتح البرنامج عند الضغط. لا يخزن ولا يعترض أي طلبات شبكة. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  const url = /^\.\/#[\w-]*$/.test(d.url || '') ? d.url : './#requests';
  e.waitUntil(self.registration.showNotification(d.title || 'طلب جديد من قسم الجملة', {
    body: d.body || '', icon: 'icons/icon-192-v3.png', badge: 'icons/icon-192-v3.png', dir: 'rtl', lang: 'ar', tag: 'wh-' + Date.now(), data: { url }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data && e.notification.data.url || './#requests', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if (c.url.startsWith(self.registration.scope)) { c.navigate(target).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
