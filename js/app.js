/* Mis Mazos Pokémon / My Pokémon Decks
 * Datos de cartas, fotos y precios: TCGdex (https://tcgdex.dev), que toma los precios de TCGplayer (USD) y Cardmarket (EUR).
 * Tipo de cambio: open.er-api.com. Todo se guarda en el navegador (localStorage) y opcionalmente en un archivo .json.
 * Los textos están en js/i18n.js (español e inglés).
 */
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

/* ---------- idioma ---------- */
const LANGS = window.I18N;
let lang = store.get(LANG_KEY) || "es";   // español por defecto; cada quien lo cambia con ES / EN
if (!LANGS[lang]) lang = "es";
function t(key, vars) {
  let s = LANGS[lang][key] ?? LANGS.es[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (m, k, one, many) => (+vars[k] === 1 ? one : many))   // {n|carta|cartas}
    .replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  return s;
}
const cat = c => t("cat." + c);
const variantName = v => LANGS[lang]["v." + v] ? t("v." + v) : v;
const locale = () => (lang === "es" ? "es-MX" : "en-US");

function applyStatic() {
  document.documentElement.lang = lang;
  document.title = t("title");
  document.querySelector('meta[name="description"]').content = t("metaDesc");
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-html]").forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll("[data-i18n-title]").forEach(el => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
  document.querySelectorAll("[data-lang]").forEach(b => b.classList.toggle("on", b.dataset.lang === lang));
}
function setLang(l) {
  if (!LANGS[l] || l === lang) return;
  lang = l;
  store.set(LANG_KEY, l);
  translateExamples(); save();
  applyStatic(); showRate(); showSaveState(); showAlerts(); render();
}

/* ---------- utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const fmt = n => n == null || isNaN(n) ? "—" : money.format(n);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const today = () => new Date().toISOString().slice(0, 10);
const slug = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "deck";

let toastT;
function toast(msg, ms = 2600) {
  const el = $("#toast");
  el.textContent = msg;
  // como popover queda encima de cualquier ventana abierta; se vuelve a abrir para subir otra vez al frente
  if (el.showPopover) { if (el.matches(":popover-open")) el.hidePopover(); el.showPopover(); }
  el.classList.add("show");
  clearTimeout(toastT);
  if (ms) toastT = setTimeout(() => { el.classList.remove("show"); if (el.hidePopover) toastT = setTimeout(() => el.hidePopover(), 250); }, ms);
}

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

/* ---------- estado ---------- */
let db = { app: "mis-mazos-pokemon", version: 1, decks: [] };
let ui = { current: null, view: "deck", filter: "all", open: new Set() };

// Deja cada dato con el tipo que la página espera. Se usa con lo guardado, lo importado y lo que viene de un archivo:
// un id que no es texto o un precio raro no deben trabar la página. Lo que ya está bien queda igual
const text = v => v == null || typeof v === "object" ? "" : String(v);
const numOr = (v, d) => (v === "" || v == null || typeof v === "object" || !Number.isFinite(+v) ? d : +v);
function cleanPrice(p) {
  if (!p || typeof p !== "object") return undefined;
  const usd = numOr(p.usd, null), eur = numOr(p.eur, null), out = {};
  if (usd == null && eur == null) return { none: true, fetched: numOr(p.fetched, 0) };
  if (usd != null) out.usd = usd; else out.eur = eur;
  for (const k of ["src", "variant", "date"]) if (typeof p[k] === "string") out[k] = p[k];
  if (Array.isArray(p.variants)) out.variants = p.variants.filter(v => typeof v === "string");
  out.fetched = numOr(p.fetched, 0);
  return out;
}
function cleanCard(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) return null;
  c.uid = /^\w+$/.test(text(c.uid)) ? String(c.uid) : uid();
  c.id = typeof c.id === "string" && c.id ? c.id : null;   // sin id se trata como una carta a mano
  for (const k of ["name", "set", "number", "note"]) c[k] = text(c[k]);
  c.setTotal = numOr(c.setTotal, null);
  if (!CAT_ORDER.includes(c.category)) c.category = "pokemon";
  c.basicEnergy = !!c.basicEnergy;
  c.qty = clamp(Math.round(numOr(c.qty, 1)), 1, 60);
  c.have = clamp(Math.round(numOr(c.have, 0)), 0, 60);
  c.image = typeof c.image === "string" && c.image ? c.image : null;
  const price = cleanPrice(c.price); if (price) c.price = price; else delete c.price;
  const mp = numOr(c.manualPrice, null); if (mp == null || mp < 0) delete c.manualPrice; else c.manualPrice = mp;
  return c;
}
function cleanDeck(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  d.name = text(d.name).trim() || t("importedName");
  d.id = text(d.id) || slug(d.name) + "-" + uid().slice(0, 4);
  d.notes = text(d.notes);
  const seen = new Set();
  d.cards = (Array.isArray(d.cards) ? d.cards : []).map(cleanCard).filter(Boolean);
  for (const c of d.cards) { if (seen.has(c.uid)) c.uid = uid(); seen.add(c.uid); }
  return d;
}
// Lee el texto guardado; null si no son mazos
function parseDb(raw) {
  try {
    const d = JSON.parse(raw);
    if (!d || !Array.isArray(d.decks)) return null;
    const seen = new Set();
    d.decks = d.decks.map(cleanDeck).filter(Boolean);
    for (const x of d.decks) { if (seen.has(x.id)) x.id += "-" + uid().slice(0, 4); seen.add(x.id); }
    return d;
  } catch (e) { console.warn(e); return null; }
}

// Lo último que esta pestaña leyó o guardó: raw = el texto tal cual; base = los mazos en ese momento. Sirve para notar los cambios de otra pestaña
let synced = { raw: null, base: null };
function load() {
  const raw = store.get(KEY);
  const d = raw ? parseDb(raw) : null;
  synced = { raw, base: d && JSON.stringify(d) };
  if (d) { db = d; ui.current = d.decks.some(x => x.id === d.current) ? d.current : d.decks[0]?.id || null; return; }
  if (raw) {   // hay algo guardado que no se entiende: se aparta una copia antes de escribir encima
    const old = store.get(BROKEN_KEY);
    if (old !== raw && !store.set(old ? `${BROKEN_KEY}-${Date.now()}` : BROKEN_KEY, raw)) { unsaved = raw; return; }
  }
  loadExample(); // primera vez: carga el mazo de ejemplo
}

/* Dos pestañas abiertas: cada una tiene su copia de los mazos. Antes de guardar se juntan los cambios de las dos, comparando con lo último
 * que tenían en común (base). Se conservan los mismos objetos, para que una ventana abierta siga apuntando a su carta. */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LISTS = { decks: "id", cards: "uid" };
function mergeChanges(base, mine, theirs) {
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    if (LISTS[k]) mine[k] = mergeList(base?.[k] || [], mine[k] || [], theirs[k] || [], LISTS[k]);
    else if (same(mine[k], base?.[k])) { if (k in theirs) mine[k] = theirs[k]; else delete mine[k]; }   // aquí no cambió: vale lo de la otra
  }
  return mine;
}
function mergeList(base, mine, theirs, key) {
  const by = l => new Map(l.map(x => [x[key], x])), B = by(base), M = by(mine), T = by(theirs);
  return [
    ...theirs.filter(x => M.has(x[key]) || !B.has(x[key])).map(x => M.has(x[key]) ? mergeChanges(B.get(x[key]), M.get(x[key]), x) : x),
    ...mine.filter(x => !T.has(x[key]) && !B.has(x[key])),   // lo que se borró en cualquiera de las dos, se queda borrado
  ];
}
// Trae lo que otra pestaña haya guardado. Devuelve true si hubo cambios
function pull() {
  const raw = store.get(KEY);
  if (raw == null || raw === synced.raw) return false;
  const theirs = parseDb(raw);
  if (!theirs) return false;
  const base = JSON.stringify(theirs);
  mergeChanges(JSON.parse(synced.base || "null"), db, theirs);
  synced = { raw, base };
  if (ui.current && !db.decks.some(d => d.id === ui.current)) {   // borraron el mazo que se estaba viendo
    search.swap = null;
    document.querySelectorAll("dialog[open]").forEach(x => x.close());
    ui.current = null;
  }
  ui.current ||= db.decks[0]?.id || null;
  return true;
}
function syncTabs() { if (pull()) { renderAuto(); showSaveState(); } }

// El mazo de ejemplo no cuenta como propio, mientras conserve su nombre
const isExample = d => /^desfile-de-pikachu(-|$)/.test(d.id) && Object.values(LANGS).some(l => l.exName === d.name);
function translateExamples() {
  for (const d of db.decks.filter(isExample)) {
    d.name = t("exName");
    if (Object.values(LANGS).some(l => l.exNotes === d.notes)) d.notes = t("exNotes");
  }
}
function loadExample() {
  if (!window.EJEMPLO) return;
  const ex = JSON.parse(JSON.stringify(window.EJEMPLO));
  for (const d of ex.decks) {
    if (db.decks.some(x => x.id === d.id)) d.id += "-" + uid().slice(0, 4);
    db.decks.push(d);
    ui.current = d.id;
  }
  ui.view = "deck";
  translateExamples();
  save();
}

let fileTimer, unsaved = null;   // unsaved: lo que no se pudo guardar; mientras tanto se muestra un aviso
function save() {
  if (pull()) renderAuto();
  db.current = ui.current;
  const raw = JSON.stringify(db);
  if (store.set(KEY, raw)) { synced = { raw, base: raw }; unsaved = null; } else unsaved = raw;
  showAlerts();
  clearTimeout(fileTimer);
  fileTimer = setTimeout(writeLinkedFile, 700);
  showSaveState();
}

const deck = () => db.decks.find(d => d.id === ui.current) || null;
const touch = d => { d.updatedAt = new Date().toISOString(); };

/* ---------- tipo de cambio ---------- */
let rates = null;
try { rates = JSON.parse(store.get(RATE_KEY) || "null"); } catch {}

async function loadRates(force) {
  if (!force && rates && Date.now() - rates.fetched < RATE_MAX_AGE) return showRate();
  try {
    const d = await getJSON(RATE_URL);
    if (d.result === "success" && d.rates?.MXN) {
      rates = { MXN: d.rates.MXN, EUR: d.rates.EUR, date: d.time_last_update_utc, fetched: Date.now() };
      store.set(RATE_KEY, JSON.stringify(rates));
    }
  } catch (e) { console.warn("rates", e); }
  showRate();
}
function showRate() {
  $("#rateInfo").textContent = rates ? t("rate", { r: fmt(rates.MXN) }) : t("rateNone");
}

/* ---------- precios ---------- */
const VARIANT_ORDER = ["holofoil", "normal", "reverse-holofoil", "1st-edition-holofoil", "1st-edition-normal"];

function priceFromDetail(d, variant) {
  const tp = d?.pricing?.tcgplayer;
  if (tp) {
    const vs = Object.keys(tp).filter(k => tp[k] && typeof tp[k] === "object");
    const v = (variant && tp[variant]) ? variant : (VARIANT_ORDER.find(k => tp[k]) || vs[0]);
    if (v) {
      const o = tp[v];
      const usd = o.marketPrice ?? o.midPrice ?? o.lowPrice;
      if (usd != null) return { usd, src: "TCGplayer", variant: v, variants: vs, date: tp.updated || new Date().toISOString(), fetched: Date.now() };
    }
  }
  const c = d?.pricing?.cardmarket;
  const eur = c && (c.trend || c.avg || c.low);
  if (eur) return { eur, src: "Cardmarket", date: c.updated || new Date().toISOString(), fetched: Date.now() };
  return { none: true, fetched: Date.now() };
}

function unitPrice(c) {
  if (c.manualPrice != null && c.manualPrice !== "") return +c.manualPrice;
  const p = c.price;
  if (!p || !rates) return null;
  if (p.usd != null) return p.usd * rates.MXN;
  if (p.eur != null && rates.EUR) return p.eur * rates.MXN / rates.EUR;
  return null;
}

const detailCache = new Map();
async function cardDetail(id) {
  if (detailCache.has(id)) return detailCache.get(id);
  const pr = getJSON(`${API}/cards/${encodeURIComponent(id)}`).catch(e => { detailCache.delete(id); throw e; });
  detailCache.set(id, pr);
  return pr;
}

let refreshing = false;
async function refreshPrices(force) {
  if (refreshing) return;
  const all = db.decks.flatMap(d => d.cards).filter(c => c.id);
  const stale = all.filter(c => force || !c.price || Date.now() - (c.price.fetched || 0) > PRICE_MAX_AGE);
  const ids = [...new Set(stale.map(c => c.id))];
  if (!ids.length) { if (force) { Captura.close(); $("#btnPrices").disabled = false; toast(t("pricesUpToDate")); } return; }
  refreshing = true;
  $("#btnPrices").disabled = true;
  if (force) detailCache.clear();
  Captura.start(force, t("updatingPrices", { d: 0, n: ids.length }), t("catchHide"));
  Captura.step(0, t("updatingPrices", { d: 0, n: ids.length }));
  let done = 0, fail = 0;
  await pool(ids, 5, async id => {
    try {
      const d = await cardDetail(id);
      for (const c of all.filter(c => c.id === id)) c.price = priceFromDetail(d, c.price?.variant || c.variant);
    } catch { fail++; }
    done++;
    Captura.step(done / ids.length, t("updatingPrices", { d: done, n: ids.length }));
  });
  refreshing = false;
  $("#btnPrices").disabled = false;
  save();
  renderAuto();
  const ok = fail < ids.length;
  Captura.end(ok, t(ok ? "caught" : "fled"));
  toast(!ok ? t("pricesAllFail") : fail ? t("pricesFail", { f: fail }) : t("pricesDone", { n: ids.length }));
}

/* ---------- sets (nombres y totales) ---------- */
let sets = null;
async function loadSets() {
  try {
    const c = JSON.parse(store.get(SETS_KEY) || "null");
    if (c && Date.now() - c.fetched < 7 * 86400e3) { sets = c; return; }
  } catch {}
  try {
    const [list, pocket, es] = await Promise.all([getJSON(`${API}/sets`), getJSON(`${API}/series/tcgp`).catch(() => ({ sets: [] })), getJSON(`${API_ES}/sets`).catch(() => [])]);
    const inEs = Object.fromEntries(es.map(s => [s.id, s.name]));
    const skip = new Set(pocket.sets.map(s => s.id));
    const map = {};
    list.forEach((s, i) => { map[s.id] = { name: s.name, total: s.cardCount?.official, count: s.cardCount?.total, order: i, pocket: skip.has(s.id), es: inEs[s.id] !== s.name ? inEs[s.id] : undefined, symbol: s.symbol }; });
    sets = { fetched: Date.now(), map };
    store.set(SETS_KEY, JSON.stringify(sets));
  } catch (e) { console.warn("sets", e); sets = { fetched: 0, map: {} }; }
}
const setIdOf = id => id.slice(0, id.lastIndexOf("-"));
const setInfo = id => sets?.map[setIdOf(id)] || {};
// En español se agrega el nombre con el que se vende: "Delta Reign (Dominio Delta)"
const setLabel = s => lang === "es" && s?.es ? `${s.name} (${s.es})` : s?.name || "";
// Siglas impresas abajo en la carta; solo las traen las de Escarlata y Púrpura en adelante
const setCode = id => /^(sv|me|30th)/.test(id) && Object.keys(window.SIGLAS).find(k => window.SIGLAS[k].split(" ").includes(id)) || "";
// De qué expansión es una carta: nombre y siglas (o el símbolo, en las que no traen siglas). short = sin la palabra "Expansión"
function setTag(cardId, own = "", short = false) {
  const id = cardId ? setIdOf(cardId) : "", s = id && sets?.map[id];
  const official = s && (!own || own === s.name), name = official ? s.name : own || id, code = official && setCode(id);
  if (!name) return "";
  return `<span class="set-tag">${official && s.symbol && !code ? `<img src="${esc(s.symbol)}.webp" alt="" loading="lazy" onerror="this.remove()">` : ""}${short ? "" : `<i>${t("fSet")}:</i> `}<b>${esc(name)}</b>${code ? ` <abbr title="${esc(t("codeTitle"))}">${esc(code)}</abbr>` : ""}${official && lang === "es" && s.es ? `<small>${esc(s.es)}</small>` : ""}</span>`;
}
const isPocket = id => setInfo(id).pocket || /^(A\d|P-A|B\d)/.test(setIdOf(id));

