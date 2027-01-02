// Que nadie pierda sus mazos: guardar, abrir, dos pestañas, datos dañados y copias raras
import test from "node:test";
import assert from "node:assert/strict";
import { abrir, leer, KEY } from "./cargar.mjs";

const carta = (uid, name, qty = 1, have = 0) => ({ uid, id: "sv01-" + uid, name, set: "Scarlet & Violet", number: "001", setTotal: 198, category: "pokemon", basicEnergy: false, qty, have, image: null, note: "" });
const mazo = (id, ...cards) => ({ id, name: id.toUpperCase(), notes: "", createdAt: "2026-01-01", updatedAt: "2026-01-01", cards });
const con = (...decks) => new Map([[KEY, JSON.stringify({ app: "mis-mazos-pokemon", version: 1, decks, current: decks[0]?.id })]]);
const guardado = datos => JSON.parse(datos.get(KEY));

test("un guardado viejo abre y se vuelve a guardar sin perder nada", () => {
  const viejo = leer("pruebas/guardado-v1.json"), p = abrir({ datos: new Map([[KEY, viejo]]) });
  p.usar("save()");
  assert.deepEqual(guardado(p.datos), JSON.parse(viejo));
});

test("la primera vez carga el ejemplo y lo guarda", () => {
  const p = abrir();
  assert.equal(guardado(p.datos).decks.length, 1);
});

test("dos pestañas: el mazo creado en una no se borra al tocar algo en la otra", () => {
  const datos = con(mazo("a", carta("x", "Mew", 2)));
  const A = abrir({ datos }), B = abrir({ datos });
  B.usar(`db.decks.push({ id: "nuevo", name: "Nuevo", notes: "", cards: [] }); save()`);
  A.usar(`db.decks[0].cards[0].have = 1; save()`);
  const g = guardado(datos);
  assert.deepEqual(g.decks.map(d => d.id), ["a", "nuevo"]);
  assert.equal(g.decks[0].cards[0].have, 1);
});

test("dos pestañas: cambios en el mismo mazo se juntan y lo borrado sigue borrado", () => {
  const datos = con(mazo("a", carta("x", "Mew", 2), carta("y", "Eevee"), carta("z", "Pichu")), mazo("b"), mazo("c"));
  const A = abrir({ datos }), B = abrir({ datos });
  B.usar(`deck().notes = "de B"; deck().cards[0].qty = 3; deck().cards.splice(1, 1); db.decks.splice(1, 1); save()`);
  A.usar(`window.ref = deck().cards[0]; ref.have = 2; deck().cards.push({ ...ref, uid: "w", name: "Nueva" }); db.decks.splice(2, 1); save()`);
  const g = guardado(datos);
  assert.deepEqual(g.decks.map(d => d.id), ["a"]);
  assert.equal(g.decks[0].notes, "de B");
  assert.deepEqual(g.decks[0].cards.map(c => [c.uid, c.qty, c.have]), [["x", 3, 2], ["z", 1, 0], ["w", 2, 2]]);
  assert.ok(A.usar("deck().cards[0] === ref"), "una ventana abierta debe seguir apuntando a la misma carta");
  B.usar("syncTabs(); save()");
  assert.deepEqual(guardado(datos).decks, g.decks);
});

test("dos pestañas: si borran el mazo que se está viendo, pasa a otro", () => {
  const datos = con(mazo("a"), mazo("b")), A = abrir({ datos }), B = abrir({ datos });
  B.usar(`db.decks.shift(); ui.current = "b"; save()`);
  A.usar("syncTabs()");
  assert.equal(A.usar("ui.current"), "b");
});

test("si lo guardado está dañado, se aparta una copia antes de poner el ejemplo", () => {
  const roto = '{"decks":[{"id":"a","name":"Mi maz', datos = new Map([[KEY, roto]]), p = abrir({ datos });
  assert.equal(datos.get(KEY + "-danado"), roto);
  assert.equal(p.usar("brokenCopies().length"), 1);
  assert.equal(guardado(datos).decks.length, 1);
});

test("almacenamiento lleno: avisa, no truena y conserva el cambio en pantalla", () => {
  let lleno = false;
  const datos = con(mazo("a", carta("x", "Mew", 2))), p = abrir({ datos, lleno: () => lleno });
  lleno = true; p.usar("deck().cards[0].have = 1; save()");
  assert.ok(p.usar("unsaved"));
  assert.match(p.usar(`$("#alerts").innerHTML`), /data-alert="retry"/);
  lleno = false; p.usar("save()");
  assert.equal(p.usar("unsaved"), null);
  assert.equal(guardado(datos).decks[0].cards[0].have, 1);
});

