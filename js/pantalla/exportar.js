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
function renderExport() {
  const d = deck(), f = expChoice("expWhat"), n = filterCards(d, f).length;
  $("#expPreview").value = n ? exportDeckText(d, f) : t("noFilter");
  $("#expPreview").scrollTop = 0;
  $("#expCopy").disabled = $("#expDownload").disabled = !n;
}
$("#dlgExport").addEventListener("change", renderExport);
$("#expCopy").onclick = () => { const text = $("#expPreview").value; $("#dlgExport").close(); copy(text); };
$("#expDownload").onclick = () => {
  const d = deck(), f = expChoice("expWhat");
  const file = `${slug(d.name)}${f === "all" ? "" : "-" + slug(t(FILTER_LABEL[f]))}.txt`;
  download(file, exportDeckText(d, f));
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