function cardFromDetail(d) {
  const category = { Pokemon: "pokemon", Trainer: "trainer", Energy: "energy" }[d.category] || "pokemon";
  return {
    uid: uid(), id: d.id, name: d.name, set: d.set?.name || "", number: d.localId,
    setTotal: d.set?.cardCount?.official ?? null, category,
    basicEnergy: category === "energy" && (!d.energyType || d.energyType === "Normal"),
    qty: 1, have: 0, image: d.image || null, note: "", price: priceFromDetail(d),
  };
}

/* ---------- render: lista de mazos ---------- */
function deckStats(d) {
  let need = 0, have = 0, miss$ = 0, all$ = 0, have$ = 0, noPrice = 0;
  for (const c of d.cards) {
    const h = Math.min(c.have, c.qty), p = unitPrice(c);
    need += c.qty; have += h;
    if (p == null) { noPrice += c.qty - h; continue; }
    all$ += p * c.qty; have$ += p * h; miss$ += p * (c.qty - h);
  }
  return { need, have, miss: need - have, miss$, all$, have$, noPrice, pct: Math.round(have / Math.max(need, DECK_SIZE) * 100) };
}

function renderSide() {
  $("#deckList").innerHTML = db.decks.map(d => {
    const s = deckStats(d);
    return `<li class="deck-item ${d.id === ui.current && ui.view === "deck" ? "active" : ""}" data-deck="${esc(d.id)}">
      <b>${esc(d.name)}</b>
      <div class="bar"><i style="width:${s.pct}%"></i></div>
      <small>${s.need < DECK_SIZE ? t("sideShort", { h: s.have, n: s.need }) : t("sideStats", { h: s.have, n: s.need, m: fmt(s.miss$) })}</small>
    </li>`;
  }).join("") || `<li class="side-empty">${t("sideEmpty")}</li>`;
  $("#btnShopping").classList.toggle("on", ui.view === "shop");
}

/* ---------- render: mazo ---------- */
function warnings(d) {
  const w = [], s = deckStats(d);
  if (s.need < DECK_SIZE) w.push(t("warnShort", { n: DECK_SIZE - s.need }));
  if (s.need > DECK_SIZE) w.push(t("warnOver", { n: s.need - DECK_SIZE }));
  const byName = {};
  d.cards.forEach(c => { if (!c.basicEnergy) byName[c.name] = (byName[c.name] || 0) + c.qty; });
  Object.entries(byName).filter(([, n]) => n > 4).forEach(([name, n]) => w.push(t("warnMax", { n, name })));
  if (!d.cards.some(c => c.category === "pokemon")) w.push(t("warnBasic"));
  return w;
}

function numLabel(c) {
  if (!c.number) return "";
  return c.setTotal && /^\d+$/.test(c.number) ? `${c.number}/${String(c.setTotal).padStart(3, "0")}` : c.number;
}

function cardRow(c) {
  const h = Math.min(c.have, c.qty), done = h >= c.qty, p = unitPrice(c);
  const img = c.image ? `<img loading="lazy" src="${esc(c.image)}/low.webp" alt="${esc(c.name)}">` : t("noPhoto");
  const priceTxt = p == null
    ? `<span class="price none">${c.id ? t("noPriceYet") : t("noPriceManual")}</span>`
    : `<span class="price">${fmt(p)}${c.qty > 1 ? ` × ${c.qty} = ${fmt(p * c.qty)}` : ""}${c.manualPrice != null && c.manualPrice !== "" ? " · " + t("manual") : ""}</span>`;
  return `<li class="card ${c.category} ${done ? "done" : ""}" data-uid="${c.uid}">
    <button class="thumb" data-act="zoom" title="${esc(t("zoomTitle"))}">${img}</button>
    <div class="info">
      <b>${esc(cardLabel(c.name))}</b>
      <span class="num">${numLabel(c) ? `<em>${esc(numLabel(c))}</em>` : ""}${c.price?.variant ? esc(variantName(c.price.variant)) : ""}</span>
      ${setTag(c.id, c.set)}
      ${c.note ? `<span class="note" title="${esc(c.note)}">${esc(c.note)}</span>` : ""}
      ${priceTxt}
    </div>
    <div class="side-btns">
      <div class="count">
        <button data-act="minus" aria-label="${esc(t("haveLess"))}">−</button>
        <b>${t("ofN", { h, n: c.qty })}</b>
        <button data-act="plus" aria-label="${esc(t("haveMore"))}">+</button>
      </div>
      ${done ? `<span class="tag ok">${t("complete")}</span>` : `<span class="tag">${t("missingN", { n: c.qty - h })}</span>`}
      <div class="row-btns">
        <button class="link" data-act="edit">${t("edit")}</button>
        <button class="link danger" data-act="del">${t("del")}</button>
      </div>
    </div>
  </li>`;
}

function renderWelcome() {
  return `<section class="welcome">
    <div class="welcome-art" aria-hidden="true">
      <span class="ball"></span>
      <span class="fan f1"></span><span class="fan f2"></span><span class="fan f3"></span>
    </div>
    <p class="kicker">${t("emptyKicker")}</p>
    <h2>${t("emptyTitle")}</h2>
    <p class="lead">${t("emptyText")}</p>
    <div class="welcome-actions">
      <button class="w-card primary" data-welcome="new"><span class="w-ico">＋</span><b>${t("emptyNew")}</b><small>${t("emptyNewText")}</small></button>
      <button class="w-card" data-welcome="import"><span class="w-ico">⤓</span><b>${t("emptyImport")}</b><small>${t("emptyImportText")}</small></button>
      <button class="w-card" data-welcome="example"><span class="w-ico">⚡</span><b>${t("emptyExample")}</b><small>${t("emptyExampleText")}</small></button>
    </div>
  </section>`;
}

// Lo mismo que se ve con los botones Todas / Me faltan / Ya tengo (también lo usa Exportar)
const filterCards = (d, f) => d.cards.filter(c => f === "all" || (f === "miss" ? c.have < c.qty : c.have >= c.qty));

function renderDeck() {
  const d = deck(), main = $("#main");
  if (!d) { main.innerHTML = renderWelcome(); return; }
  const s = deckStats(d), w = warnings(d), short = s.need < DECK_SIZE;   // mazo a medias
  const f = ui.filter;
  const shown = filterCards(d, f);
  const groups = CAT_ORDER.map(k => {
    const cs = shown.filter(c => c.category === k);
    const total = d.cards.filter(c => c.category === k).reduce((a, c) => a + c.qty, 0);
    if (!cs.length) return "";
    return `<section class="group"><h3>${cat(k)} <small>${t("cardsN", { n: total })}</small></h3><ul class="cards">${cs.map(cardRow).join("")}</ul></section>`;
  }).join("");

  const emptyDeck = `<div class="empty-deck"><span class="w-ico big">🃏</span><h3>${t("deckEmptyTitle")}</h3><p>${t("deckEmptyText")}</p><button class="btn primary" data-add>${t("addCard")}</button></div>`;

  main.innerHTML = `
  ${isExample(d) ? `<p class="example-note"><span>${t("exampleNote")}</span><button class="btn sm" data-deck-act="del">${t("exampleDel")}</button></p>` : ""}
  <section class="deck-head">
    <div class="title-row">
      <input class="deck-name" id="deckName" value="${esc(d.name)}" aria-label="${esc(t("deckNameAria"))}">
      <button class="btn sm" data-deck-act="dup">${t("dup")}</button>
      <button class="btn sm" data-deck-act="export">${t("exportDeck")}</button>
      <button class="btn sm" data-deck-act="copy">${t("copyDeck")}</button>
      <button class="btn sm danger" data-deck-act="del">${t("delDeck")}</button>
    </div>
    <textarea class="notes" id="deckNotes" rows="2" placeholder="${esc(t("notesPh"))}">${esc(d.notes || "")}</textarea>
    <div class="stats">
      <div class="stat"><span>${t("statDeck")}</span><b>${t("ofN", { h: s.need, n: DECK_SIZE })}</b> <small>${t("cardsWord")}</small></div>
      <div class="stat"><span>${t("statHave")}</span><b>${t("ofN", { h: s.have, n: s.need })}</b></div>
      <div class="stat"><span>${t(short ? "statMissingShort" : "statMissing")}</span><b>${t("cardsN", { n: s.miss })}</b></div>
      <div class="stat money"><span>${t("statMissCost")}</span><b>${fmt(s.miss$)}</b></div>
      <div class="stat money"><span>${t(short ? "statValueShort" : "statValue")}</span><b>${fmt(s.all$)}</b></div>
    </div>
    ${s.noPrice ? `<p class="hint" style="margin:0">${t("noPriceNote", { n: s.noPrice })}</p>` : ""}
    ${w.length && d.cards.length ? `<ul class="warns">${w.map((x, i) => `<li>⚠ ${esc(x)}${!i && s.need < DECK_SIZE ? ` <button class="link" data-add>${t("addCard")}</button>` : ""}</li>`).join("")}</ul>` : ""}
  </section>
  <div class="toolbar">
    <button class="btn primary" data-add>${t("addCard")}</button>
    <span class="grow"></span>
    <button class="btn sm ${f === "all" ? "on" : ""}" data-filter="all">${t("fAll")}</button>
    <button class="btn sm ${f === "miss" ? "on" : ""}" data-filter="miss">${t("fMiss")}</button>
    <button class="btn sm ${f === "have" ? "on" : ""}" data-filter="have">${t("fOwned")}</button>
  </div>
  ${groups || (d.cards.length ? `<div class="empty">${t("noFilter")}</div>` : emptyDeck)}`;
}

/* ---------- render: lista de compras ---------- */
const shopDecks = () => { const own = db.decks.filter(d => !isExample(d)); return own.length ? own : db.decks; };   // el ejemplo solo cuenta si no hay otro
const missOf = c => c.qty - Math.min(c.have, c.qty);
const byCat = (a, b) => CAT_ORDER.indexOf(a.c.category) - CAT_ORDER.indexOf(b.c.category) || a.c.name.localeCompare(b.c.name);
function shoppingRows() {   // todo junto, sumando la misma carta de varios mazos
  const map = new Map();
  for (const d of shopDecks()) for (const c of d.cards) {
    const miss = missOf(c);
    if (miss <= 0) continue;
    const k = c.id || `${c.name}|${c.set}|${c.number}`;
    const r = map.get(k) || { c, miss: 0, decks: [] };
    r.miss += miss; r.decks.push(d.name);
    map.set(k, r);
  }
  return [...map.values()].sort(byCat);
}
const deckMissRows = d => d.cards.filter(c => missOf(c) > 0).map(c => ({ c, miss: missOf(c) })).sort(byCat);

function shopTable(rows, withDeck) {
  let total = 0, n = 0;
  const body = rows.map(({ c, miss, decks }) => {
    const p = unitPrice(c); n += miss; if (p != null) total += p * miss;
    return `<tr>
      <td>${c.image ? `<img class="mini" loading="lazy" src="${esc(c.image)}/low.webp" alt="">` : ""}</td>
      <td><b>${esc(cardLabel(c.name))}</b><br><small>${esc(numLabel(c))}</small> ${setTag(c.id, c.set, true)}</td>
      ${withDeck ? `<td><small>${esc([...new Set(decks)].join(", "))}</small></td>` : ""}
      <td class="r">${miss}</td><td class="r">${fmt(p)}</td><td class="r">${p == null ? "—" : fmt(p * miss)}</td>
    </tr>`;
  }).join("");
  return `<table><thead><tr><th></th><th>${t("thCard")}</th>${withDeck ? `<th>${t("thDeck")}</th>` : ""}<th class="r">${t("thMissing")}</th><th class="r">${t("thEach")}</th><th class="r">${t("thSubtotal")}</th></tr></thead>
    <tbody>${body}</tbody><tfoot><tr><td></td><td colspan="${withDeck ? 2 : 1}">${t("total")}</td><td class="r">${n}</td><td></td><td class="r">${fmt(total)}</td></tr></tfoot></table>`;
}

