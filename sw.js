const CACHE_NAME = 'gcm-matao-v22';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './brasao.png'];

/* Se a rede não responder dentro desse tempo, usa a cópia salva no aparelho
   em vez de continuar esperando. Isso evita o app travar pra abrir quando o
   sinal está fraco (comum em campo) — antes, sem prazo nenhum, uma rede
   lenta podia deixar a tela esperando por vários segundos antes de sequer
   tentar o cache. */
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

/* Estratégia: sempre tenta buscar a versão mais nova na internet primeiro,
   mas com prazo — se a rede demorar mais que NETWORK_TIMEOUT_MS, usa a
   cópia salva no aparelho na hora, sem deixar a tela travada esperando.
   Se a rede responder depois (mesmo atrasada), o cache é atualizado por
   trás mesmo assim, silenciosamente, pra próxima abertura já vir mais
   rápido. Isso mantém o app sempre atualizado quando o sinal está bom, e
   rápido mesmo quando o sinal está ruim. */
function fetchWithTimeout(request) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('tempo de rede esgotado'));
      }
    }, NETWORK_TIMEOUT_MS);

    fetch(request).then((response) => {
      clearTimeout(timer);
      const copy = response.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      if (!settled) {
        settled = true;
        resolve(response);
      }
      // Se o prazo já tiver vencido e a resposta do cache já tiver sido
      // usada, a rede ainda assim atualiza o cache acima — só não é usada
      // pra responder esta requisição específica, que já foi respondida.
    }).catch((err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetchWithTimeout(event.request)
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
