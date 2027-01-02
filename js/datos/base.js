// Constantes, guardado seguro en el navegador y utilidades pequeñas
"use strict";

const API = "https://api.tcgdex.net/v2/en";
const API_ES = "https://api.tcgdex.net/v2/es";   // las mismas cartas con el nombre en español
const RATE_URL = "https://open.er-api.com/v6/latest/USD";
const KEY = "mis-mazos-v1";
const BROKEN_KEY = KEY + "-danado";   // copia de lo guardado cuando no se pudo leer
const RATE_KEY = "mis-mazos-rates";
const VERSION = document.currentScript?.src.split("?")[1] || "";   // la ?v= de index.html, para que los .json se renueven junto con el código
const SETS_KEY = "mis-mazos-sets-2";
const LANG_KEY = "mis-mazos-lang";
const PRICE_MAX_AGE = 24 * 3600e3;   // precios: se refrescan solos si tienen más de 24 h
const RATE_MAX_AGE = 12 * 3600e3;
const DECK_SIZE = 60;
const CAT_ORDER = ["pokemon", "trainer", "energy"];

// localStorage puede estar lleno o bloqueado: nunca truena, y set avisa con false si no guardó
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { console.warn("store", k, e); return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

/* ---------- utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const fmt = n => n == null || isNaN(n) ? "—" : money.format(n);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const today = () => new Date().toISOString().slice(0, 10);
const slug = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "deck";

async function getJSON(url, ms = 15000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}

async function pool(items, n, fn) {
  let i = 0;
  const work = async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, work));
}