function renderShop() {
  const all = shoppingRows();
  const n = all.reduce((a, r) => a + r.miss, 0);
  const noPrice = all.reduce((a, r) => a + (unitPrice(r.c) == null ? r.miss : 0), 0);
  const total = all.reduce((a, r) => { const p = unitPrice(r.c); return a + (p == null ? 0 : p * r.miss); }, 0);
  if (!db.decks.some(d => d.id === ui.valueDeck)) ui.valueDeck = ui.current || db.decks[0]?.id;
  const vd = db.decks.find(d => d.id === ui.valueDeck);
  const vs = vd && deckStats(vd);

  const mine = shopDecks();
  const perDeck = mine.map(d => {
    const rows = deckMissRows(d), s = deckStats(d);
    return `<details class="shop-deck" data-open="${esc(d.id)}" ${ui.open.has(d.id) ? "open" : ""}>
      <summary>
        <b>${esc(d.name)}</b>
        <span class="pill">${s.miss ? t("missingCards", { n: s.miss }) : s.need < DECK_SIZE ? t("deckShort", { n: s.need }) : t("deckComplete")}</span>
        <span class="grow"></span>
        <b class="money-txt">${fmt(s.miss$)}</b>
      </summary>
      ${rows.length ? shopTable(rows, false) : `<p class="hint">${t("deckAllHave")}</p>`}
    </details>`;
  }).join("");

  $("#main").innerHTML = `<section class="shop">
    <div class="deck-head">
      <div class="title-row"><h2 style="flex:1">${t("shopTitle")}</h2><button class="btn sm" id="copyShop">${t("copyList")}</button></div>
      <p class="hint" style="margin:0">${t("shopHint")}${mine.length < db.decks.length ? " " + t("shopNoExample") : ""}</p>
      <div class="stats">
        <div class="stat"><span>${t("shopCount")}</span><b>${n}</b></div>
        <div class="stat money"><span>${t("shopTotal")}</span><b>${fmt(total)}</b></div>
      </div>
      ${noPrice ? `<p class="hint" style="margin:0">${t("noPriceNote", { n: noPrice })}</p>` : ""}
    </div>

    <h3 class="sec">${t("byDeck")} <small>${t("byDeckHint")}</small></h3>
    ${perDeck || `<div class="empty">${t("noDecks")}</div>`}
    ${mine.length > 1 && all.length ? `<details class="shop-deck" data-open="__all" ${ui.open.has("__all") ? "open" : ""}>
      <summary><b>${t("allTogether")}</b><span class="pill">${t("cardsN", { n })}</span><span class="grow"></span><b class="money-txt">${fmt(total)}</b></summary>
      <p class="hint">${t("allTogetherHint")}</p>
      ${shopTable(all, true)}
    </details>` : ""}

    ${vd ? `<h3 class="sec">${t("valueTitle")} <small>${t("approx")}</small></h3>
    <div class="deck-head">
      <label class="pick">${t("deckLabel")}
        <select id="valueDeck">${db.decks.map(d => `<option value="${esc(d.id)}" ${d.id === vd.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>
      </label>
      <div class="stats">
        <div class="stat money"><span>${t(vs.need < DECK_SIZE ? "statValueShort" : "valFull")}</span><b>${fmt(vs.all$)}</b></div>
        <div class="stat money"><span>${t("valHave")}</span><b>${fmt(vs.have$)}</b></div>
        <div class="stat money"><span>${t("valMiss")}</span><b>${fmt(vs.miss$)}</b></div>
        <div class="stat"><span>${t("cardsLabel")}</span><b>${t("ofN", { h: vs.have, n: vs.need })}</b></div>
      </div>
      ${(() => { const np = vd.cards.reduce((a, c) => a + (unitPrice(c) == null ? c.qty : 0), 0); return np ? `<p class="hint" style="margin:0">${t("valNoPrice", { n: np })}</p>` : ""; })()}
    </div>` : ""}
  </section>`;
}
$("#main").addEventListener("toggle", e => {
  const el = e.target.closest?.("details[data-open]"); if (!el) return;
  el.open ? ui.open.add(el.dataset.open) : ui.open.delete(el.dataset.open);
}, true);

function render() {
  renderSide();
  ui.view === "shop" ? renderShop() : renderDeck();
}
// Para lo que se repinta solo (precios, otra pestaña): si se está escribiendo en el mazo, espera a que termine
let renderLater = false;
const typing = () => $("#main").contains(document.activeElement) && document.activeElement.matches("input, textarea, select");
function renderAuto() {
  if (typing()) { renderLater = true; return; }
  renderLater = false; render(); markInDeck();
}
$("#main").addEventListener("focusout", () => { if (renderLater) setTimeout(() => { if (renderLater) renderAuto(); }, 400); });   // la espera deja terminar el clic que quitó el foco

/* ---------- textos para copiar ---------- */
function deckText(d) {
  const s = deckStats(d);
  const lines = [`${d.name} (${s.have}/${s.need})`];
  for (const k of CAT_ORDER) {
    const cs = d.cards.filter(c => c.category === k);
    if (!cs.length) continue;
    lines.push("", `${cat(k)}: ${cs.reduce((a, c) => a + c.qty, 0)}`);
    cs.forEach(c => lines.push(`${Math.min(c.have, c.qty)}/${c.qty} ${c.name}${c.number ? " " + numLabel(c) : ""}${c.set ? " · " + c.set : ""}`));
  }
  return lines.join("\n");
}
function shopText() {
  const out = [t("shopListTitle")];
  let tot = 0, noPrice = 0;
  for (const d of shopDecks()) {
    const rows = deckMissRows(d);
    if (!rows.length) continue;
    out.push("", `${d.name}: ${fmt(deckStats(d).miss$)}`);
    rows.forEach(({ c, miss }) => { const p = unitPrice(c); out.push(`  ${miss} ${c.name}${c.number ? " " + numLabel(c) : ""} (${c.set})${p != null ? ` · ${fmt(p)} ${t("each")}` : ""}`); });
  }
  shoppingRows().forEach(({ c, miss }) => { const p = unitPrice(c); if (p != null) tot += p * miss; else noPrice += miss; });
  out.push("", t("approxTotal", { t: fmt(tot) }));
  if (noPrice) out.push(t("noPriceNote", { n: noPrice }));
  return out.join("\n");
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(t("copied")); }
  catch { ask({ title: t("copyTitle"), input: text, buttons: [{ label: t("close"), value: null, cls: "primary" }] }); }
}

/* ---------- avisos fijos: no se pudo guardar, o lo guardado estaba dañado ---------- */
const brokenCopies = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(BROKEN_KEY)); } catch { return []; } };
function showAlerts() {
  const row = (msg, buttons) => `<p class="alert"><span>⚠ ${esc(msg)}</span>${buttons.map(([act, label]) => `<button type="button" class="btn sm" data-alert="${act}">${esc(label)}</button>`).join("")}</p>`;
  $("#alerts").innerHTML = (unsaved ? row(t("notSaved"), [["copy", t("btnExport")], ["retry", t("retry")]]) : "")
    + (brokenCopies().length ? row(t("brokenData"), [["broken", t("brokenGet")], ["forget", t("brokenForget")]]) : "");
}
$("#alerts").addEventListener("click", async e => {
  const act = e.target.closest("[data-alert]")?.dataset.alert;
  if (act === "copy") $("#btnExport").click();
  if (act === "retry") { save(); toast(t(unsaved ? "failed" : "savedNow")); }
  if (act === "broken") brokenCopies().forEach((k, i) => download(`mis-mazos-recuperar${i ? "-" + (i + 1) : ""}.txt`, store.get(k)));
  if (act === "forget" && await askConfirm(t("brokenForget"), t("brokenForgetQ"), t("yes"), true)) { brokenCopies().forEach(store.del); showAlerts(); }
});

/* ---------- ventanas propias (confirm/prompt del navegador pueden estar bloqueados) ---------- */
function ask({ title, text = "", input = null, buttons }) {
  return new Promise(resolve => {
    const dlg = $("#dlgAsk");
    $("#askTitle").textContent = title;
    $("#askText").textContent = text;
    $("#askText").hidden = !text;
    const inp = $("#askInput");
    inp.hidden = input == null;
    inp.value = input ?? "";
    $("#askButtons").innerHTML = buttons.map((b, i) =>
      `<button type="button" class="btn ${b.cls || ""}" data-i="${i}">${esc(b.label)}</button>`).join("");
    let done = false;
    const finish = v => { if (done) return; done = true; dlg.close(); resolve(v); };
    $("#askButtons").onclick = e => {
      const b = e.target.closest("[data-i]"); if (!b) return;
      const def = buttons[+b.dataset.i];
      finish(def.value === "input" ? inp.value.trim() || null : def.value);
    };
    inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const ok = buttons.find(b => b.value === "input"); if (ok) finish(inp.value.trim() || null); } };
    dlg.onclose = () => finish(null);
    dlg.showModal();
    (input != null ? inp : $("#askButtons button:last-child")).focus();
    if (input != null) inp.select();
  });
}
const askConfirm = (title, text, okLabel, danger = false) =>
  ask({ title, text, buttons: [{ label: t("cancel"), value: false, cls: "ghost" }, { label: okLabel || t("yes"), value: true, cls: danger ? "danger-solid" : "primary" }] }).then(Boolean);
const askText = (title, text, def) =>
  ask({ title, text, input: def, buttons: [{ label: t("cancel"), value: null, cls: "ghost" }, { label: t("accept"), value: "input", cls: "primary" }] });
const notify = (title, text) => ask({ title, text, buttons: [{ label: t("ok"), value: true, cls: "primary" }] });

/* ---------- descargar ---------- */
function download(name, data) {   // un texto se guarda tal cual; lo demás, como JSON
  const blob = typeof data === "string" ? new Blob([data], { type: "text/plain;charset=utf-8" })
    : new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const exportData = decks => ({ app: "mis-mazos-pokemon", version: 1, exportedAt: new Date().toISOString(), decks });

/* ---------- exportar un mazo: todas, las que faltan o las que ya tengo ---------- */
const FILTER_LABEL = { all: "fAll", miss: "fMiss", have: "fOwned" };
// Cada línea es "tengo/necesito nombre número/total · set · estado": Importar también la entiende
function exportDeckText(d, f) {
  const cards = filterCards(d, f), sum = (cs, fn) => cs.reduce((a, c) => a + fn(c), 0);
  const have = sum(cards, c => Math.min(c.have, c.qty)), need = sum(cards, c => c.qty), miss = need - have;
  const lines = [f === "all" ? `${d.name} (${have}/${need} · ${t("missingN", { n: miss })})`
    : `${d.name} · ${t(FILTER_LABEL[f])} (${t("cardsN", { n: f === "miss" ? miss : have })})`];
  for (const k of CAT_ORDER) {
    const cs = cards.filter(c => c.category === k);
    if (!cs.length) continue;
    lines.push("", `${cat(k)}: ${sum(cs, f === "miss" ? missOf : c => c.qty)}`);
    cs.forEach(c => lines.push(`${Math.min(c.have, c.qty)}/${c.qty} ${c.name}${c.number ? " " + numLabel(c) : ""}${c.set ? " · " + c.set : ""} · ${missOf(c) ? "✗ " + t("missingN", { n: missOf(c) }) : "✓ " + t("complete")}`));
  }
  return lines.join("\n");
}

const expChoice = name => $(`#dlgExport input[name="${name}"]:checked`).value;
function openExport() {
  const d = deck();
  $("#expTitle").textContent = t("expTitle", { name: d.name });
  for (const f of Object.keys(FILTER_LABEL)) $(`#expN-${f}`).textContent = filterCards(d, f).length;
  $(`#dlgExport input[name="expWhat"][value="${ui.filter}"]`).checked = true;   // empieza con lo que estás viendo
  renderExport();
  $("#dlgExport").showModal();
}
function renderExport() {
  const d = deck(), f = expChoice("expWhat"), n = filterCards(d, f).length;
  $("#expPreview").value = n ? exportDeckText(d, f) : t("noFilter");
  $("#expPreview").scrollTop = 0;
  $("#expCopy").disabled = $("#expDownload").disabled = !n;
}
$("#dlgExport").addEventListener("change", renderExport);
$("#expCopy").onclick = () => { const text = $("#expPreview").value; $("#dlgExport").close(); copy(text); };
$("#expDownload").onclick = () => {
  const d = deck(), f = expChoice("expWhat");
  const file = `${slug(d.name)}${f === "all" ? "" : "-" + slug(t(FILTER_LABEL[f]))}.txt`;
  download(file, exportDeckText(d, f));
  $("#dlgExport").close();
  toast(t("expDone", { file }));
};

/* ---------- eventos: barra lateral y mazo ---------- */
document.querySelector(".lang").addEventListener("click", e => { const b = e.target.closest("[data-lang]"); if (b) setLang(b.dataset.lang); });
$("#deckList").addEventListener("click", e => {
  const li = e.target.closest("[data-deck]"); if (!li) return;
  ui.current = li.dataset.deck; ui.view = "deck"; ui.filter = "all"; save(); render();
});
$("#btnShopping").onclick = () => { ui.view = ui.view === "shop" ? "deck" : "shop"; render(); };
async function newDeck() {
  const name = await askText(t("newDeckTitle"), t("newDeckQ"), t("newDeckDefault"));
  if (!name) return;
  const d = { id: slug(name) + "-" + uid().slice(0, 4), name: name.trim(), notes: "", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), cards: [] };
  db.decks.push(d); ui.current = d.id; ui.view = "deck"; save(); render();
}
$("#btnNewDeck").onclick = newDeck;

$("#main").addEventListener("click", e => {
  const tg = e.target;
  const w = tg.closest("[data-welcome]")?.dataset.welcome;
  if (w === "new") return newDeck();
  if (w === "import") return openImport();
  if (w === "example") { loadExample(); render(); refreshPrices(false); return toast(t("exampleLoaded")); }
  if (tg.closest("#copyShop")) return copy(shopText());
  const d = deck();
  if (!d) return;
  const f = tg.closest("[data-filter]");
  if (f) { ui.filter = f.dataset.filter; return renderDeck(); }
  if (tg.closest("[data-add]")) return openSearch();
  const da = tg.closest("[data-deck-act]")?.dataset.deckAct;
  if (da === "del") {
    askConfirm(t("delDeckQ", { name: d.name }), t("delDeckText"), t("delDeckBtn"), true).then(ok => {
      if (!ok) return;
      db.decks = db.decks.filter(x => x !== d); ui.current = db.decks[0]?.id || null; ui.view = "deck"; save(); render(); toast(t("deckDeleted"));
    });
    return;
  }
  if (da === "dup") {
    const c = JSON.parse(JSON.stringify(d));
    c.id = slug(d.name) + "-" + uid().slice(0, 4); c.name = d.name + t("copySuffix"); c.cards.forEach(x => x.uid = uid());
    db.decks.push(c); ui.current = c.id; save(); render(); return;
  }
  if (da === "export") return openExport();
  if (da === "copy") return copy(deckText(d));

  const row = tg.closest(".card"); if (!row) return;
  const c = d.cards.find(x => x.uid === row.dataset.uid); if (!c) return;
  const act = tg.closest("[data-act]")?.dataset.act;
  if (act === "plus" && c.have >= c.qty) {   // ya están todas: quizá quiere llevar otra
    if (c.qty >= 60) return;
    askConfirm(t("moreQ", { n: c.qty + 1, name: c.name }), t("moreText", { n: c.qty }), t("moreBtn", { n: c.qty + 1 })).then(ok => {
      if (!ok) return;
      c.qty++; c.have = c.qty; touch(d); save(); render();
    });
  } else if (act === "plus" || act === "minus") {
    c.have = clamp(Math.min(c.have, c.qty) + (act === "plus" ? 1 : -1), 0, c.qty);
    touch(d); save(); render();
  } else if (act === "zoom") {
    if (!c.image) return openCard(c);
    $("#zoomImg").src = c.image + "/high.webp"; $("#zoomImg").alt = c.name;
    $("#zoomCap").innerHTML = `${esc(cardLabel(c.name))} · ${esc(numLabel(c))}<br>${setTag(c.id, c.set)}`;
    $("#dlgZoom").showModal();
  } else if (act === "edit") openCard(c);
  else if (act === "del") removeCard(d, c);
});
$("#main").addEventListener("change", e => {
  if (e.target.id === "valueDeck") { ui.valueDeck = e.target.value; return renderShop(); }
  const d = deck(); if (!d) return;
  if (e.target.id === "deckName") { d.name = e.target.value.trim() || d.name; touch(d); save(); renderSide(); }
  if (e.target.id === "deckNotes") { d.notes = e.target.value; flushNotes(d); }
});
// Las notas se guardan también mientras se escriben
let notesT = 0, notesDeck = null;
function flushNotes(d = notesDeck) { clearTimeout(notesT); notesT = 0; notesDeck = null; if (d) { touch(d); save(); } }
$("#main").addEventListener("input", e => {
  const d = deck(); if (!d || e.target.id !== "deckNotes") return;
  d.notes = e.target.value; notesDeck = d;
  clearTimeout(notesT); notesT = setTimeout(flushNotes, 500);
});
window.addEventListener("pagehide", () => { if (notesT) flushNotes(); });
$("#dlgZoom").addEventListener("click", e => { if (e.target.id === "dlgZoom" || e.target.tagName === "IMG") $("#dlgZoom").close(); });

/* ---------- buscador de cartas ---------- */
const PAGE = 50;
const NO_FILTERS = { kind: "", type: "", stage: "", special: "", set: "" };
let search = { list: [], page: 1, swap: null, f: { ...NO_FILTERS } };

// Catálogo para ver y filtrar todas las cartas: js/cartas.json, más las expansiones que hayan salido después (esas se piden a TCGdex)
const KINDS = { pokemon: "p", item: "ix", supporter: "s", stadium: "d", tool: "t", energy: "be" };   // letras que usa cartas.json
const KIND_QUERY = { i: "trainerType=Item", t: "trainerType=Tool", s: "trainerType=Supporter", d: "trainerType=Stadium", x: "category=Trainer", b: "energyType=Normal", e: "category=Energy" };
const TYPES = { G: "Grass", R: "Fire", W: "Water", L: "Lightning", P: "Psychic", F: "Fighting", D: "Darkness", M: "Metal", Y: "Fairy", N: "Dragon", C: "Colorless" };
const STAGES = ["0", "1", "2"];   // Básico, Fase 1 y Fase 2; en cartas.json van junto al tipo: "pL0"
// Clases especiales de Pokémon: se reconocen por el nombre. "rare" son antiguas que no tienen botón, solo para no contarlas como normales
const SPECIALS = {
  ex: /[ -]ex( δ)?$/, mega: /^Mega .* ex$|^(M|Mega) .*[ -]EX$/, v: / V$/, vmax: / VMAX$/, vstar: / VSTAR$/, gx: /[ -]GX$/, oldex: /[ -]EX$/, radiant: /^Radiant /,
  rare: /V-UNION| BREAK$| LV\.X$| LEGEND$| Star$|[◇★☆]/,
};
const isSpecial = (name, k) => k === "normal" ? !Object.values(SPECIALS).some(r => r.test(name)) : SPECIALS[k].test(name);
let catalogReady, catalog = null;   // catalog: { list, ids, kind: Map(carta → letra y tipos), date: Map(expansión → fecha de salida) }
async function fetchSet(id) {
  const q = x => getJSON(`${API}/cards?set.id=eq:${encodeURIComponent(id)}${x ? "&" + x : ""}`);
  const [list, info] = await Promise.all([q(""), getJSON(`${API}/sets/${encodeURIComponent(id)}`).catch(() => ({}))]), kind = new Map();
  if (!list.length) return null;
  const jobs = [...Object.entries(KIND_QUERY), ...Object.entries(TYPES).map(([k, v]) => ["p" + k, `category=Pokemon&types=${v}`]),
    ...[["p0", "Basic"], ["p0", "Baby"], ["p1", "Stage1"], ["p2", "Stage2"]].map(([k, v]) => [k, `category=Pokemon&stage=eq:${v}`])], got = [];
  await pool(jobs, 4, async ([, x], i) => { got[i] = await q(x); });
  jobs.forEach(([k], i) => got[i].forEach(c => {
    const old = kind.get(c.id);
    if (!old) kind.set(c.id, k); else if (k[0] === "p") kind.set(c.id, old + k[1]);
  }));
  return { list, kind, date: info.releaseDate || "" };
}
const yearOf = setId => catalog?.date.get(setId)?.slice(0, 4) || "";
function loadCatalog() {
  return catalogReady ||= (async () => {
    const [raw] = await Promise.all([getJSON("js/cartas.json?" + VERSION, 30000), setsReady]);
    const bySet = new Map(), kind = new Map(), date = new Map(), newer = [];
    for (const [id, [total, img, cards, released]] of Object.entries(raw.sets)) {
      date.set(id, released);
      const now = sets?.map[id]?.count;
      if (now > total) newer.push(id);   // a esa expansión le agregaron cartas
      bySet.set(id, cards.map(([localId, n, k, pic]) => {
        const c = { id: `${id}-${localId}`, localId, name: raw.names[n] };
        if (pic) c.image = pic === 1 ? `${img}/${localId}` : pic;
        kind.set(c.id, k);
        return c;
      }));
    }
    for (const [id, x] of Object.entries(sets?.map || {})) if (!raw.sets[id] && !x.pocket && x.count) newer.push(id);
    const build = () => {
      const ids = [...bySet.keys()].filter(id => bySet.get(id).length)
        .sort((a, b) => (date.get(b) || "").localeCompare(date.get(a) || "") || (sets?.map[b]?.order ?? -1) - (sets?.map[a]?.order ?? -1));
      catalog = { kind, date, ids, list: ids.flatMap(id => bySet.get(id)) };
    };
    await pool(newer.slice(0, 6), 2, async id => {
      const x = await fetchSet(id).catch(() => null); if (!x) return;
      bySet.set(id, x.list); date.set(id, x.date || date.get(id) || ""); x.kind.forEach((v, k) => kind.set(k, v));
    });
    build();
  })().catch(e => { catalogReady = null; console.warn("catalog", e); });
}
const energyType = name => energyName(name).replace(" Energy", "");
function passes(c) {
  const { kind, type, stage, special, set } = search.f, k = catalog?.kind.get(c.id) || "";
  if (set.startsWith("y:") ? yearOf(setIdOf(c.id)) !== set.slice(2) : set && setIdOf(c.id) !== set) return false;   // "y:2025" = todo ese año
  if (kind && !(k && KINDS[kind].includes(k[0]))) return false;
  if (stage && !k.includes(stage)) return false;
  if (special && !isSpecial(c.name, special)) return false;
  if (!type) return true;
  if (kind === "pokemon") return k.slice(1).includes(type);
  return type === "special" ? k === "e" : k === "b" && energyType(c.name) === TYPES[type];
}
function showFilters() {
  const f = search.f, chip = (attr, v, on, label) => `<button type="button" class="btn sm ${on ? "on" : ""}" aria-pressed="${on}" data-${attr}="${v}">${esc(label)}</button>`;
  const types = f.kind === "pokemon" ? Object.keys(TYPES) : f.kind === "energy" ? [..."RWLGPFDMY", "special"] : [];
  // se cambia el contenido sin perder lo que se había recorrido de lado
  const fill = (el, html) => { const x = el.scrollLeft; el.innerHTML = html; el.scrollLeft = x; };
  $("#kindChips").hidden = $("#typeChips").hidden = $("#setFilter").parentElement.hidden = !catalog;
  if (!catalog) { $("#stageChips").hidden = $("#specialChips").hidden = true; return; }
  fill($("#kindChips"), chip("kind", "", !f.kind, t("fAll")) + Object.keys(KINDS).map(k => chip("kind", k, f.kind === k, t("kind." + k))).join(""));
  $("#typeChips").hidden = !types.length;
  fill($("#typeChips"), `<span>${t("typeLabel")}</span>` + chip("type", "", !f.type, t("fAll")) + types.map(k => chip("type", k, f.type === k, k === "special" ? t("special") : t("en." + TYPES[k]))).join(""));
  const isPk = f.kind === "pokemon", row = (id, attr, label, keys, name) => {
    $(id).hidden = !isPk;
    fill($(id), isPk ? `<span>${t(label)}</span>` + chip(attr, "", !f[attr], t("fAll")) + keys.map(k => chip(attr, k, f[attr] === k, t(name + k))).join("") : "");
  };
  row("#stageChips", "stage", "stageLabel", STAGES, "stage.");
  row("#specialChips", "special", "specialLabel", ["normal", ...Object.keys(SPECIALS).filter(k => k !== "rare")], "sp.");
  $("#filterHelp").textContent = [f.stage && t("stageHelp." + f.stage), f.special && t("spHelp." + f.special)].filter(Boolean).join(" ");
  const opt = (v, label) => `<option value="${esc(v)}" ${v === f.set ? "selected" : ""}>${esc(label)}</option>`;
  const years = [...new Set(catalog.ids.map(yearOf))];
  $("#setFilter").innerHTML = opt("", t("allSets")) + years.map(y => `<optgroup label="${esc(y || t("noYear"))}">${y ? opt("y:" + y, t("allYear", { y })) : ""}${
    catalog.ids.filter(id => yearOf(id) === y).map(id => opt(id, [setLabel(sets?.map[id]) || id, setCode(id)].filter(Boolean).join(" · "))).join("")}</optgroup>`).join("");
  $("#clearFilters").hidden = !Object.values(f).some(Boolean);
}
function setFilter(change) {
  Object.assign(search.f, change);
  if ("kind" in change) search.f.type = search.f.stage = search.f.special = "";
  showFilters(); runSearch();
}

function openSearch(swapCard = null, draft = null) {
  searchRun++;
  search.swap = swapCard; search.draft = draft;
  $("#searchTitle").textContent = swapCard ? t("searchSwap", { name: swapCard.name }) : t("searchAdd", { deck: deck().name });
  search.f = { ...NO_FILTERS }; search.list = [];
  $("#btnManual").hidden = !!swapCard;
  showFilters();
  $("#searchInput").value = swapCard ? swapCard.name : "";
  $("#dlgSearch").showModal();
  if (matchMedia("(pointer:fine)").matches) $("#searchInput").focus();   // en celular el teclado taparía las cartas
  runSearch();
}

function parseQuery(q) {
  q = q.trim().replace(/\s+/g, " ");
  const only = q.match(/^#?([A-Za-z]{0,4}\d{1,3}[a-z]?)(?:\s*\/\s*(\d+))?$/);
  if (only) return { name: "", num: only[1], total: +only[2] || null };
  const m = q.match(/^(.*?)\s*#?\b([A-Za-z]{0,4}\d{1,3}[a-z]?)(?:\s*\/\s*(\d+))?$/);
  if (m && m[1] && /\d/.test(m[2])) return { name: m[1].trim(), num: m[2], total: +m[3] || null };
  return { name: q, num: null, total: null };
}

// Energías básicas, como las diría alguien en español o en inglés; también por su color
const ENERGIES = {
  Lightning: /^(rayos?|electric[ao]?|electricidad|relampago|amarill[ao]|yellow|lightning)$/, Fire: /^(fuego|roj[ao]|red|fire)$/, Water: /^(agua|azul|blue|water)$/,
  Grass: /^(plantas?|hierba|verde|green|grass)$/, Psychic: /^(psiquic[ao]|morad[ao]|purple|psychic)$/, Fighting: /^(lucha|pelea|naranja|orange|fighting)$/,
  Darkness: /^(oscur[ao]|oscuridad|siniestr[ao]|negr[ao]|black|dark|darkness)$/, Metal: /^(metal|metalic[ao]|acero|gris|gray|steel)$/, Fairy: /^(hadas?|rosa|pink|fairy)$/,
};
const isBasicEnergy = name => Object.keys(ENERGIES).some(k => name === `${k} Energy`);
function energyName(name) {   // "energía rayo", "Basic Lightning Energy" → "Lightning Energy"; lo demás queda igual
  const words = String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (!words.some(w => /^(energias?|energy|energies)$/.test(w))) return name;
  const rest = words.filter(w => !/^(energias?|energy|energies|basic[ao]?s?|de|tipo)$/.test(w));
  const k = rest.length === 1 && Object.keys(ENERGIES).find(x => ENERGIES[x].test(rest[0]));
  return k ? `${k} Energy` : rest.length ? name : "Energy";
}
// En español se agrega cómo se dice: "Lightning Energy (Energía Rayo)"
const cardLabel = name => {
  const e = name.replace(/^Basic /, "");
  return lang === "es" && isBasicEnergy(e) ? `${name} (${t("energyOne", { x: t("en." + e.split(" ")[0]) })})` : name;
};

// "¿Quisiste decir…?": los nombres más parecidos. La lista solo se baja cuando una búsqueda no encuentra nada
let namesReady;
async function suggestNames(text) {
  const q = plain(text), max = q.length < 4 ? 0 : q.length < 7 ? 1 : 2;
  if (!max) return [];
  namesReady ||= getJSON("js/nombres.json?" + VERSION).then(l => l.map(n => [n, plain(n)])).catch(() => { namesReady = null; return []; });
  const energies = Object.keys(ENERGIES).map(k => [`Energía ${LANGS.es["en." + k]}`, plain(`Energía ${LANGS.es["en." + k]}`)]);
  const seen = new Set();
  return [...energies, ...await namesReady].filter(([, p]) => Math.abs(p.length - q.length) <= max)
    .map(([n, p]) => ({ n, p, x: lev(q, p) })).filter(o => o.x <= max).sort((a, b) => a.x - b.x)
    .filter((o, _, all) => o.x === all[0].x && !seen.has(o.p) && seen.add(o.p)).slice(0, 3).map(o => o.n);
}
const sameNum = (a, b) => {
  const na = parseInt(String(a).replace(/\D/g, ""), 10), nb = parseInt(String(b).replace(/\D/g, ""), 10);
  return String(a).toLowerCase() === String(b).toLowerCase() || (!isNaN(na) && na === nb && String(a).replace(/\d/g, "").toLowerCase() === String(b).replace(/\d/g, "").toLowerCase());
};

const basicByName = name => { const e = energyName(name); return e === "Energy" || isBasicEnergy(e); };

async function apiSearch(name, num) {
  name = energyName(name);
  const tryName = async (n, api = API) => {
    const q = [];
    if (n) q.push(`name=${encodeURIComponent(n)}`);
    if (num) q.push(`localId=${encodeURIComponent(String(num).replace(/^0+(?=\d)/, ""))}`);
    return getJSON(`${api}/cards?${q.join("&")}`);
  };
  let list = await tryName(name);
  if (!list.length && /poke(?!é)/i.test(name)) list = await tryName(name.replace(/poke/gi, "Poké"));
  if (!list.length && /^basic /i.test(name)) list = await tryName(name.replace(/^basic /i, ""));
  if (!list.length && name) {   // todo pegado: "ultraball", "mewex"
    const apart = name.replace(/([a-zà-ÿ]{3,}?)(ball|candy|energy|vmax|vstar|ex|gx)(?![a-zà-ÿ])/gi, "$1 $2");
    if (apart !== name) list = await tryName(apart.replace(/poke /gi, "Poké "));
  }
  if (!list.length && name) list = await tryName(name, API_ES).catch(() => []);   // nombre en español: "Nido Ball"
  list = list.filter(c => !isPocket(c.id));
  if (num) list = list.filter(c => sameNum(c.localId, num));
  const low = name.toLowerCase();
  return list.sort((a, b) =>
    (b.name.toLowerCase() === low) - (a.name.toLowerCase() === low) ||
    (low === "energy" ? isBasicEnergy(b.name) - isBasicEnergy(a.name) : 0) ||
    (setInfo(b.id).order ?? -1) - (setInfo(a.id).order ?? -1));
}

let searchRun = 0;   // si se busca otra cosa antes de terminar, la anterior se descarta
async function runSearch() {
  const q = $("#searchInput").value.trim(), run = ++searchRun;
  const { name, num, total } = parseQuery(q);
  $("#searchPager").innerHTML = ""; $("#searchCount").textContent = "";
  $("#searchResults").innerHTML = Captura.html(t(catalog || q ? "searching" : "loadingCards"));
  const hint = html => { $("#searchResults").innerHTML = `<div class="hint no-res">${html}</div>`; };
  let found;
  try {
    await Promise.all([setsReady, loadCatalog()]);
    if (run !== searchRun) return;
    showFilters();
    if (name) {
      found = await apiSearch(name, num);
      const exact = total ? found.filter(x => setInfo(x.id).total === total) : found;
      if (exact.length) found = exact;
    } else if (catalog) found = num ? catalog.list.filter(c => sameNum(c.localId, num) && (!total || setInfo(c.id).total === total)) : catalog.list;
    else if (num && total) found = (await apiSearch("", num)).filter(x => setInfo(x.id).total === total);
    else return hint(`<p>${esc(q ? t("onlyNumber", { q }) : t("catalogErr"))}</p>`);
  } catch (e) {
    if (run !== searchRun) return;
    return hint(`<p>${esc(t("searchErr", { e: e.message }))}</p>`);
  }
  if (run !== searchRun) return;
  const year = c => yearOf(setIdOf(c.id));
  search.list = found.filter(passes).sort((a, b) => year(b).localeCompare(year(a)));   // por año; dentro de cada año queda el orden que traían
  if (!found.length) {
    const like = name ? await suggestNames(name) : [];
    if (run !== searchRun) return;
    const withNum = n => plain(n) === plain(name) ? n : n + (num ? ` ${num}${total ? "/" + total : ""}` : "");   // el nombre está bien: lo que falla es el número
    return hint(`${like.length ? `<p>${t("didYouMean")} ${like.map(n => `<button type="button" class="btn sm" data-like="${esc(withNum(n))}">${esc(withNum(n))}</button>`).join(" ")}</p>` : ""}<p>${esc(t("notFound", { q }))}</p>`);
  }
  if (!search.list.length) return hint(`<p>${esc(q ? t("filteredOut", { q, n: found.length }) : t("noneFilter"))}</p><p><button type="button" class="btn sm" data-clear>${t("clearFilters")}</button></p>`);
  showPage(1);
}

// Precio de cada resultado, solo cuando se alcanza a ver
const resPrices = new IntersectionObserver(es => es.filter(e => e.isIntersecting).forEach(async ({ target }) => {
  resPrices.unobserve(target);
  try { const p = unitPrice({ price: priceFromDetail(await cardDetail(target.dataset.price)) }); target.textContent = p == null ? t("noPrice") : fmt(p); } catch { target.textContent = ""; }
}));

function showPage(page) {
  const n = search.list.length, pages = Math.ceil(n / PAGE);
  search.page = page = clamp(page, 1, pages);
  const num = x => x.toLocaleString(locale());
  $("#searchCount").textContent = pages > 1 ? t("rangeOf", { a: num((page - 1) * PAGE + 1), b: num(Math.min(page * PAGE, n)), t: num(n) }) : t("cardsN", { n });
  const box = $("#searchResults");
  resPrices.disconnect();
  const perYear = {};
  if (catalog) for (const c of search.list) { const y = yearOf(setIdOf(c.id)); perYear[y] = (perYear[y] || 0) + 1; }
  let last = null;
  box.innerHTML = search.list.slice((page - 1) * PAGE, page * PAGE).map(c => {
    const si = setInfo(c.id), y = yearOf(setIdOf(c.id));
    const head = catalog && y !== last ? `<h4 class="year">${esc(y || t("noYear"))} <small>${t("cardsN", { n: num(perYear[y]) })}</small></h4>` : "";
    last = y;
    const nl = si.total && /^\d+$/.test(c.localId) ? `${c.localId}/${String(si.total).padStart(3, "0")}` : c.localId;
    return `${head}<button class="res" data-id="${esc(c.id)}">
      <div class="img">${c.image ? `<img loading="lazy" src="${esc(c.image)}/low.webp" alt="">` : t("noPhoto")}</div>
      <b>${esc(cardLabel(c.name))}</b><small>${esc(nl)}</small>
      ${setTag(c.id)}
      <span class="p" data-price="${esc(c.id)}">…</span>
    </button>`;
  }).join("");
  $("#searchPager").innerHTML = pages < 2 ? "" : `<button type="button" class="btn sm" data-page="${page - 1}" ${page === 1 ? "disabled" : ""}>${t("prev")}</button>
    <label><span>${t("page")} </span><input type="number" aria-label="${esc(t("page"))}" inputmode="numeric" min="1" max="${pages}" value="${page}"> ${t("ofPages", { n: num(pages) })}</label>
    <button type="button" class="btn sm" data-page="${page + 1}" ${page === pages ? "disabled" : ""}>${t("next")}</button>`;
  $("#searchBody").scrollTop = 0;
  markInDeck();
  box.querySelectorAll("[data-price]").forEach(el => resPrices.observe(el));
}

// Marca en los resultados las cartas que ya están en el mazo
function markInDeck() {
  const d = deck();
  $("#searchResults").querySelectorAll(".res").forEach(el => {
    const c = d?.cards.find(x => x.id === el.dataset.id);
    el.querySelector(".in-deck")?.remove();
    if (c) el.insertAdjacentHTML("beforeend", `<span class="in-deck">${esc(t("inDeck", { n: c.qty }))}</span>`);
  });
}

$("#searchGo").onclick = () => runSearch();
$("#searchInput").addEventListener("focus", e => e.target.select());   // listo para escribir la siguiente
$("#searchInput").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); runSearch(); } });
$("#searchPager").addEventListener("click", e => { const b = e.target.closest("[data-page]"); if (b) showPage(+b.dataset.page); });
$("#searchPager").addEventListener("change", e => showPage(parseInt(e.target.value, 10) || search.page));
$("#kindChips").addEventListener("click", e => { const b = e.target.closest("[data-kind]"); if (b) setFilter({ kind: b.dataset.kind }); });
$("#typeChips").addEventListener("click", e => { const b = e.target.closest("[data-type]"); if (b) setFilter({ type: b.dataset.type }); });
$("#stageChips").addEventListener("click", e => { const b = e.target.closest("[data-stage]"); if (b) setFilter({ stage: b.dataset.stage }); });
$("#specialChips").addEventListener("click", e => { const b = e.target.closest("[data-special]"); if (b) setFilter({ special: b.dataset.special }); });
$("#setFilter").addEventListener("change", e => setFilter({ set: e.target.value }));
$("#clearFilters").onclick = () => setFilter({ ...NO_FILTERS });
$("#searchInput").addEventListener("input", e => { if (!e.target.value && search.list.length !== catalog?.list.length) runSearch(); });   // al borrar lo escrito vuelven todas
$("#searchResults").addEventListener("click", async e => {
  const like = e.target.closest("[data-like]");
  if (like) { $("#searchInput").value = like.dataset.like; return runSearch(); }
  if (e.target.closest("[data-clear]")) return setFilter({ ...NO_FILTERS });
  const b = e.target.closest(".res"); if (!b) return;
  const d = deck();
  b.disabled = true;
  try {
    const det = await cardDetail(b.dataset.id);
    const fresh = cardFromDetail(det);
    if (search.swap) {
      const { uid: _, qty, have, note, ...version } = fresh, c = search.swap, draft = search.draft;
      search.swap = null;
      $("#dlgSearch").close();
      openCard(c, false, { version, draft });
      toast(t("swapReview"));
      return;
    }
    const same = d.cards.find(c => c.id === fresh.id);
    if (same) { openCard(same); toast(t("alreadyIn")); }
    else openCard(fresh, true);
  } catch (err) {
    toast(t("readErr", { e: err.message }));
  } finally { b.disabled = false; }
});
$("#btnManual").onclick = () => {
  const name = $("#searchInput").value.trim() || t("newCard");
  const c = { uid: uid(), id: null, name, set: "", number: "", setTotal: null, category: /energ/i.test(name) ? "energy" : "pokemon", basicEnergy: false, qty: 1, have: 0, image: null, note: "" };
  $("#dlgSearch").close(); openCard(c, true);
};

