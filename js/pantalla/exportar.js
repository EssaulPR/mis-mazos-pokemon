// Exportar lista y Guardar copia
"use strict";

const expChoice = name => $(`#dlgExport input[name="${name}"]:checked`).value;
function openExport() {
  const d = deck();
  $("#expTitle").textContent = t("expTitle", { name: d.name });
  for (const f of Object.keys(FILTER_LABEL)) $(`#expN-${f}`).textContent = filterCards(d, f).length;
  $(`#dlgExport input[name="expWhat"][value="${ui.filter}"]`).checked = true;   // empieza con lo que estás viendo
  renderExport();
  $("#dlgExport").showModal();
}
// Lo que se va a copiar o descargar
function exportNow() {
  const d = deck(), f = expChoice("expWhat"), n = filterCards(d, f).length, { text, unsure } = liveDeck(d, f);
  return { text: n ? text : t("noFilter"), n, unsure, file: `${slug(d.name)}${f === "all" ? "" : "-" + slug(t(FILTER_LABEL[f]))}.txt` };
}
function renderExport() {
  const x = exportNow();
  $("#expHint").textContent = t("expHint") + (x.unsure.length ? " " + t("expUnsure", { names: x.unsure.join(", ") }) : "");
  $("#expPreview").value = x.text;
  $("#expPreview").scrollTop = 0;
  $("#expCopy").disabled = $("#expDownload").disabled = !x.n;
}
$("#dlgExport").addEventListener("change", renderExport);
$("#expCopy").onclick = () => { const { text } = exportNow(); $("#dlgExport").close(); copy(text); };
$("#expDownload").onclick = () => {
  const { file, text } = exportNow();
  download(file, text);
  $("#dlgExport").close();
  toast(t("expDone", { file }));
};

/* ---------- exportar ---------- */
$("#btnExport").onclick = () => download(`mis-mazos-${today()}.json`, exportData(db.decks));
$("#btnPrices").onclick = async () => {
  $("#btnPrices").disabled = true;
  Captura.start(true, t("rateLoading"), t("catchHide"));
  await loadRates(true); showRate();
  refreshPrices(true);
};
