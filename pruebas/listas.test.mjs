// Leer listas, exportarlas y hacer cuentas
import test from "node:test";
import assert from "node:assert/strict";
import { abrir, leer } from "./cargar.mjs";

const p = abrir();
p.usar(`sets = { fetched: 0, map: { sv08: { name: "Surging Sparks", total: 191 }, "sv06.5": { name: "Shrouded Fable", total: 64 }, me01: { name: "Mega Evolution", total: 132 } } }`);
const leerLista = t => p.plano(`parseList(${JSON.stringify(t)}, [])`);
const una = linea => { const c = leerLista("Mi mazo\n" + linea + "\n1 Pichu 001/191").cards[0]; return [c.qty, c.have, c.name, c.number, c.set]; };

for (const [linea, esperado] of [
  ["2 Mew ex 066/128", [2, 0, "Mew ex", "066/128", ""]],
  ["1/2 Mew ex 066/128", [2, 1, "Mew ex", "066/128", ""]],
  ["Mew ex x2", [2, 0, "Mew ex", "", ""]],
  ["dos pikachu", [2, 0, "pikachu", "", ""]],
  ["tengo 3 eevee", [3, 3, "eevee", "", ""]],
  ["me faltan 2 Nido Ball", [2, 0, "Nido Ball", "", ""]],
  ["4 Ultra Ball MEG 131", [4, 0, "Ultra Ball", "131", "MEG"]],
  ["1 Pecharunt ex 039/064 Shrouded Fable", [1, 0, "Pecharunt ex", "039/064", "Shrouded Fable"]],
  ["5 Basic {L} Energy", [5, 0, "Basic Lightning Energy", "", ""]],
  ["Charizard X 13", [1, 0, "Charizard X", "13", ""]],
]) test(`lee "${linea}"`, () => assert.deepEqual(una(linea), esperado));

test("exportar e importar deja las mismas cartas", () => {
  const raw = JSON.parse(leer("js/cartas.json")), cartas = [];
  for (const [total, , cs] of Object.values(raw.sets)) for (const [num, n, k] of cs.slice(0, 1)) if (/^\d+$/.test(num) && total) cartas.push({ name: raw.names[n], number: num, setTotal: total, category: k[0] === "p" ? "pokemon" : "trainer" });
  assert.ok(cartas.length > 100);
  const d = { name: "Prueba", cards: cartas.map((c, i) => ({ ...c, uid: "u" + i, id: null, set: "", qty: i % 4 + 1, have: i % 2 })) };
  const vuelta = leerLista(p.usar(`deckText(${JSON.stringify(d)})`));
  assert.equal(vuelta.name, "Prueba");
  const clave = c => `${c.qty} ${c.have} ${c.name} ${parseInt(c.number, 10)}`;
  assert.deepEqual(vuelta.cards.map(clave).sort(), d.cards.map(clave).sort());
});

test("cuentas: sin precio, a mano, dólares, euros y más de las necesarias", () => {
  p.usar("rates = { MXN: 20, EUR: 0.8, fetched: Date.now() }");
  const s = p.plano(`deckStats({ cards: [{ qty: 2, have: 0, price: { usd: 1 } }, { qty: 1, have: 5, price: { eur: 0.8 } }, { qty: 1, have: 0, manualPrice: 7 }, { qty: 3, have: 1 }] })`);
  assert.deepEqual([s.need, s.have, s.miss, s.miss$, s.all$, s.noPrice], [7, 2, 5, 47, 67, 2]);
});

test("nombre y descripción al importar como mazo nuevo", () => {
  const nuevo = escrito => { const d = p.plano(`(() => { const d = { name: "Leído", notes: "de la copia", _new: ${JSON.stringify(escrito) ?? "undefined"} }; nameNew(d); return d; })()`); return [d.name, d.notes]; };
  assert.deepEqual(nuevo(undefined), ["Leído", "de la copia"]);
  assert.deepEqual(nuevo({ name: " Mi Mew ", notes: "Ataca rápido\n" }), ["Mi Mew", "Ataca rápido"]);
  assert.deepEqual(nuevo({ name: "  " }), ["Leído", "de la copia"]);   // sin nombre se queda el que se leyó
  assert.deepEqual(nuevo({ notes: "" }), ["Leído", ""]);
});

test("con una letra quedan solo las expansiones que la tienen", () => {
  const ids = m => p.plano(`(() => { catalog = { ids: ["a", "b"], marks: ["H"], mark: new Map([["a-1", "H"]]) }; const r = setsWithMark("${m}"); catalog = null; return r; })()`);
  assert.deepEqual([ids("H"), ids("Z"), ids("")], [["a"], ["a", "b"], ["a", "b"]]);
});

test("JSON con errores comunes", () => {
  assert.equal(p.plano(`parseJsonFriendly('{mazo: "X", "cartas": [{"nombre":"Mew"},]}')`).data.mazo, "X");
  assert.ok(p.plano(`parseJsonFriendly('{"mazo": "X", "cartas": [')`).error);
});