/* ---------- editar carta ---------- */
let editing = null, editingNew = false, baseQty = 1, newVersion = null;
// version: la carta elegida en "Cambiar versión"; draft: lo que ya estaba escrito. Nada cambia en el mazo hasta Guardar
function openCard(c, isNew = false, { version = null, draft = null } = {}) {
  editing = c; editingNew = isNew; newVersion = version;
  c = { ...c, ...version };
  const f = $("#cardForm");
  $("#cardTitle").textContent = isNew ? t("cardAdd", { name: c.name }) : c.name;
  $("#cardSave").textContent = isNew ? t("addToDeck") : t("save");
  $("#cardDelete").hidden = isNew; $("#cardSwap").hidden = isNew;
  f.name.value = c.name; f.set.value = c.set || ""; f.number.value = c.number || "";
  f.qty.value = baseQty = c.qty; f.have.value = Math.min(c.have, c.qty);
  f.category.value = c.category; f.note.value = c.note || "";
  f.manualPrice.value = c.manualPrice ?? "";
  const vs = c.price?.variants || [];
  f.variant.innerHTML = vs.length ? vs.map(v => `<option value="${esc(v)}" ${v === c.price.variant ? "selected" : ""}>${esc(variantName(v))}</option>`).join("") : `<option value="">—</option>`;
  f.variant.disabled = vs.length < 2;
  $("#cardBigImg").innerHTML = c.image ? `<img src="${esc(c.image)}/high.webp" alt="">` : t("noPhoto");
  const p = c.price;
  $("#cardPriceInfo").textContent = !c.id ? t("priceManualOnly")
    : p?.usd != null ? t("priceAuto", { usd: p.usd.toFixed(2), src: p.src, mxn: fmt(unitPrice({ price: p })), date: new Date(p.date).toLocaleDateString(locale()) })
    : p?.eur != null ? t("priceAutoEur", { eur: p.eur.toFixed(2), src: p.src, mxn: fmt(unitPrice({ price: p })) })
    : t("priceNone");
  if (draft) for (const k of DRAFT) f[k].value = draft[k];
  baseQty = +f.qty.value || 1;
  $("#dlgCard").showModal();
}
const DRAFT = ["qty", "have", "note", "manualPrice"];
// Si tienes más de las que lleva el mazo, "Cuántas lleva" sube junto con "Cuántas ya tienes"
$("#cardForm").addEventListener("input", e => {
  const f = e.currentTarget, n = el => clamp(parseInt(el.value, 10) || 0, 0, 60);
  if (e.target === f.qty) baseQty = Math.max(1, n(f.qty));
  if (e.target === f.have) f.qty.value = Math.max(baseQty, n(f.have));
});
$("#cardForm").addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target, c = editing, d = deck();
  if (newVersion) Object.assign(c, newVersion);
  c.name = f.name.value.trim() || c.name;
  c.set = f.set.value.trim(); c.number = f.number.value.trim();
  c.qty = clamp(parseInt(f.qty.value, 10) || 1, 1, 60);
  c.have = clamp(parseInt(f.have.value, 10) || 0, 0, c.qty);
  c.category = f.category.value; c.note = f.note.value.trim();
  if (!c.id) {   // a mano: las Energías básicas no tienen límite de copias
    const basic = basicByName(c.name);
    if (basic) c.category = "energy";
    c.basicEnergy = basic;
  }
  if (c.category !== "energy") c.basicEnergy = false;
  const mp = f.manualPrice.value.trim();
  if (mp === "") delete c.manualPrice; else c.manualPrice = Math.max(0, +mp);
  if (f.variant.value && c.price && f.variant.value !== c.price.variant) {
    cardDetail(c.id).then(det => { c.price = priceFromDetail(det, f.variant.value); save(); render(); }).catch(() => {});
  }
  if (newVersion) { newVersion = null; toast(t("swapped", { name: c.name, num: c.number, set: c.set })); }
  if (editingNew) { ui.filter = "all"; d.cards.push(c); editingNew = false; toast(t("added", { q: c.qty, name: c.name + (c.number ? " " + c.number : "") })); }
  touch(d); save(); render();
  $("#dlgCard").close();
  markInDeck();
});
async function removeCard(d, c) {
  if (!await askConfirm(t("delCardQ", { name: c.name }), t("delCardText", { n: c.qty }), t("delCardBtn"), true)) return false;
  d.cards = d.cards.filter(x => x !== c); touch(d); save(); render();
  toast(t("cardDeleted", { name: c.name }));
  return true;
}
$("#cardDelete").onclick = async () => {
  if (await removeCard(deck(), editing)) { $("#dlgCard").close(); markInDeck(); }
};
$("#cardSwap").onclick = () => {
  const f = $("#cardForm"), draft = Object.fromEntries(DRAFT.map(k => [k, f[k].value]));
  search.back = { version: newVersion, draft };
  $("#dlgCard").close(); openSearch(editing, draft);
};
$("#dlgSearch").addEventListener("close", () => {   // se cerró sin elegir versión: vuelve a la carta con lo que estaba escrito
  const c = search.swap; if (!c) return;
  search.swap = null; openCard(c, false, search.back);
});

