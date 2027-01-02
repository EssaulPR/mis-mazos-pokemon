// Lo que rodea a los mazos: textos fijos, botones ES / EN y tipo de cambio
"use strict";

function applyStatic() {
  document.documentElement.lang = lang;
  document.title = t("title");
  document.querySelector('meta[name="description"]').content = t("metaDesc");
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-html]").forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll("[data-i18n-title]").forEach(el => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
  document.querySelectorAll("[data-lang]").forEach(b => b.classList.toggle("on", b.dataset.lang === lang));
}
function setLang(l) {
  if (!LANGS[l] || l === lang) return;
  lang = l;
  store.set(LANG_KEY, l);
  translateExamples(); save();
  applyStatic(); showRate(); showSaveState(); showAlerts(); render();
}
document.querySelector(".lang").addEventListener("click", e => { const b = e.target.closest("[data-lang]"); if (b) setLang(b.dataset.lang); });

function showRate() {
  $("#rateInfo").textContent = rates ? t("rate", { r: fmt(rates.MXN) }) : t("rateNone");
}
