/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

// Ativa a nova versão do Service Worker imediatamente e assume as abas abertas
self.skipWaiting();
clientsClaim();

// Precache automático injetado pelo vite-plugin-pwa (injectManifest)
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// SPA Fallback: qualquer navegação offline abre o index.html em cache
const navigationHandler = createHandlerBoundToURL('/index.html');
const navigationRoute = new NavigationRoute(navigationHandler, {
  denylist: [/^\/api\//, /^\/__\//],
});
registerRoute(navigationRoute);

// Cache inteligente para consultas da Tabela FIPE (Parallelum)
registerRoute(
  ({ url }) => url.hostname.includes('parallelum.com.br'),
  new StaleWhileRevalidate({
    cacheName: 'revisa-fipe-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 80,
        maxAgeSeconds: 60 * 60 * 24 * 7, // 7 dias
      }),
    ],
  }),
);

// Cache de fontes Google caso carregadas
registerRoute(
  ({ url }) =>
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'revisa-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 60 * 60 * 24 * 365, // 1 ano
      }),
    ],
  }),
);

interface RevisaPushPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  badge?: string;
  icon?: string;
}

// Listener de Web Push Notifications (disparadas pelo GitHub Actions Cron via VAPID)
self.addEventListener('push', (event: PushEvent) => {
  let data: RevisaPushPayload = {
    title: 'Revisa — Alerta de manutenção',
    body: 'Você tem um lembrete importante sobre o seu veículo.',
    url: '/revisoes',
    tag: 'revisa-reminder',
  };

  if (event.data) {
    try {
      const parsed = event.data.json() as RevisaPushPayload;
      data = { ...data, ...parsed };
    } catch {
      const fallbackText = event.data.text();
      if (fallbackText) {
        data.body = fallbackText;
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title ?? 'Revisa', {
      body: data.body,
      icon: data.icon ?? '/icons/icon-192.png',
      badge: data.badge ?? '/icons/icon-192.png',
      tag: data.tag ?? 'revisa-reminder',
      data: { url: data.url ?? '/revisoes' },
    }),
  );
});

// Ao tocar na notificação, foca aba aberta do Revisa ou abre na rota alvo
self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();

  const targetPath =
    (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            client.navigate(targetUrl);
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