/* ---------- importar ---------- */
let pending = [];   // mazos leídos, esperando confirmación

function openImport() {
  importRun++;
  clearImportError();
  $("#importStep1").hidden = false; $("#importStep2").hidden = true;
  $("#importText").value = ""; $("#importFile").value = "";
  $("#dlgImport").showModal();
}
$("#btnImport").onclick = openImport;
const dz = $("#dropZone");
dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("over"); });
dz.addEventListener("dragleave", () => dz.classList.remove("over"));
dz.addEventListener("drop", e => { e.preventDefault(); dz.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) readFile(f); });
$("#importFile").addEventListener("change", e => { const f = e.target.files[0]; if (f) readFile(f); });
async function readFile(f) { $("#importText").value = await f.text(); readImport(f.name); }
$("#importRead").onclick = () => readImport();
$("#exList").onclick = () => { $("#importText").value = t("exampleList"); toast(t("exListPasted")); };
$("#importBack").onclick = () => { importRun++; $("#importStep1").hidden = false; $("#importStep2").hidden = true; };

// ---------- leer y revisar lo que se importa ----------
// Acepta el formato completo de la página o uno sencillo, en español o inglés:
// { "mazo": "...", "notas": "...", "cartas": [ { "nombre": "Mew ex", "numero": "066", "necesito": 2, "tengo": 1 } ] }
// Todo lo raro se anota como aviso para que la persona sepa qué pasó.
const normKey = k => String(k).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
function pick(o, ...names) {
  if (!o || typeof o !== "object") return undefined;
  for (const [k, v] of Object.entries(o)) if (names.includes(normKey(k)) && v !== "" && v != null) return v;
  return undefined;
}
const CAT_WORDS = { pokemon: "pokemon", trainer: "trainer", entrenador: "trainer", energy: "energy", energia: "energy" };
const K = {
  name: ["name", "nombre", "carta", "card"],
  set: ["set", "expansion", "coleccion", "edicion"],
  number: ["number", "numero", "num", "no"],
  qty: ["qty", "necesito", "need", "needed", "cantidad", "count", "total", "copias"],
  have: ["tengo", "have", "owned", "tienes"],
  note: ["note", "nota", "notas", "notes", "comentario"],
  price: ["manualprice", "precio", "preciomanual"],
  cat: ["category", "categoria", "tipo", "type"],
  deckName: ["mazo", "deck", "nombre", "name"],
  deckNotes: ["notes", "notas", "nota", "descripcion"],
  cards: ["cards", "cartas"],
  decks: ["decks", "mazos"],
};
const CARD_KEYS = new Set([...K.name, ...K.set, ...K.number, ...K.qty, ...K.have, ...K.note, ...K.price, ...K.cat, "id", "uid", "settotal", "basicenergy", "image", "price", "variant",
  "status", "estado", "missing", "faltan", "line", "loose"]);   // estos los pone Exportar; al importar se calculan solos
