// Service worker do painel: sem cache, pra nunca servir página velha.
// Precisa existir (e ter um fetch handler) pro Chrome oferecer "Instalar app".
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { });
