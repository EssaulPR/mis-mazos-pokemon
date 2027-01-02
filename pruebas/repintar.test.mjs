// Repintar cambiando solo lo distinto: así la página no salta ni pierde el botón que se tocó
import test from "node:test";
import assert from "node:assert/strict";
import { abrir } from "./cargar.mjs";

// Lo mínimo de un elemento de página para probar patchChildren
class Nodo {
  constructor(nombre, uid, ...hijos) { Object.assign(this, { nodeName: nombre, nodeType: 1, dataset: uid ? { uid } : {}, attributes: [], childNodes: [], padre: null }); hijos.forEach(h => this.insertBefore(h, null)); }
  insertBefore(n, antes) { n.remove(); const i = antes ? this.childNodes.indexOf(antes) : this.childNodes.length; this.childNodes.splice(i, 0, n); n.padre = this; }
  remove() { if (this.padre) this.padre.childNodes.splice(this.padre.childNodes.indexOf(this), 1); this.padre = null; }
  get lastChild() { return this.childNodes.at(-1); }
  hasAttribute() { return false; }
  matches() { return false; }
}
const lista = ids => new Nodo("UL", "", ...ids.map(x => new Nodo(x.length > 1 ? x : "LI", x.length > 1 ? "" : x)));
const ver = el => el.childNodes.map(n => n.dataset.uid || n.nodeName);
const patchChildren = abrir().usar("patchChildren");

for (const [antes, despues] of [["abc", "abc"], ["abc", "ac"], ["abc", "cab"], ["ab", "axb"], ["abc", ""], ["", "ab"]]) test(`repintar "${antes}" → "${despues}" deja el orden nuevo y las mismas cartas`, () => {
  const el = lista([...antes]), viejos = new Map(el.childNodes.map(n => [n.dataset.uid, n]));
  patchChildren(el, lista([...despues]));
  assert.deepEqual(ver(el), [...despues]);
  for (const n of el.childNodes) if (viejos.has(n.dataset.uid)) assert.equal(n, viejos.get(n.dataset.uid));
});

test("repintar elementos sin clave: reutiliza los del mismo tipo y cambia los demás", () => {
  const el = lista(["H3", "P", "UL"]), h3 = el.childNodes[0];
  patchChildren(el, lista(["H3", "UL"]));
  assert.deepEqual(ver(el), ["H3", "UL"]);
  assert.equal(el.childNodes[0], h3);
});
