// Lista de compras
"use strict";

function shopTable(rows, withDeck) {
  let total = 0, n = 0;
  const body = rows.map(({ c, miss, decks }) => {
    const p = unitPrice(c); n += miss; if (p != null) total += p * miss;
    return `<tr>
      <td>${c.image ? `<img class="mini" loading="lazy" src="${esc(c.image)}/low.webp" alt="">` : ""}</td>
      <td><b>${esc(cardLabel(c.name))}</b><br><small>${esc(numLabel(c))}</small> ${setTag(c.id, c.set, true)}</td>
      ${withDeck ? `<td><small>${esc([...new Set(decks)].join(", "))}</small></td>` : ""}
      <td class="r">${miss}</td><td class="r">${fmt(p)}</td><td class="r">${p == null ? "—" : fmt(p * miss)}</td>
    </tr>`;
  }).join("");
  return `<table><thead><tr><th></th><th>${t("thCard")}</th>${withDeck ? `<th>${t("thDeck")}</th>` : ""}<th class="r">${t("thMissing")}</th><th class="r">${t("thEach")}</th><th class="r">${t("thSubtotal")}</th></tr></thead>
    <tbody>${body}</tbody><tfoot><tr><td></td><td colspan="${withDeck ? 2 : 1}">${t("total")}</td><td class="r">${n}</td><td></td><td class="r">${fmt(total)}</td></tr></tfoot></table>`;
}

function renderShop() {
  const all = shoppingRows();
  const n = all.reduce((a, r) => a + r.miss, 0);
  const noPrice = all.reduce((a, r) => a + (unitPrice(r.c) == null ? r.miss : 0), 0);
  const total = all.reduce((a, r) => { const p = unitPrice(r.c); return a + (p == null ? 0 : p * r.miss); }, 0);
  if (!db.decks.some(d => d.id === ui.valueDeck)) ui.valueDeck = ui.current || db.decks[0]?.id;
  const vd = db.decks.find(d => d.id === ui.valueDeck);
  const vs = vd && deckStats(vd);

  const mine = shopDecks();
  const perDeck = mine.map(d => {
    const rows = deckMissRows(d), s = deckStats(d);
    return `<details class="shop-deck" data-open="${esc(d.id)}" ${ui.open.has(d.id) ? "open" : ""}>
      <summary>
        <b>${esc(d.name)}</b>
        <span class="pill">${s.miss ? t("missingCards", { n: s.miss }) : s.need < DECK_SIZE ? t("deckShort", { n: s.need }) : t("deckComplete")}</span>
        <span class="grow"></span>
        <b class="money-txt">${fmt(s.miss$)}</b>
      </summary>
      ${rows.length ? shopTable(rows, false) : `<p class="hint">${t("deckAllHave")}</p>`}
    </details>`;
  }).join("");

  $("#main").innerHTML = `<section class="shop">
    <div class="deck-head">
      <div class="title-row"><h2 style="flex:1">${t("shopTitle")}</h2><button class="btn sm" id="copyShop">${t("copyList")}</button></div>
      <p class="hint" style="margin:0">${t("shopHint")}${mine.length < db.decks.length ? " " + t("shopNoExample") : ""}</p>
      <div class="stats">
        <div class="stat"><span>${t("shopCount")}</span><b>${n}</b></div>
        <div class="stat money"><span>${t("shopTotal")}</span><b>${fmt(total)}</b></div>
      </div>
      ${noPrice ? `<p class="hint" style="margin:0">${t("noPriceNote", { n: noPrice })}</p>` : ""}
    </div>

    <h3 class="sec">${t("byDeck")} <small>${t("byDeckHint")}</small></h3>
    ${perDeck || `<div class="empty">${t("noDecks")}</div>`}
    ${mine.length > 1 && all.length ? `<details class="shop-deck" data-open="__all" ${ui.open.has("__all") ? "open" : ""}>
      <summary><b>${t("allTogether")}</b><span class="pill">${t("cardsN", { n })}</span><span class="grow"></span><b class="money-txt">${fmt(total)}</b></summary>
      <p class="hint">${t("allTogetherHint")}</p>
      ${shopTable(all, true)}
    </details>` : ""}

    ${vd ? `<h3 class="sec">${t("valueTitle")} <small>${t("approx")}</small></h3>
    <div class="deck-head">
      <label class="pick">${t("deckLabel")}
        <select id="valueDeck">${db.decks.map(d => `<option value="${esc(d.id)}" ${d.id === vd.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>
      </label>
      <div class="stats">
        <div class="stat money"><span>${t(vs.need < DECK_SIZE ? "statValueShort" : "valFull")}</span><b>${fmt(vs.all$)}</b></div>
        <div class="stat money"><span>${t("valHave")}</span><b>${fmt(vs.have$)}</b></div>
        <div class="stat money"><span>${t("valMiss")}</span><b>${fmt(vs.miss$)}</b></div>
        <div class="stat"><span>${t("cardsLabel")}</span><b>${t("ofN", { h: vs.have, n: vs.need })}</b></div>
      </div>
      ${(() => { const np = vd.cards.reduce((a, c) => a + (unitPrice(c) == null ? c.qty : 0), 0); return np ? `<p class="hint" style="margin:0">${t("valNoPrice", { n: np })}</p>` : ""; })()}
    </div>` : ""}
  </section>`;
}
$("#main").addEventListener("toggle", e => {
  const el = e.target.closest?.("details[data-open]"); if (!el) return;
  el.open ? ui.open.add(el.dataset.open) : ui.open.delete(el.dataset.open);
}, true);
