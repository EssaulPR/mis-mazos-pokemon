// Actualizar precios, con su animación
"use strict";

let refreshing = false;
async function refreshPrices(force) {
  if (refreshing) return;
  const all = db.decks.flatMap(d => d.cards).filter(c => c.id);
  const stale = all.filter(c => force || !c.price || Date.now() - (c.price.fetched || 0) > PRICE_MAX_AGE);
  const ids = [...new Set(stale.map(c => c.id))];
  if (!ids.length) { if (force) { Captura.close(); $("#btnPrices").disabled = false; toast(t("pricesUpToDate")); } return; }
  refreshing = true;
  $("#btnPrices").disabled = true;
  if (force) detailCache.clear();
  Captura.start(force, t("updatingPrices", { d: 0, n: ids.length }), t("catchHide"));
  Captura.step(0, t("updatingPrices", { d: 0, n: ids.length }));
  let done = 0, fail = 0;
  await pool(ids, 5, async id => {
    try {
      const d = await cardDetail(id);
      for (const c of all.filter(c => c.id === id)) c.price = priceFromDetail(d, c.price?.variant || c.variant);
    } catch { fail++; }
    done++;
    Captura.step(done / ids.length, t("updatingPrices", { d: done, n: ids.length }));
  });
  refreshing = false;
  $("#btnPrices").disabled = false;
  save();
  renderAuto();
  const ok = fail < ids.length;
  Captura.end(ok, t(ok ? "caught" : "fled"));
  toast(!ok ? t("pricesAllFail") : fail ? t("pricesFail", { f: fail }) : t("pricesDone", { n: ids.length }));
}
