// Idioma: t(clave) da el texto en el idioma elegido. Los textos están en js/i18n.js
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
