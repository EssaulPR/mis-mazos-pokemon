// Lista de mazos y el mazo abierto: pintar y botones
"use strict";

// De qué expansión es una carta: nombre y siglas (o el símbolo, en las que no traen siglas). short = sin la palabra "Expansión"
function setTag(cardId, own = "", short = false) {
  const id = cardId ? setIdOf(cardId) : "", s = id && sets?.map[id];
  const official = s && (!own || own === s.name), name = official ? s.name : own || id, code = official && setCode(id);
  if (!name) return "";
  return `<span class="set-tag">${official && s.symbol && !code ? `<img src="${esc(s.symbol)}.webp" alt="" loading="lazy" onerror="this.remove()">` : ""}${short ? "" : `<i>${t("fSet")}:</i> `}<b>${esc(name)}</b>${code ? ` <abbr title="${esc(t("codeTitle"))}">${esc(code)}</abbr>` : ""}${official && lang === "es" && s.es ? `<small>${esc(s.es)}</small>` : ""}</span>`;
}

function renderSide() {
  const tpl = document.createElement("template");   // se cambia solo lo distinto, para que las imágenes no parpadeen
  tpl.innerHTML = db.decks.map(d => {
    const s = deckStats(d);
    return `<li class="deck-item ${d.id === ui.current && ui.view === "deck" ? "active" : ""}" data-deck="${esc(d.id)}">
      ${coverBox(d)}
      <div class="deck-info"><b>${esc(d.name)}</b>
      <div class="bar"><i style="width:${s.pct}%"></i></div>
      <small>${s.need < DECK_SIZE ? t("sideShort", { h: s.have, n: s.need }) : t("sideStats", { h: s.have, n: s.need, m: fmt(s.miss$) })}</small></div>
    </li>`;
  }).join("") || `<li class="side-empty">${t("sideEmpty")}</li>`;
  patchChildren($("#deckList"), tpl.content);
  $("#btnShopping").classList.toggle("on", ui.view === "shop");
}

function cardRow(c) {
  const h = Math.min(c.have, c.qty), done = h >= c.qty, p = unitPrice(c);
  const img = c.image ? `<img loading="lazy" src="${esc(c.image)}/low.webp" alt="${esc(c.name)}">` : t("noPhoto");
  const priceTxt = p == null
    ? `<span class="price none">${c.id ? t("noPriceYet") : t("noPriceManual")}</span>`
    : `<span class="price">${fmt(p)}${c.qty > 1 ? ` × ${c.qty} = ${fmt(p * c.qty)}` : ""}${c.manualPrice != null && c.manualPrice !== "" ? " · " + t("manual") : ""}</span>`;
  return `<li class="card ${c.category} ${done ? "done" : ""}" data-uid="${c.uid}">
    <button class="thumb" data-act="zoom" title="${esc(t("zoomTitle"))}">${img}</button>
    <div class="info">
      <b>${esc(cardLabel(c.name))}</b>
      <span class="num">${numLabel(c) ? `<em>${esc(numLabel(c))}</em>` : ""}${c.price?.variant ? esc(variantName(c.price.variant)) : ""}</span>
      ${setTag(c.id, c.set)}
      ${c.note ? `<span class="note" title="${esc(c.note)}">${esc(c.note)}</span>` : ""}
      ${priceTxt}
    </div>
    <div class="side-btns">
      <div class="count">
        <button data-act="minus" aria-label="${esc(t("haveLess"))}">−</button>
        <b>${t("ofN", { h, n: c.qty })}</b>
        <button data-act="plus" aria-label="${esc(t("haveMore"))}">+</button>
      </div>
      ${done ? `<span class="tag ok">${t("complete")}</span>` : `<span class="tag">${t("missingN", { n: c.qty - h })}</span>`}
      <div class="row-btns">
        <button class="link" data-act="edit">${t("edit")}</button>
        <button class="link danger" data-act="del">${t("del")}</button>
      </div>
    </div>
  </li>`;
}

