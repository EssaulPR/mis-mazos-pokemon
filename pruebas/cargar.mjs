// Carga los mismos archivos que index.html, en el mismo orden, dentro de una página de mentiras. Así las pruebas usan el código real, sin instalar nada.
import { readFileSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
export const leer = p => readFileSync(new URL(p, root), "utf8").replace(/\r\n/g, "\n");
export const scripts = () => [...leer("index.html").matchAll(/<script src="([^"?]+)\?v=(\d+)"/g)].map(m => ({ file: m[1], v: m[2] }));
export const KEY = "mis-mazos-v1";

// Un elemento que acepta todo lo que la página le pide y no hace nada
function elemento() {
  const props = { hidden: false, value: "", textContent: "", innerHTML: "", dataset: {}, style: {}, scrollLeft: 0, files: [], childNodes: [], attributes: [], content: { childNodes: [] },
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, querySelectorAll: () => [], contains: () => false, matches: () => false, closest: () => null };
  return new Proxy(props, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === "querySelector") return () => elemento();
      if (k === "parentElement") return o[k] = elemento();
      if (typeof k === "symbol" || k === "then") return undefined;
      return () => {};
    },
    set(o, k, v) { o[k] = v; return true; },
  });
}

// datos: lo que ya hay en localStorage (un Map se puede compartir, como entre dos pestañas). lleno: () => true si ya no cabe nada más
export function abrir({ datos = new Map(), lleno = () => false, bloqueado = false, red = async () => { throw new Error("sin internet"); } } = {}) {
  const els = new Map();
  const document = Object.assign(elemento(), {
    querySelector: s => els.get(s) || els.set(s, elemento()).get(s), querySelectorAll: () => [], activeElement: null, hidden: false, body: elemento(), documentElement: elemento(),
    createElement: elemento, currentScript: { src: "app.js?v=1" }, addEventListener() {},
  });
  const falla = () => { throw new Error("SecurityError"); };
  const localStorage = new Proxy({
    getItem: k => bloqueado ? falla() : datos.has(k) ? datos.get(k) : null,
    setItem(k, v) { if (bloqueado) falla(); if (lleno()) throw new Error("QuotaExceededError"); datos.set(k, String(v)); },
    removeItem: k => datos.delete(k),
  }, { ownKeys: () => [...datos.keys()], getOwnPropertyDescriptor: (o, k) => datos.has(k) ? { enumerable: true, configurable: true } : undefined });
  const ctx = { document, localStorage, console: { ...console, warn() {} }, fetch: red, addEventListener() {}, matchMedia: () => ({ matches: false }), setTimeout: (f, ms) => setTimeout(f, ms).unref(), clearTimeout,
    AbortController, Intl, URL, Blob, navigator: {}, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} } };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const { file } of scripts()) {
    vm.runInContext(leer(file), ctx, { filename: file });
    if (file.endsWith("captura.js")) ctx.Captura = { html: () => "", splash() {}, start() {}, step() {}, progress() {}, end() {}, close() {}, finish: async () => {} };   // sin animaciones
  }
  const usar = code => vm.runInContext(code, ctx);   // para llegar a cualquier función o variable de la página
  return { usar, datos, plano: code => JSON.parse(JSON.stringify(usar(code)) ?? "null") };
}
