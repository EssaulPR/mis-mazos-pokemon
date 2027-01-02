// Avisos fijos arriba de la página
"use strict";

/* ---------- avisos fijos: no se pudo guardar, o lo guardado estaba dañado ---------- */
const brokenCopies = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(BROKEN_KEY)); } catch { return []; } };
function showAlerts() {
  const row = (msg, buttons) => `<p class="alert"><span>⚠ ${esc(msg)}</span>${buttons.map(([act, label]) => `<button type="button" class="btn sm" data-alert="${act}">${esc(label)}</button>`).join("")}</p>`;
  $("#alerts").innerHTML = (unsaved ? row(t("notSaved"), [["copy", t("btnExport")], ["retry", t("retry")]]) : "")
    + (brokenCopies().length ? row(t("brokenData"), [["broken", t("brokenGet")], ["forget", t("brokenForget")]]) : "");
}
$("#alerts").addEventListener("click", async e => {
  const act = e.target.closest("[data-alert]")?.dataset.alert;
  if (act === "copy") $("#btnExport").click();
  if (act === "retry") { save(); toast(t(unsaved ? "failed" : "savedNow")); }
  if (act === "broken") brokenCopies().forEach((k, i) => download(`mis-mazos-recuperar${i ? "-" + (i + 1) : ""}.txt`, store.get(k)));
  if (act === "forget" && await askConfirm(t("brokenForget"), t("brokenForgetQ"), t("yes"), true)) { brokenCopies().forEach(store.del); showAlerts(); }
});
