

const CACHE_NAME = "cm-modas-v2";

const APP_FILES = [
  "/",
  "/index.html",
  "/style.css",
  "/script.js",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png"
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
          .filter(key =>
            key.startsWith("cm-modas-") &&
            key !== CACHE_NAME
          )
          .map(key => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

// CACHE / NAVEGAÇÃO
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  // Não interceptar APIs
  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response.ok) {
          const copia = response.clone();

          caches.open(CACHE_NAME).then(cache =>
            cache.put(event.request, copia)
          );
        }

        return response;
      })
      .catch(async () => {
        const resposta = await caches.match(event.request);

        if (resposta) return resposta;

        if (event.request.mode === "navigate") {
          return caches.match("/");
        }

        return Response.error();
      })
  );
});

// RECEBER NOTIFICAÇÃO PUSH
self.addEventListener("push", event => {
  let dados = {
    title: "CM MODAS",
    body: "Uma pessoa acabou de entrar no seu catálogo!",
    url: "/painel/"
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
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "cm-modas-visita",
      renotify: true,
      data: {
        url: dados.url || "/painel/"
      }
    })
  );
});

// CLICAR NA NOTIFICAÇÃO
self.addEventListener("notificationclick", event => {
  event.notification.close();

  const destino = event.notification.data?.url || "/painel/";

  event.waitUntil(
    self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(async clientes => {
      for (const cliente of clientes) {
        if (cliente.url.includes("/painel/") && "focus" in cliente) {
          await cliente.focus();
          return;
        }
      }

      return self.clients.openWindow(destino);
    })
  );
});
