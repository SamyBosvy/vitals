// The only place that registers the offline worker. It never registers in previews, dev or iframes.
const SW_URL = "/sw.js";

function isPreviewHost(host: string): boolean {
  const first = host.split(".")[0] ?? "";
  const lovableDomain = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"].some((d) => host.endsWith(d));
  if (lovableDomain && /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(first)) return true;
  if (lovableDomain && /^project--.+-dev$/.test(first)) return true;
  if (host === "lovableproject.com" || host.endsWith(".lovableproject.com")) return true;
  if (host === "lovableproject-dev.com" || host.endsWith(".lovableproject-dev.com")) return true;
  if (host === "beta.lovable.dev" || host.endsWith(".beta.lovable.dev")) return true;
  return host === "localhost" || host === "127.0.0.1";
}

async function unregisterAppWorkers() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    regs
      .filter((r) => [r.active, r.waiting, r.installing].some((w) => w && new URL(w.scriptURL).pathname === SW_URL))
      .map((r) => r.unregister()),
  );
}

export async function registerAppWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const host = window.location.hostname.toLowerCase();
  let framed = false;
  try {
    framed = window.self !== window.top;
  } catch {
    framed = true;
  }
  const off = new URLSearchParams(window.location.search).get("sw") === "off";
  if (!import.meta.env.PROD || framed || isPreviewHost(host) || off) {
    await unregisterAppWorkers().catch(() => {});
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register(SW_URL, { scope: "/" });
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    if (!(await cache.match(window.location.pathname))) await cache.add(window.location.pathname);
  } catch {
    // Offline support is optional; the app works without it.
  }
}
