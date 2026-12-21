
const CACHE_NAME = "cm-painel-v4";

const APP_FILES = [
  "/painel/",
  "/painel/index.html",
  "/painel/manifest-painel.json",
  "/painel/icons/painel-192.png",
  "/painel/icons/painel-512.png"
];

// ========================================
// INSTALAÇÃO
// ========================================

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      cache.addAll(APP_FILES)
    )
  );

  self.skipWaiting();
});

// ========================================
// ATIVAÇÃO
// ========================================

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
    title: "CM MODAS | Painel Ao Vivo",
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

  event.waitUntil(
    self.registration.showNotification(
      dados.title || "CM MODAS | Painel Ao Vivo",
      {
        body: dados.body || "Nova atividade na sua loja.",
        icon: "/painel/icons/painel-192.png",
        badge: "/painel/icons/painel-192.png",
        vibrate: [200, 100, 200],
        tag: "cm-modas-nova-visita",
        renotify: true,
        data: {
          url: dados.url || "/painel/"
        }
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
    }).then(async clientes => {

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
// CACHE EXCLUSIVO DO PAINEL
// ========================================

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  // Não armazenar API ou dados dinâmicos.
  if (url.pathname.startsWith("/api/")) return;

  // Não interceptar arquivos externos à área do Painel.
  if (!url.pathname.startsWith("/painel/")) return;

  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response.ok) {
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
