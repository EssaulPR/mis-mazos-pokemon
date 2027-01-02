// Lo que se pide a internet: tipo de cambio, precios, expansiones y búsqueda de cartas
"use strict";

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
