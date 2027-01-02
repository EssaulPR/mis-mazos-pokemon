// Encuentra en TCGdex cada carta de una lista importada y completa sus datos
"use strict";

function fillCard(c, det) {
  const f = cardFromDetail(det);
  Object.assign(c, { id: f.id, name: f.name, set: f.set, number: f.number, setTotal: f.setTotal, category: f.category, basicEnergy: f.basicEnergy, image: f.image, price: c.price || f.price });
}

// Cartas que pueden ser la que escribió la persona, la más probable primero. Si algo no cuadra lo anota en c._doubt
async function findCard(c) {
  c.name = energyName(c.name);
  const narrow = (list, ok) => { const l = list.filter(ok); return l.length ? l : null; };
  let num = c.number || null, list = await apiSearch(c.name, num);
  if (!list.length) {
    // la expansión pegada al nombre ("Nest Ball Scarlet & Violet") o en lugar del número ("Mew ex 151")
    const w = c.name.split(/\s+/);
    const at = w.findIndex((_, i) => i && setsByName(w.slice(i).join(" ")).length);
    if (at > 0) { c.set = c.set || w.slice(at).join(" "); c.name = w.slice(0, at).join(" "); list = await apiSearch(c.name, num); }
    else if (num && !c._total && setsByName(num).length) { c.set = num; num = null; list = await apiSearch(c.name, null); }
  }
  if (!list.length && num) {
    list = await apiSearch(c.name, null);
    if (list.length) c._doubt = "vNumMiss";
  }
  if (!list.length && num && setsByCode(c.set || "").length) {   // siglas y número dicen cuál es, aunque el nombre no se reconozca
    const ids = setsByCode(c.set), hit = (await apiSearch("", num)).filter(x => ids.includes(setIdOf(x.id)));
    if (hit.length === 1) { list = hit; c._typo = [c.name, hit[0].name]; c.name = energyName(hit[0].name); }
  }
  if (!list.length) {   // error de dedo: "charizrd"
    const like = (await suggestNames(c.name))[0];
    if (like) {
      list = await apiSearch(like, num);
      if (!list.length && num) { list = await apiSearch(like, null); if (list.length) c._doubt = "vNumMiss"; }
      if (list.length) { c._typo = [c.name, like]; c.name = energyName(like); }
    }
  }
  const key = s => plain(s).replace(/^basic(?=.*energy)/, "");
  list = narrow(list, x => key(x.name) === key(c.name)) || list;
  if (c._total && !c._doubt && list.some(x => setInfo(x.id).total)) {
    const l = narrow(list, x => setInfo(x.id).total === c._total);
    if (l) list = l; else if (list.length) c._doubt = "vNumMiss";
  }
  if (c.set && Object.keys(sets?.map || {}).length) {
    const ids = resolveSet(c.set), l = narrow(list, x => ids.includes(setIdOf(x.id)));
    c._set = c.set;
    if (l) list = l; else if (list.length) c._doubt = c._doubt || (ids.length ? "vSetMiss" : "vSetUnknown");
  }
  return isBasicEnergy(c.name) ? list : list.sort((a, b) => !!b.image - !!a.image);   // mejor proponer una que tenga foto
}

// Las Energías básicas sirven igual: se toma la más barata de las recientes
async function cheapest(list) {
  const ds = (await Promise.all(list.filter(x => !x.id.startsWith("tk-")).slice(0, 12).map(x => cardDetail(x.id).catch(() => null)))).filter(Boolean);
  const priced = ds.map(d => ({ d, p: unitPrice({ price: priceFromDetail(d) }) })).filter(x => x.p != null).sort((a, b) => a.p - b.p);
  return priced[0]?.d || ds[0] || cardDetail(list[0].id);
}

// Completa solo lo que falta (set, tipo, foto, precio) buscando cada carta en TCGdex
async function completeCards(cards, onStep) {
  await setsReady;
  await pool(cards, 4, async c => {
    try {
      let det = null;
      if (c.id) det = await cardDetail(c.id);
      else {
        const list = await findCard(c);
        if (list.length > 1 && isBasicEnergy(list[0].name)) det = await cheapest(list);
        else if (list[0]) { det = await cardDetail(list[0].id); if (list.length > 1) c._cands = list; }
      }
      c._notFound = !det;
      if (det) fillCard(c, det);
      else if (basicByName(c.name)) { c.category = "energy"; c.basicEnergy = true; }
    } catch { c._net = true; }
    onStep();
  });
}

// Lo que escribe una persona en un buscador: nombre, número o los dos. Las más nuevas primero; null si es un número suelto y no alcanza
async function findCards(q) {
  const { name, num, total } = parseQuery(q), ofTotal = list => total ? list.filter(c => setInfo(c.id).total === total) : list;
  await Promise.all([setsReady, loadCatalog()]);
  let found;
  if (name) {
    found = await apiSearch(name, num);
    const exact = ofTotal(found);
    if (exact.length) found = exact;
  } else if (catalog) found = num ? ofTotal(catalog.list.filter(c => sameNum(c.localId, num))) : catalog.list;
  else if (num && total) found = ofTotal(await apiSearch("", num));
  else return null;
  const year = c => yearOf(setIdOf(c.id));
  return [...found].sort((a, b) => year(b).localeCompare(year(a)));   // dentro de cada año queda el orden que traían
}
// "¿Quisiste decir…?" para un buscador, con el número que se escribió
async function likeQueries(q) {
  const { name, num, total } = parseQuery(q);
  if (!name) return [];
  return (await suggestNames(name)).map(n => plain(n) === plain(name) ? n : n + (num ? ` ${num}${total ? "/" + total : ""}` : ""));   // el nombre está bien: lo que falla es el número
}
