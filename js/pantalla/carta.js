// Ventana para editar una carta y cambiar su versión
"use strict";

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
  const c = search.swap; if (!c || $("#dlgSearch").open) return;
  search.swap = null; openCard(c, false, search.back);
});
