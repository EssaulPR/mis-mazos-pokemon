// Revisa una copia o un JSON: campos mal escritos, números raros y errores de formato
"use strict";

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
const DECK_KEYS = new Set([...K.deckName, ...K.deckNotes, ...K.cards, "id", "createdat", "updatedat", "cover"]);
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
    createdAt: text(d.createdAt) || new Date().toISOString(), updatedAt: new Date().toISOString(), ...(isCover(d.cover) ? { cover: d.cover } : {}), cards };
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
