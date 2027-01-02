// Ventana Importar: leer, elegir fotos y agregar
"use strict";

/* ---------- importar ---------- */
let pending = [];   // mazos leídos, esperando confirmación

function openImport() {
  importRun++;
  clearImportError();
  $("#importStep1").hidden = false; $("#importStep2").hidden = true;
  $("#importText").value = ""; $("#importFile").value = "";
  $("#dlgImport").showModal();
}
$("#btnImport").onclick = openImport;
const dz = $("#dropZone");
dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("over"); });
dz.addEventListener("dragleave", () => dz.classList.remove("over"));
dz.addEventListener("drop", e => { e.preventDefault(); dz.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) readFile(f); });
$("#importFile").addEventListener("change", e => { const f = e.target.files[0]; if (f) readFile(f); });
async function readFile(f) { $("#importText").value = await f.text(); readImport(f.name); }
$("#importRead").onclick = () => readImport();
$("#exList").onclick = () => { $("#importText").value = t("exampleList"); toast(t("exListPasted")); };
$("#importBack").onclick = () => { importRun++; $("#importStep1").hidden = false; $("#importStep2").hidden = true; };

// Muestra un error en el paso 1 y no avanza
function showImportError(title, lines = [], code, help = "") {
  const box = $("#importError");
  box.innerHTML = `<b>✖ ${esc(title)}</b>${lines.map(l => `<p>${esc(l)}</p>`).join("")}` +
    (code ? `<pre>${esc(code.line)} │ ${esc(code.text)}\n${" ".repeat(String(code.line).length + 3 + Math.max(0, code.col - 1))}^</pre>` : "") +
    (help ? `<p class="muted">${esc(help)}</p>` : "");
  box.hidden = false;
}
const clearImportError = () => { const b = $("#importError"); b.hidden = true; b.innerHTML = ""; };

let pendingIssues = [], globalIssues = [];