test("almacenamiento bloqueado: la página abre de todos modos", () => {
  const p = abrir({ bloqueado: true });
  assert.equal(p.usar("db.decks.length"), 1);
  assert.ok(p.usar("unsaved"));
});

test("datos raros ya guardados no traban la página", () => {
  const p = abrir({ datos: con({ id: 7, name: null, cards: [{ uid: '"><b>', id: 151, name: "Mew", qty: "2", have: -3, price: { usd: "1.5", variants: ['"><img src=x onerror=alert(1)>', 4] } }, null, "x"] }) });
  const [d] = p.plano("db.decks"), [c] = d.cards;
  assert.equal(d.id, "7"); assert.equal(d.cards.length, 1);
  assert.equal(c.id, null); assert.match(c.uid, /^\w+$/);
  assert.deepEqual([c.qty, c.have, c.price.usd], [2, 0, 1.5]);
  p.usar(`window.sel = $("#cardForm").variant = {}; render(); openCard(deck().cards[0])`);
  assert.match(p.usar("sel.innerHTML"), /&lt;img/);
  assert.doesNotMatch(p.usar("sel.innerHTML"), /<img/);
});

test("importar: id numérico y precio raro quedan limpios", () => {
  const p = abrir();
  const d = p.plano(`normalizeDeck({ mazo: "X", cartas: [{ nombre: "Mew", id: 151, price: { usd: {} } }] }, "", [])`);
  assert.equal(d.cards[0].id, null);
  assert.deepEqual(d.cards[0].price, { none: true, fetched: 0 });
});

test("abrir un archivo con un mazo vacío no truena", () => {
  assert.equal(abrir().usar(`normalizeDeck({ name: "Vacío", cards: [], raro: 1 }).name`), "Vacío");
});

test("imagen del mazo: se guarda, se importa, y sin elegir ninguna no se agrega nada", () => {
  const foto = "https://assets.tcgdex.net/en/sv/sv01/001", otra = "https://assets.tcgdex.net/en/sv/sv01/002";
  const a = mazo("a", { ...carta("x", "Riolu"), image: foto }, { ...carta("y", "Mega Lucario ex"), image: otra }), b = { ...mazo("b"), cover: foto }, c = { ...mazo("c"), cover: "javascript:alert(1)" };
  const p = abrir({ datos: con(a, b, c) });
  p.usar("save()");
  assert.deepEqual(guardado(p.datos).decks.map(d => d.cover), [undefined, foto, undefined]);
  assert.deepEqual(p.plano("db.decks.map(deckCover)"), [otra, foto, null]);   // automática: primero un Pokémon especial
  assert.equal(p.plano(`normalizeDeck(${JSON.stringify(b)}, null, [])`).cover, foto);
  assert.deepEqual(p.plano(`(() => { const avisos = []; normalizeDeck(${JSON.stringify({ ...a, cover: foto })}, null, avisos); return avisos; })()`), []);
});

test("importar y reemplazar: conserva notas e imagen, y si ese mazo ya no existe entra como nuevo", () => {
  const foto = "https://assets.tcgdex.net/en/sv/sv01/001", p = abrir({ datos: con({ ...mazo("a"), notes: "mis notas", cover: foto }, mazo("b")) });
  const poner = (d, donde) => p.usar(`placeDeck(${JSON.stringify(d)}, "${donde}")`);
  poner({ ...mazo("lista", carta("x", "Mew")), _ask: true, _new: { name: "NO", notes: "NO" } }, "replace:a");
  assert.deepEqual(p.plano("db.decks[0]"), { ...mazo("a", carta("x", "Mew")), name: "LISTA", notes: "mis notas", cover: foto });
  poner(mazo("c"), "replace:borrado");
  poner({ ...mazo("d", carta("x", "Mew", 2)), _new: { name: "NO" } }, "merge:b");
  poner({ ...mazo("e"), _new: { name: "Otro" } }, "new");
  assert.deepEqual(p.plano("db.decks.map(d => [d.id, d.name, d.cards.length])"), [["a", "LISTA", 1], ["b", "B", 1], ["c", "C", 0], ["e", "Otro", 0]]);
});
