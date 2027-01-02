// Lo que pasa al abrir la página. Va al final
"use strict";

/* ---------- arranque ---------- */
onState.saved = () => { showAlerts(); saveFileSoon(); showSaveState(); };
onState.pulled = () => { renderAuto(); showSaveState(); };
onState.deckGone = () => { search.swap = null; document.querySelectorAll("dialog[open]").forEach(x => x.close()); };
applyStatic();
Captura.splash($("#splash"), t("splash"));
load();
render();
showRate();
setsReady.then(renderAuto);   // ya con símbolo y siglas de cada expansión
showSaveState();
restoreHandle();
loadRates().then(() => { showRate(); renderAuto(); refreshPrices(false); });
showAlerts();
window.addEventListener("storage", e => { if (e.key === KEY) syncTabs(); });
window.addEventListener("pageshow", syncTabs);
document.addEventListener("visibilitychange", () => { if (!document.hidden) syncTabs(); });   // en celular las pestañas se congelan y no se enteran antes
