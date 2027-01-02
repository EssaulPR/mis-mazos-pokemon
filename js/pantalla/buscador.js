// Ventana para buscar cartas: filtros, páginas y resultados
"use strict";

/* ---------- buscador de cartas ---------- */
const PAGE = 50;
const NO_FILTERS = { kind: "", type: "", stage: "", special: "", set: "", mark: "" };
let search = { list: [], page: 1, swap: null, f: { ...NO_FILTERS } };

const energyType = name => energyName(name).replace(" Energy", "");
function passes(c) {
  const { kind, type, stage, special, set, mark } = search.f, k = catalog?.kind.get(c.id) || "";
  if (set.startsWith("y:") ? yearOf(setIdOf(c.id)) !== set.slice(2) : set && setIdOf(c.id) !== set) return false;   // "y:2025" = todo ese año
  if (mark && catalog?.mark.get(c.id) !== mark) return false;
  if (kind && !(k && KINDS[kind].includes(k[0]))) return false;
  if (stage && !k.includes(stage)) return false;
  if (special && !isSpecial(c.name, special)) return false;
  if (!type) return true;
  if (kind === "pokemon") return k.slice(1).includes(type);
  return type === "special" ? k === "e" : k === "b" && energyType(c.name) === TYPES[type];
}
function showFilters() {
  const f = search.f, chip = (attr, v, on, label) => `<button type="button" class="btn sm ${on ? "on" : ""}" aria-pressed="${on}" data-${attr}="${v}">${esc(label)}</button>`;
  const types = f.kind === "pokemon" ? Object.keys(TYPES) : f.kind === "energy" ? [..."RWLGPFDMY", "special"] : [];
  // se cambia el contenido sin perder lo que se había recorrido de lado
  const fill = (el, html) => { const x = el.scrollLeft; el.innerHTML = html; el.scrollLeft = x; };
  $("#kindChips").hidden = $("#typeChips").hidden = $("#setFilter").parentElement.hidden = !catalog;
  if (!catalog) { $("#stageChips").hidden = $("#specialChips").hidden = true; return; }
  fill($("#kindChips"), chip("kind", "", !f.kind, t("fAll")) + Object.keys(KINDS).map(k => chip("kind", k, f.kind === k, t("kind." + k))).join(""));
  $("#typeChips").hidden = !types.length;
  fill($("#typeChips"), `<span>${t("typeLabel")}</span>` + chip("type", "", !f.type, t("fAll")) + types.map(k => chip("type", k, f.type === k, k === "special" ? t("special") : t("en." + TYPES[k]))).join(""));
  const isPk = f.kind === "pokemon", row = (id, attr, label, keys, name) => {
    $(id).hidden = !isPk;
    fill($(id), isPk ? `<span>${t(label)}</span>` + chip(attr, "", !f[attr], t("fAll")) + keys.map(k => chip(attr, k, f[attr] === k, t(name + k))).join("") : "");
  };
  row("#stageChips", "stage", "stageLabel", STAGES, "stage.");
  row("#specialChips", "special", "specialLabel", ["normal", ...Object.keys(SPECIALS).filter(k => k !== "rare")], "sp.");
  $("#filterHelp").textContent = [f.stage && t("stageHelp." + f.stage), f.special && t("spHelp." + f.special), catalog.marks.includes(f.mark) && t("markHelp", { m: f.mark })].filter(Boolean).join(" ");
  const opt = (v, label) => `<option value="${esc(v)}" ${v === f.set ? "selected" : ""}>${esc(label)}</option>`;
  const ids = setsWithMark(f.mark), years = [...new Set(ids.map(yearOf))];   // con una letra, solo los años y expansiones donde sale
  $("#setFilter").innerHTML = opt("", ids === catalog.ids ? t("allSets") : t("allSetsMark", { m: f.mark })) + years.map(y => `<optgroup label="${esc(y || t("noYear"))}">${y ? opt("y:" + y, t("allYear", { y })) : ""}${
    ids.filter(id => yearOf(id) === y).map(id => opt(id, [setLabel(sets?.map[id]) || id, setCode(id)].filter(Boolean).join(" · "))).join("")}</optgroup>`).join("");
  if ($("#markFilter").value !== f.mark) $("#markFilter").value = f.mark;
  $("#clearFilters").hidden = !Object.values(f).some(Boolean);
}
function setFilter(change) {
  Object.assign(search.f, change);
  if ("kind" in change) search.f.type = search.f.stage = search.f.special = "";
  const { set, mark } = search.f;   // si la expansión o el año elegido no tiene esa letra, se vuelve a "todas"
  if (catalog && set && mark && !setsWithMark(mark).some(id => set === id || set === "y:" + yearOf(id))) search.f.set = "";
  showFilters(); runSearch();
}

