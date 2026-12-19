// Keep the Go runtime and sorting work off the UI thread.
importScripts('wasm_exec.js');

async function loadGo() {
  const go = new Go();
  const response = await fetch('tracefold.wasm');
  if (!response.ok) throw new Error('Failed to download the Go analyzer.');
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), go.importObject);
  go.run(instance);
}

// Deterministic synthetic data, with a slow tail on checkout.
function sample(size) {
  const routes = [
    ['GET', '/catalog', 35], ['GET', '/products/:id', 48],
    ['POST', '/checkout', 145], ['GET', '/orders/:id', 80],
    ['POST', '/cart', 67], ['GET', '/health', 5],
  ];
  let seed = 41;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  return Array.from({ length: size }, () => {
    const [method, route, base] = routes[Math.floor(random() * routes.length)];
    const slow = random() < (route === '/checkout' ? .11 : .024);
    const status = slow && random() < .32 ? 503 : 200;
    const duration_ms = Math.round(base * (.55 + random()) * (slow ? 6 : 1));
    return JSON.stringify({ method, route, status, duration_ms });
  }).join('\n');
}

let engine;
self.onmessage = async ({ data }) => {
  try {
    engine ??= loadGo();
    await engine;
    const text = data.size ? sample(data.size) : data.text;
    const report = JSON.parse(self.tracefoldAnalyze(text));
    self.postMessage(report);
  } catch {
    engine = null;
    self.postMessage({ failed: true });
  }
};
