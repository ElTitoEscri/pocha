/* Service worker: guarda una copia de la app en el móvil
   para que abra aunque no haya internet.
   Si cambias el código, sube el número de versión (v2, v3...)
   para que el móvil descargue la versión nueva. */

const CACHE = 'pocha-v10';
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './nube.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

// Al instalar: guarda todos los archivos
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

// Al activar: borra cachés de versiones viejas
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(claves =>
      Promise.all(claves.filter(k => k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

// Cada petición: primero internet (para tener lo último), si falla, la copia.
// SOLO para nuestros archivos y las librerías de Firebase (gstatic).
// Las conexiones con la base de datos (firestore.googleapis.com, etc.)
// se dejan pasar sin tocar: son conexiones abiertas que no se pueden cachear.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const esNuestro = url.origin === self.location.origin;
  const esLibreria = url.hostname === 'www.gstatic.com';
  if (e.request.method !== 'GET' || !(esNuestro || esLibreria)) return;

  e.respondWith(
    fetch(e.request)
      .then(resp => {
        if (resp.ok) {
          const copia = resp.clone();
          caches.open(CACHE).then(c => c.put(e.request, copia));
        }
        return resp;
      })
      .catch(() => caches.match(e.request))
  );
});
