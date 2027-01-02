// Imagen de cada mazo en la lista: mostrarla y elegirla, entre las del mazo o buscando cualquier otra
"use strict";

const coverBox = d => { const src = deckCover(d); return `<span class="cover" aria-hidden="true">${src ? `<img src="${esc(src)}/low.webp" alt="">` : "🃏"}</span>`; };

// value: la imagen que se guarda; "" = automática. src: la que se ve
const coverOpt = (value, src, name, detail) => `<button type="button" class="pick-opt" data-cover="${esc(value)}" aria-pressed="${value === (deck().cover || "")}">
    <span class="img">${src ? `<img loading="lazy" src="${esc(src)}/low.webp" alt="">` : "🃏"}</span><b>${esc(name)}</b><small>${esc(detail)}</small></button>`;

function openCover() {
  const d = deck(), seen = new Set();
  const opts = CAT_ORDER.flatMap(k => d.cards.filter(c => c.category === k)).filter(c => isCover(c.image) && !seen.has(c.image) && seen.add(c.image)).map(c => [c.image, cardLabel(c.name), numLabel(c)]);
  if (d.cover && !seen.has(d.cover)) opts.unshift([d.cover, t("coverNow"), t("coverOther")]);   // elegida con el buscador, o ya no está en el mazo
  $("#coverHint").textContent = t(opts.length ? "coverHint" : "coverEmpty");
  $("#coverList").innerHTML = opts.length ? coverOpt("", deckCover({ cards: d.cards }), t("coverAuto"), t("coverAutoText")) + opts.map(([src, name, num]) => coverOpt(src, src, name, num)).join("") : "";
  coverRun++;
  $("#coverInput").value = ""; $("#coverFound").innerHTML = ""; $("#coverMsg").textContent = t("coverFindHint");
  showCoverTab("deck");
  $("#dlgCover").showModal();
}
function showCoverTab(tab) {
  $(`#dlgCover input[name="coverTab"][value="${tab}"]`).checked = true;
  $("#coverDeck").hidden = tab !== "deck"; $("#coverSearch").hidden = tab !== "search";
}

const COVER_PAGE = 48;
let coverRun = 0, coverCards = [];   // coverRun: si se busca otra cosa antes de terminar, la anterior se descarta
async function searchCover() {
  const q = $("#coverInput").value.trim(), run = ++coverRun;
  const say = (html, cards = []) => { $("#coverMsg").innerHTML = html; $("#coverFound").innerHTML = ""; coverCards = cards; moreCovers(); };
  if (!q) return say(esc(t("coverFindHint")));
  say(esc(t("searching")));
  try {
    const found = await findCards(q);
    if (run !== coverRun) return;
    if (!found) return say(esc(t("onlyNumber", { q })));
    const cards = found.filter(c => isCover(c.image));
    if (cards.length) return say(esc(t("cardsN", { n: cards.length.toLocaleString(locale()) })), cards);
    if (found.length) return say(esc(t("coverNoPhoto", { q })));
    const like = await likeQueries(q);
    if (run === coverRun) say(likeButtons(like) + esc(t("coverNotFound", { q })));
  } catch (e) { if (run === coverRun) say(esc(t("coverErr", { e: e.message }))); }
}
function moreCovers() {
  const box = $("#coverFound"), n = box.children.length;
  box.insertAdjacentHTML("beforeend", coverCards.slice(n, n + COVER_PAGE).map(c => {
    const set = setInfo(c.id);
    return coverOpt(c.image, c.image, cardLabel(c.name), [numLabel({ number: c.localId, setTotal: set.total }), setCode(setIdOf(c.id)) || set.name].filter(Boolean).join(" · "));
  }).join(""));
  $("#coverMore").hidden = box.children.length >= coverCards.length;
}

$("#dlgCover").addEventListener("change", e => { if (e.target.name === "coverTab") showCoverTab(e.target.value); });
$("#coverGo").onclick = searchCover;
$("#coverInput").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); searchCover(); } });
$("#coverMore").onclick = moreCovers;
$("#dlgCover").addEventListener("click", e => {
  const like = e.target.closest("[data-like]");
  if (like) { $("#coverInput").value = like.dataset.like; return searchCover(); }
  const b = e.target.closest("[data-cover]"), d = deck(); if (!b || !d) return;
  if (b.dataset.cover) d.cover = b.dataset.cover; else delete d.cover;   // solo la imagen: las cartas del mazo no cambian
  touch(d); save(); render();
  $("#dlgCover").close();
});
