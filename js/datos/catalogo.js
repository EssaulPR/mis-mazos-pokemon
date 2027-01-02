// Catálogo de todas las cartas (js/cartas.json) y las clases y tipos para filtrarlas
"use strict";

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
const MARKS = "HIJKLM";   // letras de regulación que puede traer una expansión que aún no está en cartas.json
let catalogReady, catalog = null;   // catalog: { list, ids, kind: Map(carta → letra y tipos), mark: Map(carta → letra de regulación), marks: letras que hay, de la más nueva a la más vieja, date: Map(expansión → fecha de salida) }
async function fetchSet(id) {
  const q = x => getJSON(`${API}/cards?set.id=eq:${encodeURIComponent(id)}${x ? "&" + x : ""}`);
  const [list, info] = await Promise.all([q(""), getJSON(`${API}/sets/${encodeURIComponent(id)}`).catch(() => ({}))]), kind = new Map(), mark = new Map();
  if (!list.length) return null;
  const jobs = [...Object.entries(KIND_QUERY), ...Object.entries(TYPES).map(([k, v]) => ["p" + k, `category=Pokemon&types=${v}`]),
    ...[["p0", "Basic"], ["p0", "Baby"], ["p1", "Stage1"], ["p2", "Stage2"]].map(([k, v]) => [k, `category=Pokemon&stage=eq:${v}`]), ...[...MARKS].map(m => ["=" + m, `regulationMark=eq:${m}`])], got = [];
  await pool(jobs, 4, async ([, x], i) => { got[i] = await q(x); });
  jobs.forEach(([k], i) => got[i].forEach(c => {
    if (k[0] === "=") return mark.set(c.id, k[1]);
    const old = kind.get(c.id);
    if (!old) kind.set(c.id, k); else if (k[0] === "p") kind.set(c.id, old + k[1]);
  }));
  return { list, kind, mark, date: info.releaseDate || "" };
}
const yearOf = setId => catalog?.date.get(setId)?.slice(0, 4) || "";
// La letra más vieja que todavía vale en torneos Estándar, y por eso la siguiente en salir. Cada año, normalmente en abril, hay que pasarla a la que sigue
const OLDEST_LEGAL = "H";
const markLight = m => m > OLDEST_LEGAL ? "🟢" : m === OLDEST_LEGAL ? "🟡" : "🔴";
// Expansiones donde sale una letra de regulación; sin letra, o con una que no existe, todas
function setsWithMark(m) {
  if (!m || !catalog.marks.includes(m)) return catalog.ids;
  const has = new Set([...catalog.mark].filter(([, v]) => v === m).map(([id]) => setIdOf(id)));
  return catalog.ids.filter(id => has.has(id));
}
function loadCatalog() {
  return catalogReady ||= (async () => {
    const [raw] = await Promise.all([getJSON("js/cartas.json?" + VERSION, 30000), setsReady]);
    const bySet = new Map(), kind = new Map(), date = new Map(), mark = new Map(), newer = [];
    for (const [id, [total, img, cards, released, marks = ""]] of Object.entries(raw.sets)) {
      date.set(id, released);
      const now = sets?.map[id]?.count;
      if (now > total) newer.push(id);   // a esa expansión le agregaron cartas
      bySet.set(id, cards.map(([localId, n, k, pic], i) => {
        const c = { id: `${id}-${localId}`, localId, name: raw.names[n] };
        if (pic) c.image = pic === 1 ? `${img}/${localId}` : pic;
        kind.set(c.id, k);
        if (marks[i] > " ") mark.set(c.id, marks[i]);
        return c;
      }));
    }
    for (const [id, x] of Object.entries(sets?.map || {})) if (!raw.sets[id] && !x.pocket && x.count) newer.push(id);
    const build = () => {
      const ids = [...bySet.keys()].filter(id => bySet.get(id).length)
        .sort((a, b) => (date.get(b) || "").localeCompare(date.get(a) || "") || (sets?.map[b]?.order ?? -1) - (sets?.map[a]?.order ?? -1));
      catalog = { kind, date, mark, marks: [...new Set(mark.values())].sort().reverse(), ids, list: ids.flatMap(id => bySet.get(id)) };
    };
    await pool(newer.slice(0, 6), 2, async id => {
      const x = await fetchSet(id).catch(() => null); if (!x) return;
      bySet.set(id, x.list); date.set(id, x.date || date.get(id) || ""); x.kind.forEach((v, k) => kind.set(k, v)); x.mark.forEach((v, k) => mark.set(k, v));
    });
    build();
  })().catch(e => { catalogReady = null; console.warn("catalog", e); });
}