function renderWelcome() {
  return `<section class="welcome">
    <div class="welcome-art" aria-hidden="true">
      <span class="ball"></span>
      <span class="fan f1"></span><span class="fan f2"></span><span class="fan f3"></span>
    </div>
    <p class="kicker">${t("emptyKicker")}</p>
    <h2>${t("emptyTitle")}</h2>
    <p class="lead">${t("emptyText")}</p>
    <div class="welcome-actions">
      <button class="w-card primary" data-welcome="new"><span class="w-ico">＋</span><b>${t("emptyNew")}</b><small>${t("emptyNewText")}</small></button>
      <button class="w-card" data-welcome="import"><span class="w-ico">⤓</span><b>${t("emptyImport")}</b><small>${t("emptyImportText")}</small></button>
      <button class="w-card" data-welcome="example"><span class="w-ico">⚡</span><b>${t("emptyExample")}</b><small>${t("emptyExampleText")}</small></button>
    </div>
  </section>`;
}

// Deja "el" igual que "next" cambiando solo lo distinto. Si se volviera a crear todo, la página perdería el lugar y el botón tocado
function patch(el, next) {
  if (el.nodeType !== 1) { if (el.nodeValue !== next.nodeValue) el.nodeValue = next.nodeValue; return; }
  for (const { name } of [...el.attributes]) if (!next.hasAttribute(name)) el.removeAttribute(name);
  for (const { name, value } of [...next.attributes]) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  const value = next.value;   // antes de mudar lo de adentro: un textarea lo perdería
  patchChildren(el, next);
  if (el.matches("input, textarea") && el !== document.activeElement && el.value !== value) el.value = value;
}
function patchChildren(el, next) {
  const key = n => n.dataset?.uid, old = new Map([...el.childNodes].filter(key).map(n => [key(n), n])), want = [...next.childNodes];
  want.forEach((n, i) => {
    const at = el.childNodes[i] || null;
    const same = key(n) ? old.get(key(n)) : at && !key(at) && at.nodeName === n.nodeName ? at : null;
    if (same !== at || !at) el.insertBefore(same || n, at);
    if (same) patch(same, n);
  });
  while (el.childNodes.length > want.length) el.lastChild.remove();
}
// Repinta sin que se mueva de lugar la carta que se tocó
function renderAt(uid) {
  const top = () => document.querySelector(`#main [data-uid="${CSS.escape(uid)}"]`)?.getBoundingClientRect().top;
  const before = top();
  render();
  const after = top();
  if (before != null && after != null && Math.abs(after - before) > 1) scrollBy(0, after - before);
}