function openSearch(swapCard = null, draft = null) {
  searchRun++;
  search.swap = swapCard; search.draft = draft;
  $("#searchTitle").textContent = swapCard ? t("searchSwap", { name: swapCard.name }) : t("searchAdd", { deck: deck().name });
  search.f = { ...NO_FILTERS }; search.list = [];
  $("#btnManual").hidden = !!swapCard;
  showFilters();
  $("#searchInput").value = swapCard ? swapCard.name : "";
  $("#dlgSearch").showModal();
  if (matchMedia("(pointer:fine)").matches) $("#searchInput").focus();   // en celular el teclado taparía las cartas
  runSearch();
}

let searchRun = 0;   // si se busca otra cosa antes de terminar, la anterior se descarta
async function runSearch() {
  const q = $("#searchInput").value.trim(), run = ++searchRun;
  const { name, num, total } = parseQuery(q);
  $("#searchPager").innerHTML = ""; $("#searchCount").textContent = "";
  $("#searchResults").innerHTML = Captura.html(t(catalog || q ? "searching" : "loadingCards"));
  const hint = html => { $("#searchResults").innerHTML = `<div class="hint no-res">${html}</div>`; };
  let found;
  try {
    await Promise.all([setsReady, loadCatalog()]);
    if (run !== searchRun) return;
    showFilters();
    if (name) {
      found = await apiSearch(name, num);
      const exact = total ? found.filter(x => setInfo(x.id).total === total) : found;
      if (exact.length) found = exact;
    } else if (catalog) found = num ? catalog.list.filter(c => sameNum(c.localId, num) && (!total || setInfo(c.id).total === total)) : catalog.list;
    else if (num && total) found = (await apiSearch("", num)).filter(x => setInfo(x.id).total === total);
    else return hint(`<p>${esc(q ? t("onlyNumber", { q }) : t("catalogErr"))}</p>`);
  } catch (e) {
    if (run !== searchRun) return;
    return hint(`<p>${esc(t("searchErr", { e: e.message }))}</p>`);
  }
  if (run !== searchRun) return;
  const year = c => yearOf(setIdOf(c.id));
  search.list = found.filter(passes).sort((a, b) => year(b).localeCompare(year(a)));   // por año; dentro de cada año queda el orden que traían
  if (!found.length) {
    const like = name ? await suggestNames(name) : [];
    if (run !== searchRun) return;
    const withNum = n => plain(n) === plain(name) ? n : n + (num ? ` ${num}${total ? "/" + total : ""}` : "");   // el nombre está bien: lo que falla es el número
    return hint(`${like.length ? `<p>${t("didYouMean")} ${like.map(n => `<button type="button" class="btn sm" data-like="${esc(withNum(n))}">${esc(withNum(n))}</button>`).join(" ")}</p>` : ""}<p>${esc(t("notFound", { q }))}</p>`);
  }
  if (search.f.mark && !catalog?.marks.includes(search.f.mark)) return hint(`<p>${esc(t("noMark", { m: search.f.mark, list: catalog?.marks.join(", ") || "—" }))}</p>`);
  if (!search.list.length) return hint(`<p>${esc(q ? t("filteredOut", { q, n: found.length }) : t("noneFilter"))}</p><p><button type="button" class="btn sm" data-clear>${t("clearFilters")}</button></p>`);
  showPage(1);
}

// Precio de cada resultado, solo cuando se alcanza a ver
const resPrices = new IntersectionObserver(es => es.filter(e => e.isIntersecting).forEach(async ({ target }) => {
  resPrices.unobserve(target);
  try { const p = unitPrice({ price: priceFromDetail(await cardDetail(target.dataset.price)) }); target.textContent = p == null ? t("noPrice") : fmt(p); } catch { target.textContent = ""; }
}));

function showPage(page) {
  const n = search.list.length, pages = Math.ceil(n / PAGE);
  search.page = page = clamp(page, 1, pages);
  const num = x => x.toLocaleString(locale());
  $("#searchCount").textContent = pages > 1 ? t("rangeOf", { a: num((page - 1) * PAGE + 1), b: num(Math.min(page * PAGE, n)), t: num(n) }) : t("cardsN", { n });
  const box = $("#searchResults");
  resPrices.disconnect();
  const perYear = {};
  if (catalog) for (const c of search.list) { const y = yearOf(setIdOf(c.id)); perYear[y] = (perYear[y] || 0) + 1; }
  let last = null;
  box.innerHTML = search.list.slice((page - 1) * PAGE, page * PAGE).map(c => {
    const si = setInfo(c.id), y = yearOf(setIdOf(c.id));
    const head = catalog && y !== last ? `<h4 class="year">${esc(y || t("noYear"))} <small>${t("cardsN", { n: num(perYear[y]) })}</small></h4>` : "";
    last = y;
    const nl = si.total && /^\d+$/.test(c.localId) ? `${c.localId}/${String(si.total).padStart(3, "0")}` : c.localId;
    return `${head}<button class="res" data-id="${esc(c.id)}">
      <div class="img">${c.image ? `<img loading="lazy" src="${esc(c.image)}/low.webp" alt="">` : t("noPhoto")}</div>
      <b>${esc(cardLabel(c.name))}</b><small>${esc(nl)}</small>
      ${setTag(c.id)}
      <span class="p" data-price="${esc(c.id)}">…</span>
    </button>`;
  }).join("");
  $("#searchPager").innerHTML = pages < 2 ? "" : `<button type="button" class="btn sm" data-page="${page - 1}" ${page === 1 ? "disabled" : ""}>${t("prev")}</button>
    <label><span>${t("page")} </span><input type="number" aria-label="${esc(t("page"))}" inputmode="numeric" min="1" max="${pages}" value="${page}"> ${t("ofPages", { n: num(pages) })}</label>
    <button type="button" class="btn sm" data-page="${page + 1}" ${page === pages ? "disabled" : ""}>${t("next")}</button>`;
  $("#searchBody").scrollTop = 0;
  markInDeck();
  box.querySelectorAll("[data-price]").forEach(el => resPrices.observe(el));
}

