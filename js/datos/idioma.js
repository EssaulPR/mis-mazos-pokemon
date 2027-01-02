// Idioma: t("clave") da el texto en el idioma elegido. Los textos están en js/i18n.js
"use strict";

/* ---------- idioma ---------- */
const LANGS = window.I18N;
let lang = store.get(LANG_KEY) || "es";   // español por defecto; cada quien lo cambia con ES / EN
if (!LANGS[lang]) lang = "es";
function t(key, vars) {
  let s = LANGS[lang][key] ?? LANGS.es[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (m, k, one, many) => (+vars[k] === 1 ? one : many))   // {n|carta|cartas}
    .replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  return s;
}
const cat = c => t("cat." + c);
const variantName = v => LANGS[lang]["v." + v] ? t("v." + v) : v;
const locale = () => (lang === "es" ? "es-MX" : "en-US");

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