const DECK_KEYS = new Set([...K.deckName, ...K.deckNotes, ...K.cards, "id", "createdat", "updatedat"]);
const SUGGEST = ["mazo", "notas", "cartas", "nombre", "numero", "set", "necesito", "tengo", "nota", "precio", "tipo", "cantidad", "copias",
  "deck", "notes", "cards", "name", "number", "need", "have", "note", "price", "type"];

// distancia entre dos palabras, para adivinar campos mal escritos ("cantidd" → "cantidad")
function lev(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : Infinity);   // dos letras volteadas cuentan como un error
  return d[m][n];
}
function suggestKey(k) {
  const n = normKey(k); if (n.length < 3) return null;
  let best = null, bd = 3;
  for (const w of SUGGEST) { const x = lev(n, w); if (x < bd) { bd = x; best = w; } }
  return bd <= 2 ? best : null;
}
// números escritos con letra también cuentan: "dos", "four"
const NUM_WORDS = { cero: 0, zero: 0, un: 1, uno: 1, una: 1, one: 1, dos: 2, two: 2, tres: 3, three: 3, cuatro: 4, four: 4, cinco: 5, five: 5,
  seis: 6, six: 6, siete: 7, seven: 7, ocho: 8, eight: 8, nueve: 9, nine: 9, diez: 10, ten: 10 };
const toInt = v => {
  if (v == null) return undefined;
  if (typeof v === "number") return Number.isInteger(v) && v >= 0 ? v : NaN;
  const s = String(v).trim();
  return /^\d+$/.test(s) ? +s : NUM_WORDS[normKey(s)] ?? NaN;
};
const issue = (list, level, key, vars) => list.push({ level, text: t(key, vars) });
function unknownKeys(obj, known, where, issues) {
  for (const k of Object.keys(obj)) if (!known.has(normKey(k))) {
    const s = suggestKey(k);
    if (s) issue(issues, "warn", "vUnknownKeyS", { where, key: k, s });
    else issue(issues, "warn", "vUnknownKey", { where, key: k });
  }
}

function normalizeCard(c, idx, issues) {
  const where = name => c?._line ? t("vLineAt", { i: c._line, name: name || "?" }) : t("vCardAt", { i: idx + 1, name: name || "?" });
  if (typeof c === "string") c = { name: c };
  if (!c || typeof c !== "object" || Array.isArray(c)) { issue(issues, "error", "vCardNotObj", { where: where() }); return null; }
  const name = String(pick(c, ...K.name) ?? "").trim();
  if (!name) { issue(issues, "error", "vNoName", { where: where() }); return null; }
  const w = where(name);
  unknownKeys(c, CARD_KEYS, w, issues);

  const hRaw = pick(c, ...K.have), qRaw = pick(c, ...K.qty);
  let have = toInt(hRaw), qty = toInt(qRaw);
  if (Number.isNaN(have)) { issue(issues, "warn", "vNotNumber", { where: w, field: t("fHaveW"), v: hRaw, d: 0 }); have = 0; }
  have = have ?? 0;
  if (Number.isNaN(qty)) { qty = Math.max(1, have); issue(issues, "warn", "vNotNumber", { where: w, field: t("fNeedW"), v: qRaw, d: qty }); }
  if (qty === 0) { issue(issues, "warn", "vZeroNeed", { where: w }); qty = 1; }
  qty = qty ?? Math.max(1, have);
  if (qty > 60) { issue(issues, "warn", "vNeed60", { where: w }); qty = 60; }
  if (have > qty) { issue(issues, "warn", "vHaveMore", { where: w, h: have, q: qty }); have = qty; }

  const catRaw = pick(c, ...K.cat);
  if (catRaw != null && !CAT_WORDS[normKey(catRaw)]) issue(issues, "info", "vBadCat", { where: w, v: catRaw });
  let price = pick(c, ...K.price);
  if (price != null && (isNaN(+price) || +price < 0)) { issue(issues, "warn", "vBadPrice", { where: w, v: price }); price = null; }

  const num = String(pick(c, ...K.number) ?? "");   // "039/064": el total ayuda a saber de qué expansión es
  return cleanCard({
    uid: uid(), id: c.id ?? null, name,
    set: String(pick(c, ...K.set) ?? ""),
    number: num.replace(/\/.*$/, "").replace(/^#/, "").trim(),
    setTotal: c.setTotal ?? null, category: CAT_WORDS[normKey(catRaw ?? "")] || "pokemon", basicEnergy: !!c.basicEnergy,
    qty, have, image: c.image ?? null,
    note: String(pick(c, ...K.note) ?? ""),
    ...(price != null ? { manualPrice: +price } : {}),
    ...(c.price && typeof c.price === "object" ? { price: c.price } : {}),
    _w: w, _line: c._line, _loose: c._loose, _total: +(num.match(/\/\s*(\d+)\s*$/)?.[1] ?? 0) || null,
  });
}

function noCardsIssue(obj, issues) {
  const guess = Object.keys(obj).find(k => ["cartas", "cards"].includes(suggestKey(k)) && !K.cards.includes(normKey(k)));
  if (guess) issue(issues, "error", "vNoCardsGuess", { key: guess, s: suggestKey(guess) });
  else issue(issues, "error", "vNoCards", { keys: Object.keys(obj).join(", ") || "—" });
}

function normalizeDeck(d, fallbackName, issues = []) {
  if (!d || typeof d !== "object" || Array.isArray(d)) { issue(issues, "error", "vDeckNotObj"); return null; }
  unknownKeys(d, DECK_KEYS, t("vDeck"), issues);
  let name = String(pick(d, ...K.deckName) ?? "").trim();
  if (!name) { name = fallbackName || t("importedName"); issue(issues, "info", "vNoDeckName", { name }); }
  const raw = pick(d, ...K.cards);
  let list = [];
  if (raw == null) noCardsIssue(d, issues);
  else if (!Array.isArray(raw)) issue(issues, "error", "vCardsNotList");
  else if (!raw.length) issue(issues, "error", "vEmpty");
  else list = raw;
  const cards = list.map((c, i) => normalizeCard(c, i, issues)).filter(Boolean);
  return { id: text(d.id) || slug(name) + "-" + uid().slice(0, 4), name, notes: String(pick(d, ...K.deckNotes) ?? ""),
    createdAt: text(d.createdAt) || new Date().toISOString(), updatedAt: new Date().toISOString(), cards };
}

// Saca la lista de mazos de lo que venga en el JSON
function decksFrom(parsed, issues) {
  if (Array.isArray(parsed)) {
    if (!parsed.length) { issue(issues, "error", "vEmpty"); return []; }
    if (parsed.every(x => x && typeof x === "object" && !Array.isArray(x) && pick(x, ...K.cards) != null)) return parsed;
    return [{ cards: parsed }];              // una lista de cartas sueltas
  }
  if (!parsed || typeof parsed !== "object") { issue(issues, "error", "vNotObject"); return []; }
  const decks = pick(parsed, ...K.decks);
  if (decks != null) {
    if (!Array.isArray(decks)) { issue(issues, "error", "vDecksNotList"); return []; }
    if (!decks.length) { issue(issues, "error", "vEmpty"); return []; }
    return decks;
  }
  if (pick(parsed, ...K.cards) == null) { noCardsIssue(parsed, issues); return []; }
  return [parsed];
}

// JSON.parse que perdona los errores más comunes y, si no puede, dice dónde está el problema
function parseJsonFriendly(raw) {
  let strictErr;
  try { return { data: JSON.parse(raw), fixes: [] }; } catch (e) { strictErr = e; }
  let s = raw.replace(/[‘’]/g, "'");
  const fixes = [];
  const rep = (re, by, key) => { const n = s.replace(re, by); if (n !== s) { s = n; fixes.push(t(key)); } };
  rep(/[“”„]/g, '"', "fixQuotes");
  rep(/,(\s*[}\]])/g, "$1", "fixTrailing");
  rep(/([}\]"\d]|true|false|null)([ \t]*\r?\n\s*)(["{[])/g, "$1,$2$3", "fixMissingComma");
  rep(/}(\s*){/g, "},$1{", "fixMissingComma");
  rep(/([{,]\s*)([A-Za-zÀ-ÿ_][\wÀ-ÿ]*)(\s*):/g, '$1"$2"$3:', "fixKeys");
  if (fixes.length) try { return { data: JSON.parse(s), fixes: [...new Set(fixes)] }; } catch {}
  return { error: describeJsonError(raw, strictErr) };
}

function describeJsonError(raw, err) {
  const msg = String(err && err.message || "");
  let pos = null, line, col;
  const lc = msg.match(/line (\d+) column (\d+)/i), p = msg.match(/position (\d+)/i);
  if (p) pos = +p[1];
  else if (lc) { line = +lc[1]; col = +lc[2]; pos = raw.split("\n").slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0) + col - 1; }
  const ended = /end of (json|data)|unexpected end|unterminated/i.test(msg) || (pos != null && pos >= raw.trimEnd().length);
  if (pos == null && !ended) return { hint: t("hGeneric") };
  if (pos == null || pos > raw.length) pos = raw.length;
  const before = raw.slice(0, pos);
  line = before.split("\n").length; col = pos - before.lastIndexOf("\n");
  const ch = raw[pos], prev = before.trimEnd().slice(-1);
  let hint = t("hGeneric");
  if (ended) hint = t("hEnd");
  else if ((ch === "}" || ch === "]") && prev === ",") hint = t("hTrailing");
  else if (ch === "'") hint = t("hSingleQuote");
  else if (/[A-Za-zÀ-ÿ]/.test(ch || "") && (prev === "{" || prev === ",")) hint = t("hNoQuotes");
  else if (/["{[\d]/.test(ch || "") && /["}\]\de]/.test(prev)) hint = t("hMissingComma");
  else if (ch === "“" || ch === "”") hint = t("fixQuotes");
  return { line, col, pos, hint, code: raw.split("\n")[line - 1] ?? "" };
}

// Muestra un error en el paso 1 y no avanza
function showImportError(title, lines = [], code, help = "") {
  const box = $("#importError");
  box.innerHTML = `<b>✖ ${esc(title)}</b>${lines.map(l => `<p>${esc(l)}</p>`).join("")}` +
    (code ? `<pre>${esc(code.line)} │ ${esc(code.text)}\n${" ".repeat(String(code.line).length + 3 + Math.max(0, code.col - 1))}^</pre>` : "") +
    (help ? `<p class="muted">${esc(help)}</p>` : "");
  box.hidden = false;
}
const clearImportError = () => { const b = $("#importError"); b.hidden = true; b.innerHTML = ""; };

/* ---------- expansiones escritas a mano ---------- */
const plain = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const setsByCode = s => (window.SIGLAS[s.trim().toUpperCase()] || "").split(" ").filter(Boolean);
const setsByName = s => { const n = plain(s); return n ? Object.keys(sets?.map || {}).filter(id => !sets.map[id].pocket && (plain(sets.map[id].name) === n || plain(sets.map[id].es || "") === n)) : []; };
// "SFA", "Shrouded Fable" o solo "Shrouded" → ids de las expansiones que pueden ser
function resolveSet(s) {
  if (!s) return [];
  const sure = [...setsByName(s), ...setsByCode(s)], n = plain(s);
  if (sure.length) return sure;
  return Object.keys(sets?.map || {}).filter(id => {
    const x = plain(sets.map[id].name);
    return !sets.map[id].pocket && (id.toLowerCase() === s.trim().toLowerCase() || (n.length >= 4 && x.includes(n)) || (x.length >= 6 && n.includes(x)));
  });
}

const NUM = "[A-Za-z]{0,4}\\d{1,3}[a-z]?";
const RE_FULL = new RegExp(`^(.*?)[\\s,(#-]*\\b(${NUM})\\s*/\\s*([A-Za-z]{0,4}\\d{1,3})\\b(.*)$`);
const RE_NUM_SET = new RegExp(`^(.+?)[\\s,]+#?(${NUM})[\\s,(-]+(.+?)\\)?$`);
const RE_NUM = new RegExp(`^(.+?)[\\s,]+#?(${NUM})$`);

// Pokémon TCG Live escribe "Basic {L} Energy"
const ENERGY = { G: "Grass", R: "Fire", W: "Water", L: "Lightning", P: "Psychic", F: "Fighting", D: "Darkness", M: "Metal", Y: "Fairy" };

// "Pecharunt ex 039/064 Shrouded Fable" → nombre, número y expansión. También "Ultra Ball MEG 131", "Mew ex 066" o "Nest Ball (Scarlet & Violet)"
function splitCard(text) {
  const [s, ...extra] = text.replace(/\{([GRWLPFDMY])\}/g, (_, k) => ENERGY[k]).split(/\s+·\s+/);
  let name = s, number = "", set = extra.find(x => !/^[✓✗$]/.test(x)) || "", m;
  const clean = x => x.replace(/\b(reverse|holofoil|holo|foil)\b/gi, "").replace(/^[\s,;:()\-–—]+|[\s,;:()\-–—]+$/g, "");
  if ((m = s.match(RE_FULL))) {
    name = m[1]; number = `${m[2]}/${m[3]}`;
    if (name.trim()) set = clean(m[4]) || set; else name = m[4];
  } else if ((m = s.match(RE_NUM_SET)) && resolveSet(m[3]).length) [, name, number, set] = m;
  else if ((m = s.match(RE_NUM))) [, name, number] = m;
  else if ((m = s.match(/^(.+?)(?:\s*\(([^()]+)\)|\s+[-–—]\s+(.+)|\s*,\s*(.+))$/)) && resolveSet(m[2] || m[3] || m[4]).length) { name = m[1]; set = m[2] || m[3] || m[4]; }
  name = name.replace(/[\s,;:\-–—]+$/, "").trim();
  // siglas antes del número, como las exporta Pokémon TCG Live ("EX" casi siempre es parte del nombre)
  if (!set && (m = name.match(/^(.+)\s+([A-Z0-9-]{2,7})$/)) && m[2] !== "EX" && (number || m[2].length > 2) && setsByCode(m[2]).length) { name = m[1]; set = m[2]; }
  return { name, number, set };
}

