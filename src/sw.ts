import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare const self: any

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e: any) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e: any) => {
  let data: { title?: string; body?: string; tag?: string } = {}
  try {
    data = e.data ? e.data.json() : {}
  } catch {
    data = { body: e.data?.text() }
  }
  const icon = `${self.registration.scope}pwa-192x192.png`
  e.waitUntil(
    self.registration.showNotification(data.title ?? 'My Expense Tracker', {
      body: data.body,
      icon,
      badge: icon,
      tag: data.tag,
    }),
  )
})

self.addEventListener('notificationclick', (e: any) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list: any[]) => {
      for (const c of list) if ('focus' in c) return c.focus()
      return self.clients.openWindow(self.registration.scope)
    }),
  )
})