function renderDeck() {
  const d = deck(), main = $("#main");
  if (!d) { main.innerHTML = renderWelcome(); return; }
  const s = deckStats(d), w = warnings(d), short = s.need < DECK_SIZE;   // mazo a medias
  const f = ui.filter;
  const shown = filterCards(d, f);
  const groups = CAT_ORDER.map(k => {
    const cs = shown.filter(c => c.category === k);
    const total = d.cards.filter(c => c.category === k).reduce((a, c) => a + c.qty, 0);
    if (!cs.length) return "";
    return `<section class="group"><h3>${cat(k)} <small>${t("cardsN", { n: total })}</small></h3><ul class="cards">${cs.map(cardRow).join("")}</ul></section>`;
  }).join("");

  const emptyDeck = `<div class="empty-deck"><span class="w-ico big">🃏</span><h3>${t("deckEmptyTitle")}</h3><p>${t("deckEmptyText")}</p><button class="btn primary" data-add>${t("addCard")}</button></div>`;

  const html = `
  ${isExample(d) ? `<p class="example-note"><span>${t("exampleNote")}</span><button class="btn sm" data-deck-act="del">${t("exampleDel")}</button></p>` : ""}
  <section class="deck-head">
    <div class="title-row">
      <input class="deck-name" id="deckName" value="${esc(d.name)}" aria-label="${esc(t("deckNameAria"))}">
      <button class="btn sm" data-deck-act="cover">${t("coverBtn")}</button>
      <button class="btn sm" data-deck-act="dup">${t("dup")}</button>
      <button class="btn sm" data-deck-act="export">${t("exportDeck")}</button>
      <button class="btn sm" data-deck-act="copy">${t("copyDeck")}</button>
      <button class="btn sm danger" data-deck-act="del">${t("delDeck")}</button>
    </div>
    <textarea class="notes" id="deckNotes" rows="2" placeholder="${esc(t("notesPh"))}" aria-label="${esc(t("notesAria"))}">${esc(d.notes || "")}</textarea>
    <div class="stats">
      <div class="stat"><span>${t("statDeck")}</span><b>${t("ofN", { h: s.need, n: DECK_SIZE })}</b> <small>${t("cardsWord")}</small></div>
      <div class="stat"><span>${t("statHave")}</span><b>${t("ofN", { h: s.have, n: s.need })}</b></div>
      <div class="stat"><span>${t(short ? "statMissingShort" : "statMissing")}</span><b>${t("cardsN", { n: s.miss })}</b></div>
      <div class="stat money"><span>${t("statMissCost")}</span><b>${fmt(s.miss$)}</b></div>
      <div class="stat money"><span>${t(short ? "statValueShort" : "statValue")}</span><b>${fmt(s.all$)}</b></div>
    </div>
    ${s.noPrice ? `<p class="hint" style="margin:0">${t("noPriceNote", { n: s.noPrice })}</p>` : ""}
    ${w.length && d.cards.length ? `<ul class="warns">${w.map((x, i) => `<li>⚠ ${esc(x)}${!i && s.need < DECK_SIZE ? ` <button class="link" data-add>${t("addCard")}</button>` : ""}</li>`).join("")}</ul>` : ""}
  </section>
  <div class="toolbar">
    <button class="btn primary" data-add>${t("addCard")}</button>
    <span class="grow"></span>
    <button class="btn sm ${f === "all" ? "on" : ""}" data-filter="all">${t("fAll")}</button>
    <button class="btn sm ${f === "miss" ? "on" : ""}" data-filter="miss">${t("fMiss")}</button>
    <button class="btn sm ${f === "have" ? "on" : ""}" data-filter="have">${t("fOwned")}</button>
  </div>
  ${groups || (d.cards.length ? `<div class="empty">${t("noFilter")}</div>` : emptyDeck)}`;
  if (main.dataset.deck === d.id && $("#deckName")) {   // es el mismo mazo que ya se ve
    const tpl = document.createElement("template");
    tpl.innerHTML = html; patchChildren(main, tpl.content);
  } else { main.innerHTML = html; main.dataset.deck = d.id; }
}

function render() {
  renderSide();
  ui.view === "shop" ? renderShop() : renderDeck();
}
// Para lo que se repinta solo (precios, otra pestaña): si se está escribiendo en el mazo, espera a que termine
let renderLater = false;
const typing = () => $("#main").contains(document.activeElement) && document.activeElement.matches("input, textarea, select");
function renderAuto() {
  if (typing()) { renderLater = true; return; }
  renderLater = false; render(); markInDeck();
}
$("#main").addEventListener("focusout", () => { if (renderLater) setTimeout(() => { if (renderLater) renderAuto(); }, 400); });   // la espera deja terminar el clic que quitó el foco

/* ---------- eventos: barra lateral y mazo ---------- */
$("#deckList").addEventListener("click", e => {
  const li = e.target.closest("[data-deck]"); if (!li) return;
  ui.current = li.dataset.deck; ui.view = "deck"; ui.filter = "all"; save(); render();
});
$("#btnShopping").onclick = () => { ui.view = ui.view === "shop" ? "deck" : "shop"; render(); };
async function newDeck() {
  const name = await askText(t("newDeckTitle"), t("newDeckQ"), t("newDeckDefault"));
  if (!name) return;
  const d = { id: slug(name) + "-" + uid().slice(0, 4), name: name.trim(), notes: "", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), cards: [] };
  db.decks.push(d); ui.current = d.id; ui.view = "deck"; save(); render();
}
$("#btnNewDeck").onclick = newDeck;