let importFile, importRun = 0;   // importRun: si se empieza otra lectura, la anterior se descarta
async function readImport(fileName, firstAs) {
  importFile = fileName;
  const run = ++importRun;
  clearImportError();
  const raw = $("#importText").value.trim();
  if (!raw) return showImportError(t("pasteFirst"));
  const base = fileName?.replace(/\.\w+$/, ""), typed = firstAs && pending[0]?._new;   // lo que ya se escribió no se pierde al cambiar "es el nombre / es una carta"
  pending = []; pendingIssues = []; globalIssues = [];
  const looksJson = /^[[{“]/.test(raw);
  if (looksJson) {
    const r = parseJsonFriendly(raw);
    if (r.error) {
      const e = r.error;
      if (e.line) {
        const ta = $("#importText"); ta.focus(); ta.setSelectionRange(Math.max(0, e.pos - 1), Math.min(raw.length, e.pos + 1));
      }
      return showImportError(e.line ? t("jsonErrTitle", { line: e.line, col: e.col }) : t("jsonErrTitleNoPos"), [e.hint], e.line ? { line: e.line, col: e.col, text: e.code } : null, t("jsonErrHelp"));
    }
    if (r.fixes.length) issue(globalIssues, "info", "fixedNote", { list: r.fixes.join("; ") });
    const decks = decksFrom(r.data, globalIssues);
    if (!decks.length) return showImportError(t("importNone"), globalIssues.map(x => x.text), null, t("jsonErrHelp"));
    decks.forEach((d, i) => {
      const iss = [];
      const nd = normalizeDeck(d, decks.length > 1 ? `${base || t("importedName")} ${i + 1}` : base, iss);
      pending.push(nd || { id: uid(), name: t("vDeckN", { i: i + 1 }), notes: "", cards: [] });
      pendingIssues.push(iss);
    });
  } else {
    const iss = [];
    await setsReady;
    if (run !== importRun) return;
    let list = parseList(raw, iss, firstAs), isCard = !!firstAs;
    if (list.unsure && !firstAs) {   // ¿nombre del mazo o carta? Se busca; si es una carta y nadie puso cantidades, se toma como carta
      const n = splitCard(lineQty(list.unsure).text).name;
      isCard = (await apiSearch(n, null).catch(() => [])).some(x => plain(x.name) === plain(energyName(n)));
      if (run !== importRun) return;
      const asName = !isCard || (list.asName && list.anyQty);
      if (asName !== list.asName) { iss.length = 0; list = parseList(raw, iss, asName ? "name" : "card"); }
    }
    if (!list.cards.length) { $("#importStep1").hidden = false; $("#importStep2").hidden = true; return showImportError(t("badList"), iss.slice(0, 5).map(x => x.text)); }
    pending = [normalizeDeck({ name: list.name || base || t("importedName"), cards: list.cards }, null, iss)];
    pending[0]._first = list.unsure && isCard ? { text: list.unsure, asName: list.asName } : null;
    if (typed) pending[0]._new = typed;
    pendingIssues = [iss];
  }
  const todo = pending.flatMap(d => d.cards).filter(c => !c.id || !c.image);
  if (todo.length) {
    showPreview(true);
    let i = 0;
    const cap = $("#importPreview").querySelector(".cap");
    await completeCards(todo, () => { i++; if (run === importRun) Captura.progress(cap, i / todo.length, t("lookingUpN", { i, n: todo.length })); });
    if (run !== importRun) return;
    const ok = todo.some(c => !c._net);
    await Captura.finish(cap, ok, t(ok ? "caught" : "fled"));
    if (run !== importRun) return;
  }
  pending.forEach((d, i) => { if (d.cards.length) checkDeck(d, pendingIssues[i]); else if (!pendingIssues[i].some(x => x.level === "error")) issue(pendingIssues[i], "error", "vNoValidCards"); });
  showPreview();
}

const miniImg = c => c.image ? `<img class="tiny" loading="lazy" src="${esc(c.image)}/low.webp" alt="">` : `<span class="tiny"></span>`;

const impPrice = (c, n) => { const p = unitPrice(c); return p == null ? "" : `<span class="p">${fmt(p * n)}</span>`; };
function importPills(d) {
  const s = deckStats(d), unresolved = d.cards.filter(c => !c.id).length;
  return `<span class="pill">${t("pCards", { n: s.need })}</span><span class="pill">${t("pHave", { n: s.have })}</span><span class="pill">${t("pMiss", { n: s.miss })}</span>
        ${s.miss$ ? `<span class="pill">${t("pCost", { m: fmt(s.miss$) })}</span>` : ""}
        ${unresolved ? `<span class="pill" title="${esc(t("pUnresolvedTitle"))}">${t("pUnresolved", { n: unresolved })}</span>` : ""}`;
}
// Vuelve a pintar cuentas y columnas de un mazo sin perder lo demás
function refreshImport(box, d) {
  box.querySelector(".imp-pills").innerHTML = importPills(d);
  box.querySelector(".imp-cols").innerHTML = importCols(d);
  box.querySelector("[data-own-deck]").innerHTML = ownButtons(d);
}
// Precio debajo de cada foto, solo de las que se alcanzan a ver
const pickPrices = new IntersectionObserver(es => es.filter(e => e.isIntersecting).forEach(async ({ target }) => {
  pickPrices.unobserve(target);
  try { const p = unitPrice({ price: priceFromDetail(await cardDetail(target.dataset.pick)) }); target.querySelector(".p").textContent = p == null ? t("noPrice") : fmt(p); } catch {}
}));
// "Ya las tengo" / "Me faltan" para todas; queda marcado el que se cumple
const ownButtons = d => `${t("ownQ")} ${[["1", "ownYes", d.cards.every(c => c.have >= c.qty)], ["0", "ownNo", d.cards.every(c => !c.have)]]
  .map(([v, label, on]) => `<button type="button" class="btn sm ${on ? "on" : ""}" aria-pressed="${on}" data-own="${v}">${t(label)}</button>`).join("")}`;
// Cada carta es un botón que la pasa al otro lado. Si se tienen solo algunas copias, sale en los dos
const importRow = (c, own, n) => `<li><button type="button" class="imp-row" data-move="${c.uid}" data-to="${own ? 0 : 1}" title="${esc(t(own ? "moveMiss" : "moveHave"))}">${miniImg(c)}<span>${n} × ${esc(cardLabel(c.name))} ${esc(numLabel(c))}</span>${impPrice(c, n)}<i aria-hidden="true">⇄</i></button></li>`;
const importCols = d => {
  const got = d.cards.filter(c => c.have > 0), miss = d.cards.filter(c => c.have < c.qty);
  const need = d.cards.reduce((a, c) => a + c.qty, 0), have = d.cards.reduce((a, c) => a + Math.min(c.have, c.qty), 0);
  return `<div class="got"><h4>${t("gotTitle", { n: have })}</h4><ul>${got.map(c => importRow(c, true, Math.min(c.have, c.qty))).join("") || `<li>${t("nothingYet")}</li>`}</ul></div>
        <div class="miss"><h4>${t("missTitle", { n: need - have })}</h4><ul>${miss.map(c => importRow(c, false, missOf(c))).join("") || `<li>${t("nothing")}</li>`}</ul></div>`;
};

// Cuando varias cartas pueden ser la de la lista, se muestran las fotos para elegir
const MAX_PICKS = 60;
function importPicks(d, i) {
  const cs = d.cards.filter(c => c._cands);
  if (!cs.length) return "";
  return `<details class="picks" open><summary>${t("pickTitle", { n: cs.length })}</summary><p>${t("pickHint")}</p>${cs.map(c => {
    const list = c._cands.slice(0, MAX_PICKS), mixed = list.some(x => x.name !== list[0].name);
    return `<div class="which" data-deck="${i}" data-uid="${c.uid}"><b>${c.qty} × ${esc(c.name)}</b> <small>${t("pickN", { n: c._cands.length })}${c._cands.length > MAX_PICKS ? " · " + t("pickMax", { n: MAX_PICKS }) : ""}</small>
      <div class="pick-row">${list.map(x => {
        const si = setInfo(x.id), nl = numLabel({ number: x.localId, setTotal: si.total });
        return `<button type="button" class="pick-opt" data-pick="${esc(x.id)}" aria-pressed="${x.id === c.id}" aria-label="${esc(`${x.name} ${nl} ${si.name || ""}`)}">
          <span class="img">${x.image ? `<img loading="lazy" src="${esc(x.image)}/low.webp" alt="">` : t("noPhoto")}</span>
          ${mixed ? `<b>${esc(x.name)}</b>` : ""}<b>${esc(nl)}</b>${setTag(x.id, "", true)}<span class="p">…</span></button>`;
      }).join("")}</div></div>`;
  }).join("")}</details>`;
}
$("#importPreview").addEventListener("click", e => {
  const first = e.target.closest("[data-first]");
  if (first) return readImport(importFile, first.dataset.first);
  const own = e.target.closest("[data-own]"); if (!own) return;   // "ya las tengo" / "me faltan", para toda la lista
  const box = own.parentElement, d = pending[+box.dataset.ownDeck];
  d.cards.forEach(c => { c.have = own.dataset.own === "1" ? c.qty : 0; });
  refreshImport(box.closest(".imp-deck"), d);
  box.querySelector(`[data-own="${own.dataset.own}"]`).focus();
});
$("#importPreview").addEventListener("click", e => {
  const b = e.target.closest("[data-move]"); if (!b) return;
  const box = b.closest(".imp-deck"), d = pending[+box.dataset.deckAt], c = d.cards.find(x => x.uid === b.dataset.move), li = b.parentElement;
  const next = (li.nextElementSibling || li.previousElementSibling)?.firstElementChild, y = (next || b).getBoundingClientRect().top;
  c.have = b.dataset.to === "1" ? c.qty : 0;
  refreshImport(box, d);
  // la carta de junto se queda donde estaba, para seguir tocando sin que la lista se mueva
  const at = box.querySelector(next ? `[data-move="${next.dataset.move}"][data-to="${b.dataset.to}"]` : `[data-move="${c.uid}"]`);
  at.focus({ preventScroll: true });
  $("#importPreview").scrollTop += at.getBoundingClientRect().top - y;
});
$("#importPreview").addEventListener("click", async e => {
  const b = e.target.closest("[data-pick]"); if (!b) return;
  const box = b.closest(".which"), d = pending[+box.dataset.deck], c = d?.cards.find(x => x.uid === box.dataset.uid), id = b.dataset.pick;
  if (!c) return;
  const mark = () => box.querySelectorAll("[data-pick]").forEach(x => x.setAttribute("aria-pressed", x.dataset.pick === (c._pick || c.id)));
  c._pick = id; mark();
  $("#importApply").disabled = true;
  try {
    const det = await cardDetail(id);
    if (c._pick === id) { delete c.price; fillCard(c, det); }
  } catch { if (c._pick === id) toast(t("pickErr")); }
  if (c._pick !== id) return;
  delete c._pick; mark();
  refreshImport(box.closest(".imp-deck"), d);
  $("#importApply").disabled = pending.some(x => x.cards.some(y => y._pick));
});

function showPreview(loading) {
  $("#importStep1").hidden = true; $("#importStep2").hidden = false;
  $("#importApply").disabled = !!loading;
  if (loading) { $("#importPreview").innerHTML = Captura.html(t("lookingUp")); return; }
  const issuesHtml = (list, cls = "") => {
    if (!list.length) return "";
    const hasErr = list.some(x => x.level === "error"), hasWarn = list.some(x => x.level === "warn");
    const icon = { error: "✖", warn: "⚠", info: "ℹ" };
    return `<details class="imp-issues ${hasErr ? "err" : hasWarn ? "" : "info"} ${cls}" ${hasErr || hasWarn || list.length <= 3 ? "open" : ""}>
      <summary>${hasErr ? "✖" : hasWarn ? "⚠" : "ℹ"} ${t("issuesSum", { n: list.length })}</summary>
      <ul>${list.map(x => `<li class="${x.level}"><span>${icon[x.level]}</span> ${esc(x.text)}</li>`).join("")}</ul></details>`;
  };
  $("#importPreview").innerHTML = `<p class="hint" style="margin:0">${t("previewHint")}</p>` + issuesHtml(globalIssues, "global") + pending.map((d, i) => {
    const iss = pendingIssues[i] || [];
    const exists = db.decks.find(x => x.id === d.id || x.name.toLowerCase() === d.name.toLowerCase());
    const need = d.cards.reduce((a, c) => a + c.qty, 0);
    // tus mazos: se puede agregar solo si no pasa de 60 cartas; los demás se muestran apagados con el motivo
    const mine = db.decks.filter(x => !isExample(x)).map(x => ({ x, n: x.cards.reduce((a, c) => a + c.qty, 0) }));
    const fits = mine.filter(o => o.n + need <= 60), noFit = mine.filter(o => o.n + need > 60);
    return `<article class="imp-deck" data-deck-at="${i}">
      <header>
        <b>${esc(d._new?.name?.trim() || d.name)}</b>
        <span class="imp-pills">${importPills(d)}</span>
        <span class="grow"></span>
        ${!d.cards.length ? `<span class="pill bad">${t("cantImport")}</span>` : `<select data-imp="${i}">
          <option value="new">${t("addNew")}</option>
          ${mine.length ? `<optgroup label="${esc(t("mergeGroup"))}">${fits.map(o => `<option value="merge:${esc(o.x.id)}">${esc(t("mergeInto", { name: o.x.name, a: o.n, b: need, c: o.n + need }))}</option>`).join("")}${noFit.map(o => `<option disabled>${esc(t("noFit", { name: o.x.name, a: o.n, b: need, c: o.n + need }))}</option>`).join("")}</optgroup>` : ""}
          ${exists ? `<optgroup label="${esc(t("replaceGroup"))}"><option value="replace:${esc(exists.id)}">${esc(t("replaceMine", { name: exists.name }))}</option></optgroup>` : ""}
        </select>`}
      </header>
      ${d.cards.length ? `<div class="imp-new" data-new="${i}">
        <label>${t("impName")}<input data-new-f="name" autocomplete="off" value="${esc(d._new?.name ?? d.name)}" placeholder="${esc(d.name)}"></label>
        <label>${t("impDesc")}<textarea data-new-f="notes" rows="2" placeholder="${esc(t("notesPh"))}">${esc(d._new?.notes ?? d.notes)}</textarea></label>
      </div>` : ""}
      ${d._first ? `<p class="imp-ask">${esc(t(d._first.asName ? "firstName" : "firstCard", { text: d._first.text }))} <button type="button" class="btn sm" data-first="${d._first.asName ? "card" : "name"}">${t(d._first.asName ? "firstToCard" : "firstToName")}</button></p>` : ""}
      ${d.cards.length ? `<div class="imp-ask" data-own-deck="${i}">${ownButtons(d)}</div>` : ""}
      ${noFit.length && d.cards.length ? `<p class="hint fit-hint">${esc(t("noFitHint", { names: noFit.map(o => `“${o.x.name}” (${o.n})`).join(", "), b: need }))}</p>` : ""}
      ${issuesHtml(iss)}
      ${importPicks(d, i)}
      ${d.cards.length ? `<p class="hint move-hint">${t("moveHint")}</p><div class="imp-cols">${importCols(d)}</div>` : ""}
    </article>`;
  }).join("");
  $("#importPreview").querySelectorAll("[data-pick]").forEach(b => pickPrices.observe(b));
  $("#importApply").disabled = !pending.some(d => d.cards.length);
}

// Nombre y descripción: solo si el mazo se crea como nuevo. La descripción son las notas del mazo
$("#importPreview").addEventListener("input", e => {
  const f = e.target.dataset.newF; if (!f) return;
  const d = pending[+e.target.closest("[data-new]").dataset.new];
  d._new = { ...d._new, [f]: e.target.value };
  e.target.closest(".imp-deck").querySelector("header b").textContent = d._new.name?.trim() || d.name;
});
$("#importPreview").addEventListener("change", e => {
  if (!e.target.matches("[data-imp]")) return;
  const box = e.target.closest(".imp-deck"), d = pending[+e.target.dataset.imp], isNew = e.target.value === "new";
  box.querySelector(".imp-new").hidden = !isNew;
  box.querySelector("header b").textContent = isNew && d._new?.name?.trim() || d.name;
});
function nameNew(d) {
  d.name = d._new?.name?.trim() || d.name;
  d.notes = (d._new?.notes ?? d.notes).trim();
}

// Junta las cartas en un mazo: si la carta ya está, suma cuántas necesitas y cuántas tienes
function mergeInto(target, d) {
  const key = c => c.id || `${c.name}|${c.number}`.toLowerCase();
  for (const c of d.cards) {
    const m = target.cards.find(x => key(x) === key(c));
    if (m) { m.qty = clamp(m.qty + c.qty, 1, 60); m.have = clamp(Math.min(m.have, m.qty) + Math.min(c.have, c.qty), 0, m.qty); }
    else target.cards.push({ ...c, uid: uid() });
  }
  if (d.notes && !target.notes) target.notes = d.notes;
  touch(target);
}

// Pone un mazo leído donde se eligió: "new", "merge:id" o "replace:id". Si ese mazo ya no existe (se borró en otra pestaña), entra como nuevo
function placeDeck(d, choice) {
  if (choice === "new") nameNew(d);
  d.cards = mergeRepeated(d.cards);
  for (const o of [d, ...d.cards]) Object.keys(o).filter(k => k.startsWith("_")).forEach(k => delete o[k]);   // datos de paso, no se guardan
  const k = db.decks.findIndex(x => x.id === choice.replace(/^(merge|replace):/, "")), old = db.decks[k];
  if (old && choice.startsWith("merge:")) { mergeInto(old, d); ui.current = old.id; return t("impMerged", { name: old.name }); }
  if (old && choice.startsWith("replace:")) {   // una lista no trae notas ni imagen: se quedan las que había
    if (!d.notes) d.notes = old.notes;
    if (!d.cover && old.cover) d.cover = old.cover;
    d.id = ui.current = old.id; db.decks[k] = d;
    return t("impReplaced", { name: d.name });
  }
  if (db.decks.some(x => x.id === d.id)) d.id = slug(d.name) + "-" + uid().slice(0, 4);
  db.decks.push(d); ui.current = d.id;
  return t("impNew", { name: d.name });
}

$("#importApply").onclick = () => {
  const msgs = [...$("#importPreview").querySelectorAll("[data-imp]")].map(sel => placeDeck(pending[+sel.dataset.imp], sel.value));
  ui.view = "deck"; ui.filter = "all"; save(); render();
  $("#dlgImport").close();
  toast(msgs.join(" · "), 3500);
  refreshPrices(false);
};
