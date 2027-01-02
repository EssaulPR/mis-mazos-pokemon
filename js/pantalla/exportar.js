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
// Lo que se va a copiar o descargar. Para Live siempre va el mazo completo
function exportNow() {
  const d = deck();
  if (expChoice("expFormat") === "live") return { ...liveDeck(d), n: d.cards.length, file: `${slug(d.name)}-live.txt`, live: true };
  const f = expChoice("expWhat"), n = filterCards(d, f).length;
  return { text: n ? exportDeckText(d, f) : t("noFilter"), n, file: `${slug(d.name)}${f === "all" ? "" : "-" + slug(t(FILTER_LABEL[f]))}.txt` };
}
function renderExport() {
  const x = exportNow();
  $("#expWhatBox").hidden = !!x.live;
  $("#expHint").textContent = !x.live ? t("expHint") : t("expLiveHint") + (x.unsure.length ? " " + t("expLiveUnsure", { names: x.unsure.join(", ") }) : "");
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