test("letra de regulación: una por carta, y el filtro solo deja esa letra", () => {
  const raw = JSON.parse(leer("js/cartas.json"));
  for (const [id, x] of Object.entries(raw.sets)) assert.ok(x[4].length <= x[2].length && /^[A-Z ]*$/.test(x[4]), id);
  const letra = (set, num) => { const x = raw.sets[set]; return x[4][x[2].findIndex(c => c[0] === num)]; };
  assert.deepEqual([letra("me01", "131"), letra("sv08", "177"), letra("swsh1", "1")], ["I", "H", "D"]);
  const pasa = m => p.plano(`(() => { catalog = { kind: new Map(), mark: new Map([["a-1", "H"]]) }; search.f = { ...NO_FILTERS, mark: "${m}" }; const r = ["a-1", "a-2"].map(id => passes({ id, name: "Mew" })); catalog = null; search.f = { ...NO_FILTERS }; return r; })()`);
  assert.deepEqual([pasa("H"), pasa("I"), pasa("")], [[true, false], [false, false], [true, true]]);
});

test("buscar con nombre, número o los dos: lo mismo para agregar cartas y para la imagen del mazo", async () => {
  const q = abrir({ red: async url => ({ ok: true, json: async () => String(url).includes("name=Mew") ? [{ id: "a-2", localId: "2", name: "Mew" }, { id: "b-2", localId: "2", name: "Mew" }] : [] }) });
  await q.usar("setsReady");
  q.usar(`loadCatalog = async () => {}; sets = { map: { a: { total: 10 }, b: { total: 20 } } };
    catalog = { list: [{ id: "a-1", localId: "1", name: "Pichu" }, { id: "b-1", localId: "1", name: "Eevee" }], date: new Map([["a", "2020-01-01"], ["b", "2024-01-01"]]) }`);
  const ids = async t => { const r = await q.usar(`findCards(${JSON.stringify(t)})`); return r && Array.from(r, c => c.id); };
  assert.deepEqual(await ids("Mew"), ["b-2", "a-2"]);      // las más nuevas primero
  assert.deepEqual(await ids("Mew 2/10"), ["a-2"]);
  assert.deepEqual(await ids("1/20"), ["b-1"]);
  assert.deepEqual(await ids("1"), ["b-1", "a-1"]);
  q.usar("catalog = null");
  assert.equal(await ids("1"), null);                      // un número suelto no alcanza sin el catálogo
});

// pruebas/lista-live.txt es una exportación real del juego
const conFicha = () => {
  const q = abrir(), code = { ASC: "me02.5", TWM: "sv06", JTG: "sv09", SFA: "sv06.5", POR: "me03", SSP: "sv08", CRI: "me04", TEF: "sv05", MEG: "me01", MEE: "mee" };
  q.usar(`window.fichas = ${JSON.stringify(code)}`);
  return q;
};
test("Pokémon TCG Live: leer una lista real y volver a exportarla da el mismo texto", () => {
  const q = conFicha(), texto = leer("pruebas/lista-live.txt").trim(), titulos = { "Pokémon": "pokemon", Trainer: "trainer", Energy: "energy" };
  let cat = ""; const tipos = [];
  for (const l of texto.split("\n")) { const m = l.match(/^(\S+): \d+$/); if (m) cat = titulos[m[1]]; else if (/^\d/.test(l)) tipos.push(cat); }
  const r = q.plano(`(() => { const l = parseList(${JSON.stringify(texto)}, []), tipos = ${JSON.stringify(tipos)};
    const cards = l.cards.map((c, i) => ({ ...c, category: tipos[i], basicEnergy: tipos[i] === "energy", id: fichas[c.set] + "-" + c.number.padStart(3, "0"), number: c.number.padStart(3, "0") }));
    return { nombre: l.name, n: cards.length, ...liveDeck({ cards }, "all") }; })()`);
  assert.deepEqual([r.nombre, r.n, r.unsure], ["", 25, []]);
  assert.equal(r.text, texto);
});
test("Pokémon TCG Live: promos, cartas sin siglas y la marca PH", () => {
  const q = abrir(), linea = c => q.plano(`liveLine(${JSON.stringify(c)})`);
  assert.deepEqual(linea({ qty: 1, name: "Pecharunt", id: "svp-149", number: "149" }), { text: "1 Pecharunt PR-SV 149", ok: true });
  assert.deepEqual(linea({ qty: 2, name: "Mi carta", id: null, number: "" }), { text: "2 Mi carta", ok: false });
  const c = q.plano(`splitCard("Night Stretcher SFA 61 PH")`);
  assert.deepEqual([c.name, c.set, c.number], ["Night Stretcher", "SFA", "61"]);
});
test("exportar las que faltan lleva solo las copias que faltan", () => {
  const cards = [{ name: "Ultra Ball", id: "me01-131", number: "131", category: "trainer", qty: 4, have: 1 }, { name: "Judge", id: "me03-076", number: "076", category: "trainer", qty: 2, have: 2 }];
  const r = f => abrir().plano(`liveDeck(${JSON.stringify({ cards })}, "${f}").text`);
  assert.equal(r("miss"), "Trainer: 1\n3 Ultra Ball MEG 131\n\nTotal Cards: 3");
  assert.equal(r("have"), "Trainer: 1\n2 Judge POR 76\n\nTotal Cards: 2");
});
test("color de cada letra: vale, sale pronto o ya salió", () => {
  assert.deepEqual(p.plano(`["K", "J", "I", "H", "G", "D"].map(markLight)`), ["🟢", "🟢", "🟢", "🟡", "🔴", "🔴"]);
});
