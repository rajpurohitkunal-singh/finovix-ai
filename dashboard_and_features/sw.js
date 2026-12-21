const cachePrefix = "finovix-app-";
const appCache = cachePrefix + "v12";
const shell = [
  "/dashboard",
  "/dashboard/manifest.webmanifest",
  "/dashboard/assets/icons/logo.svg",
  "/dashboard/assets/icons/finovix-192.png",
  "/dashboard/assets/icons/finovix-512.png",
  "/dashboard/css/global.css",
  "/dashboard/css/themes.css",
  "/dashboard/css/components.css",
  "/dashboard/css/dashboard.css",
  "/dashboard/css/responsive.css",
  "/dashboard/css/reference-layout.css",
  "/dashboard/js/chart.umd.js",
  "/dashboard/js/utils.js",
  "/dashboard/js/router.js",
  "/dashboard/js/analytics.js",
  "/dashboard/js/charts.js",
  "/dashboard/js/forecast.js",
  "/dashboard/js/storage.js",
  "/dashboard/js/transactions.js",
  "/dashboard/parser/statementParser.js",
  "/dashboard/js/budgets.js",
  "/dashboard/js/savings.js",
  "/dashboard/js/investments.js",
  "/dashboard/js/copilot-language.js",
  "/dashboard/js/ai-engine.js",
  "/dashboard/js/pwa.js",
  "/dashboard/js/app.js",
].map((path) => new URL(path, self.registration.scope).href);
const shellUrls = new Set(shell);
const indexUrl = new URL("/dashboard", self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(appCache).then((cache) =>
    cache.addAll(shell.map((url) => new Request(url, { cache: "reload" }))),
  ));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(cachePrefix) && name !== appCache)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.search = "";
  const isDashboardNavigation = request.mode === "navigate" &&
    (url.pathname === "/dashboard" || url.pathname.startsWith("/dashboard/"));
  const cacheUrl = isDashboardNavigation
    ? indexUrl
    : url.href;
  if (!shellUrls.has(cacheUrl)) return;
  event.respondWith((async () => {
    const cache = await caches.open(appCache);
    return (await cache.match(cacheUrl)) || fetch(request);
  })());
});
