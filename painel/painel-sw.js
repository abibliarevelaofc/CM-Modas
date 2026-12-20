const CACHE_NAME = "cm-painel-v2";

const APP_FILES = [
  "/painel/",
  "/painel/index.html",
  "/painel/manifest-painel.json"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      cache.addAll(APP_FILES)
    )
  );

  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    Promise.all([
      caches.keys().then(keys =>
        Promise.all(
          keys
            .filter(key =>
              key.startsWith("cm-painel-") &&
              key !== CACHE_NAME
            )
            .map(key => caches.delete(key))
        )
      ),
      self.clients.claim()
    ])
  );
});

// ========================================
// RECEBER NOTIFICAÇÃO PUSH
// ========================================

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
      dados.body = event.data.text() || dados.body;
    }
  }

  const url = dados.url || "/painel/";

  event.waitUntil(
    self.registration.showNotification(
      dados.title || "CM MODAS",
      {
        body: dados.body || "Nova atividade na sua loja.",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        vibrate: [200, 100, 200],
        tag: "cm-modas-nova-visita",
        renotify: true,
        data: { url }
      }
    )
  );
});

// ========================================
// CLIQUE NA NOTIFICAÇÃO
// ========================================

self.addEventListener("notificationclick", event => {
  event.notification.close();

  const destino =
    event.notification.data?.url || "/painel/";

  event.waitUntil(
    self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(clientes => {
      for (const cliente of clientes) {
        if (
          cliente.url.includes("/painel/") &&
          "focus" in cliente
        ) {
          return cliente.focus();
        }
      }

      return self.clients.openWindow(destino);
    })
  );
});

// ========================================
// CACHE DO PAINEL
// ========================================

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Nunca armazenar dados da API.
  if (url.pathname.startsWith("/api/")) return;

  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (
          response.ok &&
          url.pathname.startsWith("/painel/")
        ) {
          const copia = response.clone();

          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, copia);
          });
        }

        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);

        if (cached) return cached;

        if (event.request.mode === "navigate") {
          return caches.match("/painel/index.html");
        }

        return Response.error();
      })
  );
});
