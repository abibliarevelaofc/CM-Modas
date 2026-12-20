
const CACHE_NAME = "cm-modas-v1";

const APP_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./script.js",
  "./manifest.json"
];

// INSTALAÇÃO
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      cache.addAll(APP_FILES)
    )
  );

  self.skipWaiting();
});

// ATIVAÇÃO
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

// CACHE / NAVEGAÇÃO
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(event.request)
    )
  );
});

// RECEBER NOTIFICAÇÃO PUSH
self.addEventListener("push", event => {

  let dados = {
    title: "CM MODAS",
    body: "Uma pessoa acabou de entrar no seu catálogo!",
    url: "/ao-vivo.html"
  };

  if (event.data) {
    try {
      dados = {
        ...dados,
        ...event.data.json()
      };
    } catch (erro) {
      dados.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(dados.title, {
      body: dados.body,
      icon: "/manifest-icon-192.png",
      badge: "/manifest-icon-192.png",
      tag: "cm-modas-visita",
      renotify: true,
      data: {
        url: dados.url || "/ao-vivo.html"
      }
    })
  );

});

// CLICAR NA NOTIFICAÇÃO
self.addEventListener("notificationclick", event => {

  event.notification.close();

  const url = event.notification.data?.url || "/ao-vivo.html";

  event.waitUntil(
    self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(clientes => {

      for (const cliente of clientes) {
        if ("focus" in cliente) {
          cliente.navigate(url);
          return cliente.focus();
        }
      }

      return self.clients.openWindow(url);

    })
  );

});
