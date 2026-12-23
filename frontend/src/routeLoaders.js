// Single source of truth for lazy page chunks, so they can be prefetched
// before the user actually navigates.
export const routeLoaders = {
  "/": () => import("./pages/home"),
  "/gioi-thieu": () => import("./pages/about"),
  "/giong-cay": () => import("./pages/varieties"),
  "/benh-cay": () => import("./pages/diseases"),
  "/tin-moi": () => import("./pages/news"),
  "/tai-lieu": () => import("./pages/documents"),
  "/huong-dan": () => import("./pages/guide"),
  "/lien-he": () => import("./pages/contact"),
  "/dieu-khoan-su-dung": () => import("./pages/terms-of-use"),
  "/chinh-sach-bao-mat": () => import("./pages/privacy-policy"),
  "/cai-dat-cookie": () => import("./pages/cookie-settings"),
  "/tra-cuu-gen": () => import("./pages/gene-lookup"),
  "/tro-chuyen-ai": () => import("./pages/chat-ai"),
  "/thiet-ke-moi": () => import("./pages/primer-design"),
  "/blast": () => import("./pages/blast"),
};

export const notFoundLoader = () => import("./pages/not-found");

const started = new Map();

// Memoised so each chunk is requested once, shared by lazy() and prefetch.
export function loadRoute(path) {
  const loader = routeLoaders[path];
  if (!loader) return null;
  if (!started.has(path)) {
    started.set(path, loader().catch((err) => {
      started.delete(path);
      throw err;
    }));
  }
  return started.get(path);
}

export function prefetchRoute(path) {
  try {
    loadRoute(path)?.catch(() => {});
  } catch {
    // prefetch is best effort
  }
}

// Warm every page chunk once the browser is idle after first paint.
export function prefetchAllRoutes() {
  const conn = navigator.connection;
  if (conn?.saveData || /2g/.test(conn?.effectiveType || "")) return;
  const paths = Object.keys(routeLoaders);
  const run = () => paths.forEach((p, i) => setTimeout(() => prefetchRoute(p), i * 150));
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 2000);
}