// Marca en los resultados las cartas que ya están en el mazo
function markInDeck() {
  const d = deck();
  $("#searchResults").querySelectorAll(".res").forEach(el => {
    const c = d?.cards.find(x => x.id === el.dataset.id);
    el.querySelector(".in-deck")?.remove();
    if (c) el.insertAdjacentHTML("beforeend", `<span class="in-deck">${esc(t("inDeck", { n: c.qty }))}</span>`);
  });
}

$("#searchGo").onclick = () => runSearch();
$("#searchInput").addEventListener("focus", e => e.target.select());   // listo para escribir la siguiente
$("#searchInput").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); runSearch(); } });
$("#searchPager").addEventListener("click", e => { const b = e.target.closest("[data-page]"); if (b) showPage(+b.dataset.page); });
$("#searchPager").addEventListener("change", e => showPage(parseInt(e.target.value, 10) || search.page));
$("#kindChips").addEventListener("click", e => { const b = e.target.closest("[data-kind]"); if (b) setFilter({ kind: b.dataset.kind }); });
$("#typeChips").addEventListener("click", e => { const b = e.target.closest("[data-type]"); if (b) setFilter({ type: b.dataset.type }); });
$("#stageChips").addEventListener("click", e => { const b = e.target.closest("[data-stage]"); if (b) setFilter({ stage: b.dataset.stage }); });
$("#specialChips").addEventListener("click", e => { const b = e.target.closest("[data-special]"); if (b) setFilter({ special: b.dataset.special }); });
$("#setFilter").addEventListener("change", e => setFilter({ set: e.target.value }));
$("#markFilter").addEventListener("focus", e => e.target.select());
$("#markFilter").addEventListener("input", e => {   // una sola letra, sin números ni signos; si se escribe otra, cambia
  const typed = e.target.value.replace(/[^a-z]/gi, "").toUpperCase(), m = (typed.replace(search.f.mark, "") || typed).slice(-1);   // la nueva, aunque se escriba antes de la que había
  e.target.value = m;
  if (m !== search.f.mark) setFilter({ mark: m });
});
$("#clearFilters").onclick = () => setFilter({ ...NO_FILTERS });
$("#searchInput").addEventListener("input", e => { if (!e.target.value && search.list.length !== catalog?.list.length) runSearch(); });   // al borrar lo escrito vuelven todas
$("#searchResults").addEventListener("click", async e => {
  const like = e.target.closest("[data-like]");
  if (like) { $("#searchInput").value = like.dataset.like; return runSearch(); }
  if (e.target.closest("[data-clear]")) return setFilter({ ...NO_FILTERS });
  const b = e.target.closest(".res"); if (!b) return;
  const d = deck();
  b.disabled = true;
  try {
    const det = await cardDetail(b.dataset.id);
    const fresh = cardFromDetail(det);
    if (search.swap) {
      const { uid: _, qty, have, note, ...version } = fresh, c = search.swap, draft = search.draft;
      search.swap = null;
      $("#dlgSearch").close();
      openCard(c, false, { version, draft });
      toast(t("swapReview"));
      return;
    }
    const same = d.cards.find(c => c.id === fresh.id);
    if (same) { openCard(same); toast(t("alreadyIn")); }
    else openCard(fresh, true);
  } catch (err) {
    toast(t("readErr", { e: err.message }));
  } finally { b.disabled = false; }
});
$("#btnManual").onclick = () => {
  const name = $("#searchInput").value.trim() || t("newCard");
  const c = { uid: uid(), id: null, name, set: "", number: "", setTotal: null, category: /energ/i.test(name) ? "energy" : "pokemon", basicEnergy: false, qty: 1, have: 0, image: null, note: "" };
  $("#dlgSearch").close(); openCard(c, true);
};
