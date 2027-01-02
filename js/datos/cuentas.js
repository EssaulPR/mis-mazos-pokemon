// Cuentas de un mazo y de la lista de compras, y los textos que se copian o exportan
"use strict";

// Imagen del mazo: la elegida o, si no hay, un Pokémon especial (ex, Mega…), otro Pokémon o cualquier carta con foto
function deckCover(d) {
  if (d.cover) return d.cover;
  const cs = d.cards.filter(c => isCover(c.image)), pk = cs.filter(c => c.category === "pokemon");
  return (pk.find(c => !isSpecial(c.name, "normal")) || pk[0] || cs[0])?.image || null;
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

// Lo mismo que se ve con los botones Todas / Me faltan / Ya tengo (también lo usa Exportar)
const filterCards = (d, f) => d.cards.filter(c => f === "all" || (f === "miss" ? c.have < c.qty : c.have >= c.qty));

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

// La lista como la escribe Pokémon TCG Live: "4 Ultra Ball MEG 131", siempre en inglés. Junto a cada título va cuántas cartas distintas hay
const LIVE_TITLE = { pokemon: "Pokémon", trainer: "Trainer", energy: "Energy" };
function liveCode(setId) {
  const codes = Object.keys(window.SIGLAS).filter(k => window.SIGLAS[k].split(" ").includes(setId));
  return codes.find(k => k.startsWith("PR-")) || codes[0] || "";   // las promos llevan "PR-SV"
}
function liveLine(c) {
  const kind = c.basicEnergy && Object.keys(ENERGY).find(k => energyName(c.name) === `${ENERGY[k]} Energy`);
  const code = c.id && c.number ? liveCode(setIdOf(c.id)) : "";
  return { text: [c.qty, kind ? `Basic {${kind}} Energy` : c.name, code && `${code} ${c.number.replace(/^0+(?=\d)/, "")}`].filter(Boolean).join(" "), ok: !!code };
}
// unsure: cartas sin siglas o sin número, que Live quizá no reconozca
function liveDeck(d) {
  const blocks = CAT_ORDER.map(k => [k, d.cards.filter(c => c.category === k)]).filter(([, cs]) => cs.length)
    .map(([k, cs]) => [`${LIVE_TITLE[k]}: ${cs.length}`, ...cs.map(c => liveLine(c).text)].join("\n"));
  return { text: [...blocks, `Total Cards: ${d.cards.reduce((a, c) => a + c.qty, 0)}`].join("\n\n"), unsure: d.cards.filter(c => !liveLine(c).ok).map(c => c.name) };
}
