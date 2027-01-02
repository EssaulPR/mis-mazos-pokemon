// Imagen de cada mazo en la lista: mostrarla y elegirla
"use strict";

const coverBox = d => { const src = deckCover(d); return `<span class="cover" aria-hidden="true">${src ? `<img src="${esc(src)}/low.webp" alt="">` : "🃏"}</span>`; };

function openCover() {
  const d = deck(), seen = new Set(), auto = deckCover({ cards: d.cards });
  const opts = CAT_ORDER.flatMap(k => d.cards.filter(c => c.category === k)).filter(c => isCover(c.image) && !seen.has(c.image) && seen.add(c.image)).map(c => [c.image, cardLabel(c.name), numLabel(c)]);
  if (d.cover && !seen.has(d.cover)) opts.unshift([d.cover, t("coverNow"), ""]);   // la carta elegida ya no está en el mazo
  const opt = (v, src, name, num) => `<button type="button" class="pick-opt" data-cover="${esc(v)}" aria-pressed="${v === (d.cover || "")}">
    <span class="img">${src ? `<img loading="lazy" src="${esc(src)}/low.webp" alt="">` : "🃏"}</span><b>${esc(name)}</b><small>${esc(num)}</small></button>`;
  $("#coverHint").textContent = t(opts.length ? "coverHint" : "coverEmpty");
  $("#coverList").innerHTML = opts.length ? opt("", auto, t("coverAuto"), t("coverAutoText")) + opts.map(([src, name, num]) => opt(src, src, name, num)).join("") : "";
  $("#dlgCover").showModal();
}
$("#coverList").addEventListener("click", e => {
  const b = e.target.closest("[data-cover]"), d = deck(); if (!b || !d) return;
  if (b.dataset.cover) d.cover = b.dataset.cover; else delete d.cover;
  touch(d); save(); render();
  $("#dlgCover").close();
});