$("#main").addEventListener("click", e => {
  const tg = e.target;
  const w = tg.closest("[data-welcome]")?.dataset.welcome;
  if (w === "new") return newDeck();
  if (w === "import") return openImport();
  if (w === "example") { loadExample(); render(); refreshPrices(false); return toast(t("exampleLoaded")); }
  if (tg.closest("#copyShop")) return copy(shopText());
  const d = deck();
  if (!d) return;
  const f = tg.closest("[data-filter]");
  if (f) { ui.filter = f.dataset.filter; return renderDeck(); }
  if (tg.closest("[data-add]")) return openSearch();
  const da = tg.closest("[data-deck-act]")?.dataset.deckAct;
  if (da === "del") {
    askConfirm(t("delDeckQ", { name: d.name }), t("delDeckText"), t("delDeckBtn"), true).then(ok => {
      if (!ok) return;
      db.decks = db.decks.filter(x => x !== d); ui.current = db.decks[0]?.id || null; ui.view = "deck"; save(); render(); toast(t("deckDeleted"));
    });
    return;
  }
  if (da === "dup") {
    const c = JSON.parse(JSON.stringify(d));
    c.id = slug(d.name) + "-" + uid().slice(0, 4); c.name = d.name + t("copySuffix"); c.cards.forEach(x => x.uid = uid());
    db.decks.push(c); ui.current = c.id; save(); render(); return;
  }
  if (da === "cover") return openCover();
  if (da === "export") return openExport();
  if (da === "copy") return copy(deckText(d));

  const row = tg.closest(".card"); if (!row) return;
  const c = d.cards.find(x => x.uid === row.dataset.uid); if (!c) return;
  const act = tg.closest("[data-act]")?.dataset.act;
  if (act === "plus" && c.have >= c.qty) {   // ya están todas: quizá quiere llevar otra
    if (c.qty >= 60) return;
    askConfirm(t("moreQ", { n: c.qty + 1, name: c.name }), t("moreText", { n: c.qty }), t("moreBtn", { n: c.qty + 1 })).then(ok => {
      if (!ok) return;
      c.qty++; c.have = c.qty; touch(d); save(); renderAt(c.uid);
    });
  } else if (act === "plus" || act === "minus") {
    c.have = clamp(Math.min(c.have, c.qty) + (act === "plus" ? 1 : -1), 0, c.qty);
    touch(d); save(); renderAt(c.uid);
  } else if (act === "zoom") {
    if (!c.image) return openCard(c);
    $("#zoomImg").src = c.image + "/high.webp"; $("#zoomImg").alt = c.name;
    $("#zoomCap").innerHTML = `${esc(cardLabel(c.name))} · ${esc(numLabel(c))}<br>${setTag(c.id, c.set)}`;
    $("#dlgZoom").showModal();
  } else if (act === "edit") openCard(c);
  else if (act === "del") removeCard(d, c);
});
$("#main").addEventListener("change", e => {
  if (e.target.id === "valueDeck") { ui.valueDeck = e.target.value; return renderShop(); }
  const d = deck(); if (!d) return;
  if (e.target.id === "deckName") { d.name = e.target.value.trim() || d.name; touch(d); save(); renderSide(); }
  if (e.target.id === "deckNotes") { d.notes = e.target.value; flushNotes(d); }
});
// Las notas se guardan también mientras se escriben
let notesT = 0, notesDeck = null;
function flushNotes(d = notesDeck) { clearTimeout(notesT); notesT = 0; notesDeck = null; if (d) { touch(d); save(); } }
$("#main").addEventListener("input", e => {
  const d = deck(); if (!d || e.target.id !== "deckNotes") return;
  d.notes = e.target.value; notesDeck = d;
  clearTimeout(notesT); notesT = setTimeout(flushNotes, 500);
});
window.addEventListener("pagehide", () => { if (notesT) flushNotes(); });
$("#dlgZoom").addEventListener("click", e => { if (e.target.id === "dlgZoom" || e.target.tagName === "IMG") $("#dlgZoom").close(); });
