// Lee una lista escrita por una persona: "2 Mew ex 066/128"
"use strict";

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
