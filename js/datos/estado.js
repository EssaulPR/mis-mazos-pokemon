// Los mazos (db) y lo que se está viendo (ui): abrir, guardar, limpiar datos raros y juntar cambios de dos pestañas
"use strict";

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
const isCover = v => typeof v === "string" && /^https:\/\/assets\.tcgdex\.net\/[\w./-]+$/.test(v);
function cleanDeck(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  d.name = text(d.name).trim() || t("importedName");
  d.id = text(d.id) || slug(d.name) + "-" + uid().slice(0, 4);
  d.notes = text(d.notes);
  if (!isCover(d.cover)) delete d.cover;   // opcional: la imagen elegida; sin ella se usa una automática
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

// Avisos para la pantalla; los llena js/arranque.js. Así este archivo no depende de ella
const onState = { saved() {}, pulled() {}, deckGone() {} };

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
    ui.current = null;
    onState.deckGone();
  }
  ui.current ||= db.decks[0]?.id || null;
  return true;
}
function syncTabs() { if (pull()) onState.pulled(); }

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

let unsaved = null;   // unsaved: lo que no se pudo guardar; mientras tanto se muestra un aviso
function save() {
  if (pull()) onState.pulled();
  db.current = ui.current;
  const raw = JSON.stringify(db);
  if (store.set(KEY, raw)) { synced = { raw, base: raw }; unsaved = null; } else unsaved = raw;
  onState.saved();
}

const deck = () => db.decks.find(d => d.id === ui.current) || null;
const touch = d => { d.updatedAt = new Date().toISOString(); };