const RE_QTY = /^(?:(\d+)\s*\/\s*)?(\d+)\s*x?\s+(.+)$/i;
// Cantidad de una línea: "2 Mew ex", "1/2 Mew ex", "x2 Mew ex", "Mew ex x2", "tengo 3 Mew ex" o "dos Mew ex". weak = con letra, puede ser parte de un nombre
function lineQty(line) {
  let s = line, m, own = null;
  if ((m = s.match(/^(?:ya\s+)?(?:yo\s+)?(?:tengo|i\s+have|i\s+own|have)\s+(.+)$/i))) { own = true; s = m[1]; }
  else if ((m = s.match(/^(?:me\s+faltan?|necesito|quiero|i\s+need|need)\s+(.+)$/i))) { own = false; s = m[1]; }
  const out = (qty, have, text, weak = false) => ({ qty, have: own ? qty : have ?? 0, text: own != null ? text.replace(/^de\s+/i, "") : text, weak, has: true, saysHave: own != null || have != null });
  if ((m = s.match(RE_QTY))) return out(+m[2], m[1] != null ? +m[1] : null, m[3]);
  if ((m = s.match(/^[x×]\s*(\d{1,2})\s+(.+)$/i))) return out(+m[1], null, m[2]);
  if ((m = s.match(/^(.+?)[\s,]+\(?(?:[xX×](\d{1,2})|[x×]\s+(\d{1,2}))\)?$/))) return out(+(m[2] || m[3]), null, m[1]);   // "Charizard X 13" no es cantidad
  if ((m = s.match(/^(\p{L}+)\s+(.+)$/u)) && NUM_WORDS[normKey(m[1])] > 0) return out(NUM_WORDS[normKey(m[1])], null, m[2], true);
  return own != null ? out(1, null, s, true) : { qty: 1, have: 0, text: s, weak: false, has: false, saysHave: false };
}
const RE_TITLE_COUNT = /\s*\((?:\d+\/\d+(?: · [^()]*)?|\d+ \p{L}+)\)$/u;   // lo que Exportar pone junto al nombre: "(33/60 · Faltan 27)"
const isHeading = s => /^(pok[eé]mon|trainers?|entrenador(es)?|energ(y|ies|[ií]as?)|total)(?=[\s:(]|$).*:\s*\d*$/i.test(s)
  || /^(pok[eé]mon|trainers?|entrenador(es)?|energ(y|ies|[ií]as?)|total( cards)?)\s*(\(\d+\)|\d*)$/i.test(s)
  || /:\s*\$[\d.,]+$/.test(s);   // totales de la lista de compras

// Una carta por línea; la primera puede ser el nombre del mazo. "2 Mew ex 066/128" = necesitas 2, "1/2 Mew ex 066/128" = tienes 1 de 2
// Si la primera línea no trae cantidad ni número completo puede ser cualquiera de las dos cosas: firstAs dice cuál ("name" o "card")
function parseList(text, issues, firstAs) {
  const lines = text.split(/\r?\n/).map((s, i) => ({ i: i + 1, s: s.trim().replace(/^[-*•]\s+/, "") })).filter(l => l.s && !isHeading(l.s));
  let name = "";
  const first = lines[0]?.s;
  const unsure = !!first && !RE_TITLE_COUNT.test(first) && (!lineQty(first).has || lineQty(first).weak) && !RE_FULL.test(first);
  const anyQty = lines.slice(1).some(l => lineQty(l.s).has);
  const asName = !!first && (RE_TITLE_COUNT.test(first) || (unsure && (firstAs ? firstAs === "name" : !RE_NUM.test(first) || anyQty)));
  if (asName) {
    name = first.replace(RE_TITLE_COUNT, "").replace(/:$/, "").trim();
    lines.shift();
  }
  const cards = [];
  for (const { i, s } of lines) {
    const q = lineQty(s), c = splitCard(q.text);
    if (!c.name) { issue(issues, "warn", "vBadLine", { i, text: s.slice(0, 60) }); continue; }
    cards.push({ ...c, qty: q.qty, have: q.have, _line: i, _loose: (!q.has || q.weak) && !c.number ? s : null });   // _loose: quizá ni es una carta
  }
  return { name, cards, asName, anyQty, unsure: unsure ? first : null, saysHave: lines.some(l => lineQty(l.s).saysHave) };
}

// La misma carta dos veces: se juntan. Las que aún hay que elegir esperan hasta el final
function mergeRepeated(cards, skipPicks) {
  const seen = new Map(), out = [];
  for (const c of cards) {
    const k = c.id || `${c.name}|${c.number}`.toLowerCase(), m = seen.get(k);
    if (skipPicks && c._cands) { out.push(c); continue; }
    if (m) { m.qty = clamp(m.qty + c.qty, 1, 60); m.have = clamp(m.have + c.have, 0, m.qty); m._dup = (m._dup || 1) + 1; }
    else { seen.set(k, c); out.push(c); }
  }
  return out;
}

// Revisiones que solo se pueden hacer después de buscar las cartas
function checkDeck(d, issues) {
  d.cards = d.cards.filter(c => {
    if (!c._loose || !c._notFound || c._net) return true;
    issue(issues, "warn", "vBadLine", { i: c._line, text: c._loose.slice(0, 60) });
    return false;
  });
  for (const c of d.cards) {
    if (c._typo) issue(issues, "warn", "vTypo", { i: c._line || "?", a: c._typo[0], b: c._typo[1] });
    if (c._net) issue(issues, "warn", "vNetErr", { where: c._w });
    else if (c._notFound) issue(issues, "warn", "vNotFound", { where: c._w });
    else if (c._doubt) issue(issues, "warn", c._doubt, { where: c._w, set: c._set });
  }
  const out = mergeRepeated(d.cards, true);
  out.filter(c => c._dup).forEach(c => issue(issues, "info", "vDup", { name: c.name, n: c._dup }));
  d.cards = out;
  const total = out.reduce((a, c) => a + c.qty, 0);
  if (total > 60) issue(issues, "warn", "vOver60", { n: total });
  const byName = {};
  out.filter(c => !c.basicEnergy).forEach(c => { byName[c.name] = (byName[c.name] || 0) + c.qty; });
  Object.entries(byName).filter(([, n]) => n > 4).forEach(([name, n]) => issue(issues, "info", "vMax4", { name, n }));
}

let pendingIssues = [], globalIssues = [];

let importFile, importRun = 0;   // importRun: si se empieza otra lectura, la anterior se descarta
async function readImport(fileName, firstAs) {
  importFile = fileName;
  const run = ++importRun;
  clearImportError();
  const raw = $("#importText").value.trim();
  if (!raw) return showImportError(t("pasteFirst"));
  const base = fileName?.replace(/\.\w+$/, "");
  pending = []; pendingIssues = []; globalIssues = [];
  const looksJson = /^[[{“]/.test(raw);
  if (looksJson) {
    const r = parseJsonFriendly(raw);
    if (r.error) {
      const e = r.error;
      if (e.line) {
        const ta = $("#importText"); ta.focus(); ta.setSelectionRange(Math.max(0, e.pos - 1), Math.min(raw.length, e.pos + 1));
      }
      return showImportError(e.line ? t("jsonErrTitle", { line: e.line, col: e.col }) : t("jsonErrTitleNoPos"), [e.hint], e.line ? { line: e.line, col: e.col, text: e.code } : null, t("jsonErrHelp"));
    }
    if (r.fixes.length) issue(globalIssues, "info", "fixedNote", { list: r.fixes.join("; ") });
    const decks = decksFrom(r.data, globalIssues);
    if (!decks.length) return showImportError(t("importNone"), globalIssues.map(x => x.text), null, t("jsonErrHelp"));
    decks.forEach((d, i) => {
      const iss = [];
      const nd = normalizeDeck(d, decks.length > 1 ? `${base || t("importedName")} ${i + 1}` : base, iss);
      pending.push(nd || { id: uid(), name: t("vDeckN", { i: i + 1 }), notes: "", cards: [] });
      pendingIssues.push(iss);
    });
  } else {
    const iss = [];
    await setsReady;
    if (run !== importRun) return;
    let list = parseList(raw, iss, firstAs), isCard = !!firstAs;
    if (list.unsure && !firstAs) {   // ¿nombre del mazo o carta? Se busca; si es una carta y nadie puso cantidades, se toma como carta
      const n = splitCard(lineQty(list.unsure).text).name;
      isCard = (await apiSearch(n, null).catch(() => [])).some(x => plain(x.name) === plain(energyName(n)));
      if (run !== importRun) return;
      const asName = !isCard || (list.asName && list.anyQty);
      if (asName !== list.asName) { iss.length = 0; list = parseList(raw, iss, asName ? "name" : "card"); }
    }
    if (!list.cards.length) { $("#importStep1").hidden = false; $("#importStep2").hidden = true; return showImportError(t("badList"), iss.slice(0, 5).map(x => x.text)); }
    pending = [normalizeDeck({ name: list.name || base || t("importedName"), cards: list.cards }, null, iss)];
    pending[0]._first = list.unsure && isCard ? { text: list.unsure, asName: list.asName } : null;
    pending[0]._ask = !list.saysHave;
    pendingIssues = [iss];
  }
  const todo = pending.flatMap(d => d.cards).filter(c => !c.id || !c.image);
  if (todo.length) {
    showPreview(true);
    let i = 0;
    const cap = $("#importPreview").querySelector(".cap");
    await completeCards(todo, () => { i++; if (run === importRun) Captura.progress(cap, i / todo.length, t("lookingUpN", { i, n: todo.length })); });
    if (run !== importRun) return;
    const ok = todo.some(c => !c._net);
    await Captura.finish(cap, ok, t(ok ? "caught" : "fled"));
    if (run !== importRun) return;
  }
  pending.forEach((d, i) => { if (d.cards.length) checkDeck(d, pendingIssues[i]); else if (!pendingIssues[i].some(x => x.level === "error")) issue(pendingIssues[i], "error", "vNoValidCards"); });
  showPreview();
}

function fillCard(c, det) {
  const f = cardFromDetail(det);
  Object.assign(c, { id: f.id, name: f.name, set: f.set, number: f.number, setTotal: f.setTotal, category: f.category, basicEnergy: f.basicEnergy, image: f.image, price: c.price || f.price });
}

// Cartas que pueden ser la que escribió la persona, la más probable primero. Si algo no cuadra lo anota en c._doubt
async function findCard(c) {
  c.name = energyName(c.name);
  const narrow = (list, ok) => { const l = list.filter(ok); return l.length ? l : null; };
  let num = c.number || null, list = await apiSearch(c.name, num);
  if (!list.length) {
    // la expansión pegada al nombre ("Nest Ball Scarlet & Violet") o en lugar del número ("Mew ex 151")
    const w = c.name.split(/\s+/);
    const at = w.findIndex((_, i) => i && setsByName(w.slice(i).join(" ")).length);
    if (at > 0) { c.set = c.set || w.slice(at).join(" "); c.name = w.slice(0, at).join(" "); list = await apiSearch(c.name, num); }
    else if (num && !c._total && setsByName(num).length) { c.set = num; num = null; list = await apiSearch(c.name, null); }
  }
  if (!list.length && num) {
    list = await apiSearch(c.name, null);
    if (list.length) c._doubt = "vNumMiss";
  }
  if (!list.length) {   // error de dedo: "charizrd"
    const like = (await suggestNames(c.name))[0];
    if (like) {
      list = await apiSearch(like, num);
      if (!list.length && num) { list = await apiSearch(like, null); if (list.length) c._doubt = "vNumMiss"; }
      if (list.length) { c._typo = [c.name, like]; c.name = energyName(like); }
    }
  }
  const key = s => plain(s).replace(/^basic(?=.*energy)/, "");
  list = narrow(list, x => key(x.name) === key(c.name)) || list;
  if (c._total && !c._doubt && list.some(x => setInfo(x.id).total)) {
    const l = narrow(list, x => setInfo(x.id).total === c._total);
    if (l) list = l; else if (list.length) c._doubt = "vNumMiss";
  }
  if (c.set && Object.keys(sets?.map || {}).length) {
    const ids = resolveSet(c.set), l = narrow(list, x => ids.includes(setIdOf(x.id)));
    c._set = c.set;
    if (l) list = l; else if (list.length) c._doubt = c._doubt || (ids.length ? "vSetMiss" : "vSetUnknown");
  }
  return isBasicEnergy(c.name) ? list : list.sort((a, b) => !!b.image - !!a.image);   // mejor proponer una que tenga foto
}

// Las Energías básicas sirven igual: se toma la más barata de las recientes
async function cheapest(list) {
  const ds = (await Promise.all(list.filter(x => !x.id.startsWith("tk-")).slice(0, 12).map(x => cardDetail(x.id).catch(() => null)))).filter(Boolean);
  const priced = ds.map(d => ({ d, p: unitPrice({ price: priceFromDetail(d) }) })).filter(x => x.p != null).sort((a, b) => a.p - b.p);
  return priced[0]?.d || ds[0] || cardDetail(list[0].id);
}

// Completa solo lo que falta (set, tipo, foto, precio) buscando cada carta en TCGdex
async function completeCards(cards, onStep) {
  await setsReady;
  await pool(cards, 4, async c => {
    try {
      let det = null;
      if (c.id) det = await cardDetail(c.id);
      else {
        const list = await findCard(c);
        if (list.length > 1 && isBasicEnergy(list[0].name)) det = await cheapest(list);
        else if (list[0]) { det = await cardDetail(list[0].id); if (list.length > 1) c._cands = list; }
      }
      c._notFound = !det;
      if (det) fillCard(c, det);
      else if (basicByName(c.name)) { c.category = "energy"; c.basicEnergy = true; }
    } catch { c._net = true; }
    onStep();
  });
}

const miniImg = c => c.image ? `<img class="tiny" loading="lazy" src="${esc(c.image)}/low.webp" alt="">` : `<span class="tiny"></span>`;

const impPrice = (c, n) => { const p = unitPrice(c); return p == null ? "" : `<span class="p">${fmt(p * n)}</span>`; };
function importPills(d) {
  const s = deckStats(d), unresolved = d.cards.filter(c => !c.id).length;
  return `<span class="pill">${t("pCards", { n: s.need })}</span><span class="pill">${t("pHave", { n: s.have })}</span><span class="pill">${t("pMiss", { n: s.miss })}</span>
        ${s.miss$ ? `<span class="pill">${t("pCost", { m: fmt(s.miss$) })}</span>` : ""}
        ${unresolved ? `<span class="pill" title="${esc(t("pUnresolvedTitle"))}">${t("pUnresolved", { n: unresolved })}</span>` : ""}`;
}
// Vuelve a pintar cuentas y columnas de un mazo sin perder lo demás
function refreshImport(box, d) {
  box.querySelector(".imp-pills").innerHTML = importPills(d);
  box.querySelector(".imp-cols").innerHTML = importCols(d);
}
// Precio debajo de cada foto, solo de las que se alcanzan a ver
const pickPrices = new IntersectionObserver(es => es.filter(e => e.isIntersecting).forEach(async ({ target }) => {
  pickPrices.unobserve(target);
  try { const p = unitPrice({ price: priceFromDetail(await cardDetail(target.dataset.pick)) }); target.querySelector(".p").textContent = p == null ? t("noPrice") : fmt(p); } catch {}
}));
const importCols = d => {
  const got = d.cards.filter(c => c.have > 0), miss = d.cards.filter(c => c.have < c.qty);
  const need = d.cards.reduce((a, c) => a + c.qty, 0), have = d.cards.reduce((a, c) => a + Math.min(c.have, c.qty), 0);
  return `<div class="got"><h4>${t("gotTitle", { n: have })}</h4><ul>${got.map(c => `<li>${miniImg(c)}${Math.min(c.have, c.qty)} × ${esc(cardLabel(c.name))} ${esc(numLabel(c))}${impPrice(c, Math.min(c.have, c.qty))}</li>`).join("") || `<li>${t("nothingYet")}</li>`}</ul></div>
        <div class="miss"><h4>${t("missTitle", { n: need - have })}</h4><ul>${miss.map(c => `<li>${miniImg(c)}${c.qty - Math.min(c.have, c.qty)} × ${esc(cardLabel(c.name))} ${esc(numLabel(c))}${impPrice(c, missOf(c))}</li>`).join("") || `<li>${t("nothing")}</li>`}</ul></div>`;
};

// Cuando varias cartas pueden ser la de la lista, se muestran las fotos para elegir
const MAX_PICKS = 60;
function importPicks(d, i) {
  const cs = d.cards.filter(c => c._cands);
  if (!cs.length) return "";
  return `<details class="picks" open><summary>${t("pickTitle", { n: cs.length })}</summary><p>${t("pickHint")}</p>${cs.map(c => {
    const list = c._cands.slice(0, MAX_PICKS), mixed = list.some(x => x.name !== list[0].name);
    return `<div class="which" data-deck="${i}" data-uid="${c.uid}"><b>${c.qty} × ${esc(c.name)}</b> <small>${t("pickN", { n: c._cands.length })}${c._cands.length > MAX_PICKS ? " · " + t("pickMax", { n: MAX_PICKS }) : ""}</small>
      <div class="pick-row">${list.map(x => {
        const si = setInfo(x.id), nl = numLabel({ number: x.localId, setTotal: si.total });
        return `<button type="button" class="pick-opt" data-pick="${esc(x.id)}" aria-pressed="${x.id === c.id}" aria-label="${esc(`${x.name} ${nl} ${si.name || ""}`)}">
          <span class="img">${x.image ? `<img loading="lazy" src="${esc(x.image)}/low.webp" alt="">` : t("noPhoto")}</span>
          ${mixed ? `<b>${esc(x.name)}</b>` : ""}<b>${esc(nl)}</b>${setTag(x.id, "", true)}<span class="p">…</span></button>`;
      }).join("")}</div></div>`;
  }).join("")}</details>`;
}
$("#importPreview").addEventListener("click", e => {
  const first = e.target.closest("[data-first]");
  if (first) return readImport(importFile, first.dataset.first);
  const own = e.target.closest("[data-own]"); if (!own) return;   // "ya las tengo" / "me faltan", para toda la lista
  const box = own.parentElement, d = pending[+box.dataset.ownDeck];
  d.cards.forEach(c => { c.have = own.dataset.own === "1" ? c.qty : 0; });
  box.querySelectorAll("[data-own]").forEach(b => b.classList.toggle("on", b === own));
  refreshImport(box.closest(".imp-deck"), d);
});
$("#importPreview").addEventListener("click", async e => {
  const b = e.target.closest("[data-pick]"); if (!b) return;
  const box = b.closest(".which"), d = pending[+box.dataset.deck], c = d?.cards.find(x => x.uid === box.dataset.uid), id = b.dataset.pick;
  if (!c) return;
  const mark = () => box.querySelectorAll("[data-pick]").forEach(x => x.setAttribute("aria-pressed", x.dataset.pick === (c._pick || c.id)));
  c._pick = id; mark();
  $("#importApply").disabled = true;
  try {
    const det = await cardDetail(id);
    if (c._pick === id) { delete c.price; fillCard(c, det); }
  } catch { if (c._pick === id) toast(t("pickErr")); }
  if (c._pick !== id) return;
  delete c._pick; mark();
  refreshImport(box.closest(".imp-deck"), d);
  $("#importApply").disabled = pending.some(x => x.cards.some(y => y._pick));
});

function showPreview(loading) {
  $("#importStep1").hidden = true; $("#importStep2").hidden = false;
  $("#importApply").disabled = !!loading;
  if (loading) { $("#importPreview").innerHTML = Captura.html(t("lookingUp")); return; }
  const issuesHtml = (list, cls = "") => {
    if (!list.length) return "";
    const hasErr = list.some(x => x.level === "error"), hasWarn = list.some(x => x.level === "warn");
    const icon = { error: "✖", warn: "⚠", info: "ℹ" };
    return `<details class="imp-issues ${hasErr ? "err" : hasWarn ? "" : "info"} ${cls}" ${hasErr || hasWarn || list.length <= 3 ? "open" : ""}>
      <summary>${hasErr ? "✖" : hasWarn ? "⚠" : "ℹ"} ${t("issuesSum", { n: list.length })}</summary>
      <ul>${list.map(x => `<li class="${x.level}"><span>${icon[x.level]}</span> ${esc(x.text)}</li>`).join("")}</ul></details>`;
  };
  $("#importPreview").innerHTML = `<p class="hint" style="margin:0">${t("previewHint")}</p>` + issuesHtml(globalIssues, "global") + pending.map((d, i) => {
    const iss = pendingIssues[i] || [];
    const exists = db.decks.find(x => x.id === d.id || x.name.toLowerCase() === d.name.toLowerCase());
    const need = d.cards.reduce((a, c) => a + c.qty, 0);
    // tus mazos: se puede agregar solo si no pasa de 60 cartas; los demás se muestran apagados con el motivo
    const mine = db.decks.filter(x => !isExample(x)).map(x => ({ x, n: x.cards.reduce((a, c) => a + c.qty, 0) }));
    const fits = mine.filter(o => o.n + need <= 60), noFit = mine.filter(o => o.n + need > 60);
    return `<article class="imp-deck">
      <header>
        <b>${esc(d.name)}</b>
        <span class="imp-pills">${importPills(d)}</span>
        <span class="grow"></span>
        ${!d.cards.length ? `<span class="pill bad">${t("cantImport")}</span>` : `<select data-imp="${i}">
          <option value="new">${t("addNew")}</option>
          ${mine.length ? `<optgroup label="${esc(t("mergeGroup"))}">${fits.map(o => `<option value="merge:${esc(o.x.id)}">${esc(t("mergeInto", { name: o.x.name, a: o.n, b: need, c: o.n + need }))}</option>`).join("")}${noFit.map(o => `<option disabled>${esc(t("noFit", { name: o.x.name, a: o.n, b: need, c: o.n + need }))}</option>`).join("")}</optgroup>` : ""}
          ${exists ? `<optgroup label="${esc(t("replaceGroup"))}"><option value="replace:${esc(exists.id)}">${esc(t("replaceMine", { name: exists.name }))}</option></optgroup>` : ""}
        </select>`}
      </header>
      ${d._first ? `<p class="imp-ask">${esc(t(d._first.asName ? "firstName" : "firstCard", { text: d._first.text }))} <button type="button" class="btn sm" data-first="${d._first.asName ? "card" : "name"}">${t(d._first.asName ? "firstToCard" : "firstToName")}</button></p>` : ""}
      ${d._ask && d.cards.length ? `<div class="imp-ask" data-own-deck="${i}">${t("ownQ")} <button type="button" class="btn sm" data-own="1">${t("ownYes")}</button><button type="button" class="btn sm on" data-own="0">${t("ownNo")}</button></div>` : ""}
      ${noFit.length && d.cards.length ? `<p class="hint fit-hint">${esc(t("noFitHint", { names: noFit.map(o => `“${o.x.name}” (${o.n})`).join(", "), b: need }))}</p>` : ""}
      ${issuesHtml(iss)}
      ${importPicks(d, i)}
      ${d.cards.length ? `<div class="imp-cols">${importCols(d)}</div>` : ""}
    </article>`;
  }).join("");
  $("#importPreview").querySelectorAll("[data-pick]").forEach(b => pickPrices.observe(b));
  $("#importApply").disabled = !pending.some(d => d.cards.length);
}

// Junta las cartas en un mazo: si la carta ya está, suma cuántas necesitas y cuántas tienes
function mergeInto(target, d) {
  const key = c => c.id || `${c.name}|${c.number}`.toLowerCase();
  for (const c of d.cards) {
    const m = target.cards.find(x => key(x) === key(c));
    if (m) { m.qty = clamp(m.qty + c.qty, 1, 60); m.have = clamp(Math.min(m.have, m.qty) + Math.min(c.have, c.qty), 0, m.qty); }
    else target.cards.push({ ...c, uid: uid() });
  }
  if (d.notes && !target.notes) target.notes = d.notes;
  touch(target);
}

$("#importApply").onclick = () => {
  let added = 0, replaced = 0, merged = 0; const msgs = [];
  $("#importPreview").querySelectorAll("[data-imp]").forEach(sel => {
    const d = pending[+sel.dataset.imp], v = sel.value;
    d.cards = mergeRepeated(d.cards);
    delete d._first; delete d._ask;
    d.cards.forEach(c => Object.keys(c).filter(k => k.startsWith("_")).forEach(k => delete c[k]));
    if (v.startsWith("merge:")) {
      const target = db.decks.find(x => x.id === v.slice(6));
      if (target) { mergeInto(target, d); ui.current = target.id; merged++; msgs.push(t("impMerged", { name: target.name })); return; }
    }
    if (v.startsWith("replace:")) {
      const id = v.slice(8), k = db.decks.findIndex(x => x.id === id);
      d.id = id; db.decks[k] = d; replaced++; msgs.push(t("impReplaced", { name: d.name }));
    } else {
      if (db.decks.some(x => x.id === d.id)) d.id = slug(d.name) + "-" + uid().slice(0, 4);
      db.decks.push(d); added++; msgs.push(t("impNew", { name: d.name }));
    }
    ui.current = d.id;
  });
  ui.view = "deck"; ui.filter = "all"; save(); render();
  $("#dlgImport").close();
  toast(msgs.join(" · "), 3500);
  refreshPrices(false);
};

/* ---------- exportar ---------- */
$("#btnExport").onclick = () => download(`mis-mazos-${today()}.json`, exportData(db.decks));
$("#btnPrices").onclick = async () => {
  $("#btnPrices").disabled = true;
  Captura.start(true, t("rateLoading"), t("catchHide"));
  await loadRates(true);
  refreshPrices(true);
};

/* ---------- guardado automático en un archivo (Chrome / Edge de computadora) ---------- */
const FS_OK = "showSaveFilePicker" in window;
$("#btnFile").hidden = !FS_OK;
let fileHandle = null, fileOk = false;

function idb(mode, fn) {
  return new Promise((res, rej) => {
    const r = indexedDB.open("mis-mazos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction("kv", mode), st = tx.objectStore("kv");
      const q = fn(st);
      tx.oncomplete = () => res(q?.result);
      tx.onerror = () => rej(tx.error);
    };
  });
}
async function restoreHandle() {
  if (!FS_OK) return;
  try {
    fileHandle = await idb("readonly", st => st.get("file")) || null;
    if (fileHandle) fileOk = (await fileHandle.queryPermission({ mode: "readwrite" })) === "granted";
  } catch { fileHandle = null; }
  showSaveState();
}
async function writeLinkedFile() {
  if (!fileHandle || !fileOk) return;
  try {
    const w = await fileHandle.createWritable();
    await w.write(JSON.stringify(exportData(db.decks), null, 2));
    await w.close();
    showSaveState(true);
  } catch (e) { fileOk = false; showSaveState(); console.warn(e); }
}
function showSaveState(justWrote) {
  const el = $("#saveState");
  if (fileHandle && fileOk) el.textContent = t("saving", { name: fileHandle.name }) + (justWrote ? t("savedAt", { time: new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) }) : "");
  else if (fileHandle) el.textContent = t("disconnected", { name: fileHandle.name });
  else el.textContent = t("savedLocal");
}
$("#btnFile").onclick = async () => {
  if (fileHandle && !fileOk) {
    fileOk = (await fileHandle.requestPermission({ mode: "readwrite" })) === "granted";
    if (fileOk) { await writeLinkedFile(); toast(t("fileReconnected")); }
    return showSaveState();
  }
  const choice = await ask({
    title: t("fileTitle"),
    text: (fileHandle ? t("fileNow", { name: fileHandle.name }) : "") + t("fileText"),
    buttons: [
      ...(fileHandle ? [{ label: t("fileStop"), value: "3", cls: "ghost" }] : []),
      { label: t("fileOpen"), value: "2" },
      { label: t("fileCreate"), value: "1", cls: "primary" },
    ],
  });
  try {
    if (choice === "1") {
      fileHandle = await showSaveFilePicker({ suggestedName: "mis-mazos.json", types: [{ description: "JSON", accept: { "application/json": [".json"] } }] });
      fileOk = true; await idb("readwrite", st => st.put(fileHandle, "file")); await writeLinkedFile();
      toast(t("fileLinked", { name: fileHandle.name }));
    } else if (choice === "2") {
      const [h] = await showOpenFilePicker({ types: [{ description: "JSON", accept: { "application/json": [".json"] } }] });
      const text = await (await h.getFile()).text();
      const data = JSON.parse(text);
      if (!Array.isArray(data.decks)) throw new Error(t("noDecksFile"));
      const decks = data.decks.map(d => normalizeDeck(d)).filter(Boolean);   // primero se lee todo; el archivo se liga solo si salió bien
      if (data.decks.length && !decks.length) throw new Error(t("noDecksFile"));
      if (!await askConfirm(t("loadQ", { name: h.name }), t("loadText", { n: decks.length }), t("load"))) return;
      db.decks = parseDb(JSON.stringify({ decks })).decks; ui.current = db.decks[0]?.id || null; ui.view = "deck";
      fileHandle = h;
      fileOk = (await h.requestPermission({ mode: "readwrite" })) === "granted";
      await idb("readwrite", st => st.put(h, "file"));
      save(); render(); refreshPrices(false);
      toast(t("loadedFrom", { name: h.name }));
    } else if (choice === "3" && fileHandle) {
      fileHandle = null; fileOk = false; await idb("readwrite", st => st.delete("file")); toast(t("fileUnlinked"));
    }
  } catch (e) { if (e.name !== "AbortError") notify(t("failed"), e.message); }
  showSaveState();
};

/* ---------- arranque ---------- */
applyStatic();
Captura.splash($("#splash"), t("splash"));
load();
render();
showRate();
const setsReady = loadSets();
setsReady.then(renderAuto);   // ya con símbolo y siglas de cada expansión
showSaveState();
restoreHandle();
loadRates().then(() => { renderAuto(); refreshPrices(false); });
showAlerts();
window.addEventListener("storage", e => { if (e.key === KEY) syncTabs(); });
window.addEventListener("pageshow", syncTabs);
document.addEventListener("visibilitychange", () => { if (!document.hidden) syncTabs(); });   // en celular las pestañas se congelan y no se enteran antes
